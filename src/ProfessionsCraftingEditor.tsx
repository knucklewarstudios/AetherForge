import { useMemo, useState } from "react";
import { Hammer, Info, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateProfessionsCraftingConfiguration } from "./config/professions-crafting-validation";
type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void; mode?: "professions" | "crafting" | "both" };
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> { try { return readYamlMapEntries(content, path); } catch { return []; } }
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) { return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>; }
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
export default function ProfessionsCraftingEditor({ file, onContentChange, mode = "both" }: Props) {
  const [professionId, setProfessionId] = useState("");
  const [recipeId, setRecipeId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const professions = useMemo(() => entries(content, ["professions", "definitions"]), [content]);
  const recipes = useMemo(() => entries(content, ["crafting", "recipes"]), [content]);
  const rootEntries = useMemo(() => entries(content, []), [content]);
  const validation = useMemo(() => validateProfessionsCraftingConfiguration(content), [content]);
  const duplicateProfessionRoot = rootEntries.filter(([k]) => k === "professions").length > 1;
  const duplicateCraftingRoot = rootEntries.filter(([k]) => k === "crafting").length > 1;
  const relevantNestedDuplicate = validation.some((issue) => issue.code.includes("duplicate") && (
    mode === "both"
    || (mode === "professions" && issue.message.toLowerCase().includes("professions"))
    || (mode === "crafting" && issue.message.toLowerCase().includes("crafting"))
  ));
  const blocked = !file.parseable
    || (mode !== "crafting" && duplicateProfessionRoot)
    || (mode !== "professions" && duplicateCraftingRoot)
    || relevantNestedDuplicate;
  const hasProfession = mode !== "crafting" && file.sections.some(x => x.key === "professions");
  const hasCrafting = mode !== "professions" && file.sections.some(x => x.key === "crafting");
  const showProfessions = mode !== "crafting" && hasProfession;
  const showCrafting = mode !== "professions" && hasCrafting;
  function update(path: Array<string | number>, value: unknown) { try { onContentChange(updateYamlValue(content, path, value)); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "The setting could not be updated."); } }
  function remove(path: Array<string | number>) { try { onContentChange(deleteYamlValue(content, path)); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "The setting could not be removed."); } }
  function addProfession() {
    const id = professionId.trim();
    if (!idPattern.test(id) || professions.some(([k]) => k === id)) { setError("Use a unique 2–64 character lowercase profession ID."); return; }
    update(["professions", "definitions", id], { name: id.replace(/[-_]/g, " "), type: "GATHERING", "experience-per-action": 10, "mastery-experience-bonus-per-level": 0.01, "currency-reward-id": "gold", "currency-reward-per-action": 0, "gather-materials": ["COAL_ORE"] });
    setProfessionId("");
  }
  function addRecipe() {
    const id = recipeId.trim();
    if (!idPattern.test(id) || recipes.some(([k]) => k === id)) { setError("Use a unique 2–64 character lowercase recipe ID."); return; }
    update(["crafting", "recipes", id], { type: "SHAPED", result: "IRON_AXE", amount: 1, shape: ["II", "IS", " S"], ingredients: { I: "IRON_INGOT", S: "STICK" }, "discover-on-gather": ["IRON_ORE"], profession: "", "experience-reward": 5 });
    setRecipeId("");
  }
  if (!showProfessions && !showCrafting) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Hammer size={22}/></div><div><div className="eyebrow">{mode === "crafting" ? "EQUIPMENT STUDIO" : "PLAYER SYSTEMS STUDIO"}</div><h2>{mode === "crafting" ? "Custom crafting recipes" : mode === "professions" ? "Profession progression" : "Professions & crafting studio"}</h2><p>{mode === "crafting" ? "Configure player-discovered custom recipes and their ingredients, rewards, and profession links." : mode === "professions" ? "Configure gathering and crafting profession progression, mastery, materials, and rewards." : "Configure independent profession progression and player-discovered custom recipes."}</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Verified against Aetheriam's ProfessionConfiguration, ProfessionDefinition, CraftingRecipeDefinition and ProfessionRules. Material names are checked for Bukkit enum formatting here; Paper validates actual materials and recipe stack limits at startup. Custom recipes require discovery materials. Vanilla recipes are never gated.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Studio locked: duplicate or invalid YAML</strong><p>Resolve YAML syntax errors or duplicate professions/crafting mappings manually. Both entries remain preserved; the editor will not choose which mapping the server should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      {showProfessions && <section className="ecology-panel"><div className="ecology-panel-heading"><div><h3>Profession definitions</h3><p>{professions.length} profession(s). Gathering professions require block materials; crafting professions track configured craft result materials.</p></div></div>
        <div className="ecology-create-row"><input value={professionId} onChange={e => setProfessionId(e.currentTarget.value)} placeholder="woodcutting" aria-label="New profession ID"/><button className="primary-button" onClick={addProfession}><Plus size={15}/> Add profession</button></div>
        {professions.map(([id, raw]) => { const f = obj(raw), base = ["professions", "definitions", id] as Array<string | number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <Field label="Display name"><input defaultValue={String(f.name ?? id)} onBlur={e => update([...base, "name"], e.currentTarget.value)}/></Field>
            <Field label="Profession type"><select value={String(f.type ?? "GATHERING").toUpperCase()} onChange={e => { const type = e.currentTarget.value; const next: Obj = { ...f, type }; if (type === "CRAFTING") { delete next["gather-materials"]; next["craft-materials"] = next["craft-materials"] ?? ["IRON_INGOT"]; } else { delete next["craft-materials"]; next["gather-materials"] = next["gather-materials"] ?? ["COAL_ORE"]; } update(base, next); }}>{["GATHERING", "CRAFTING"].map(v => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Experience per action"><input type="number" min="0" max="1000000" value={Number(f["experience-per-action"] ?? 10)} onChange={e => { const v = e.currentTarget.valueAsNumber; if (Number.isSafeInteger(v) && v >= 0 && v <= 1000000) update([...base, "experience-per-action"], v); }}/></Field>
            <Field label="Mastery XP bonus per level" hint="0–0.25"><input type="number" min="0" max="0.25" step="0.001" value={Number(f["mastery-experience-bonus-per-level"] ?? 0.01)} onChange={e => { const v = e.currentTarget.valueAsNumber; if (Number.isFinite(v) && v >= 0 && v <= 0.25) update([...base, "mastery-experience-bonus-per-level"], v); }}/></Field>
            <Field label="Currency reward ID"><input defaultValue={String(f["currency-reward-id"] ?? "gold")} onBlur={e => update([...base, "currency-reward-id"], e.currentTarget.value.trim())}/></Field>
            <Field label="Currency per action"><input type="number" min="0" max="1000000" value={Number(f["currency-reward-per-action"] ?? 0)} onChange={e => { const v = e.currentTarget.valueAsNumber; if (Number.isSafeInteger(v) && v >= 0 && v <= 1000000) update([...base, "currency-reward-per-action"], v); }}/></Field>
            <Field label={String(f.type ?? "GATHERING").toUpperCase() === "CRAFTING" ? "Craft result materials" : "Gather block materials"} hint="Comma-separated uppercase Bukkit material names"><input defaultValue={((String(f.type ?? "GATHERING").toUpperCase() === "CRAFTING" ? f["craft-materials"] : f["gather-materials"]) as unknown[] ?? []).join(", ")} onBlur={e => { const values = e.currentTarget.value.split(",").map(v => v.trim()).filter(Boolean); update([...base, String(f.type ?? "GATHERING").toUpperCase() === "CRAFTING" ? "craft-materials" : "gather-materials"], values); }}/></Field>
          </div>
        </article>; })}
      </section>}
      {showCrafting && <section className="ecology-panel"><div className="ecology-panel-heading"><div><h3>Custom recipe definitions</h3><p>{recipes.length} recipe(s). Recipes are unlocked per player after gathering one of their discovery materials.</p></div></div>
        <div className="ecology-create-row"><input value={recipeId} onChange={e => setRecipeId(e.currentTarget.value)} placeholder="reinforced-hatchet" aria-label="New recipe ID"/><button className="primary-button" onClick={addRecipe}><Plus size={15}/> Add recipe</button></div>
        {recipes.map(([id, raw]) => { const f = obj(raw), base = ["crafting", "recipes", id] as Array<string | number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <Field label="Recipe type"><select value={String(f.type ?? "SHAPED").toUpperCase()} onChange={e => { const type = e.currentTarget.value; update(base, type === "SHAPELESS" ? { ...f, type, ingredients: ["IRON_INGOT", "STICK"] } : { ...f, type, shape: ["II", " S"], ingredients: { I: "IRON_INGOT", S: "STICK" } }); }}>{["SHAPED", "SHAPELESS"].map(v => <option key={v}>{v}</option>)}</select></Field>
            <Field label="Result material"><input defaultValue={String(f.result ?? "IRON_AXE")} onBlur={e => update([...base, "result"], e.currentTarget.value.trim().toUpperCase())}/></Field>
            <Field label="Result amount"><input type="number" min="1" max="64" value={Number(f.amount ?? 1)} onChange={e => { const v = e.currentTarget.valueAsNumber; if (Number.isSafeInteger(v) && v >= 1 && v <= 64) update([...base, "amount"], v); }}/></Field>
            <Field label="Experience reward"><input type="number" min="0" max="1000000" value={Number(f["experience-reward"] ?? 5)} onChange={e => { const v = e.currentTarget.valueAsNumber; if (Number.isSafeInteger(v) && v >= 0 && v <= 1000000) update([...base, "experience-reward"], v); }}/></Field>
            <Field label="Discovery block materials" hint="Comma-separated; at least one required"><input defaultValue={((f["discover-on-gather"] as unknown[]) ?? []).join(", ")} onBlur={e => update([...base, "discover-on-gather"], e.currentTarget.value.split(",").map(v => v.trim().toUpperCase()).filter(Boolean))}/></Field>
            <Field label="Linked profession ID" hint="Optional; must match a configured profession"><select value={String(f.profession ?? "")} onChange={e => update([...base, "profession"], e.currentTarget.value)}><option value="">No profession</option>{professions.map(([pid]) => <option key={pid} value={pid}>{pid}</option>)}</select></Field>
            {String(f.type ?? "SHAPED").toUpperCase() === "SHAPED" ? <>
              <Field label="Shape rows" hint="Separate rows with |; 1–3 rows, equal width, 1–3 chars"><input defaultValue={((f.shape as string[]) ?? []).join("|")} onBlur={e => update([...base, "shape"], e.currentTarget.value.split("|").map(v => v.trimEnd()))}/></Field>
              <Field label="Ingredient symbol mappings" hint="Comma-separated SYMBOL=MATERIAL pairs"><input defaultValue={Object.entries(obj(f.ingredients)).map(([k,v]) => k + "=" + v).join(", ")} onBlur={e => { const map: Record<string,string> = {}; for (const part of e.currentTarget.value.split(",").map(v => v.trim()).filter(Boolean)) { const [k,v] = part.split("=").map(s => s.trim()); if (k && v) map[k] = v.toUpperCase(); } update([...base, "ingredients"], map); }}/></Field>
            </> : <Field label="Ingredients" hint="Comma-separated material names; 1–9"><input defaultValue={((f.ingredients as string[]) ?? []).join(", ")} onBlur={e => update([...base, "ingredients"], e.currentTarget.value.split(",").map(v => v.trim().toUpperCase()).filter(Boolean))}/></Field>}
          </div>
        </article>; })}
      </section>}
    </>}
    <div className="ecology-editor-footer"><Info size={15}/> Changes update the imported YAML draft only. Unknown sections and unrelated YAML are retained. Paper remains responsible for checking actual Bukkit materials, recipe result stack sizes, and referenced currency IDs at startup.</div>
  </div>;
}
