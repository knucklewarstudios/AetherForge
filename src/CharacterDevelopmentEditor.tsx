import { useMemo, useState } from "react";
import { BookOpen, Info, Plus, Shield, Sparkles, Trash2, WandSparkles } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateCharacterDevelopmentConfiguration } from "./config/character-development-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
const entries = (content: string, path: Array<string | number>): Array<[string, unknown]> => {
  try { return readYamlMapEntries(content, path); } catch { return []; }
};
const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function AddRow({ value, onChange, onAdd, placeholder, label }: { value: string; onChange: (value: string) => void; onAdd: () => void; placeholder: string; label: string }) {
  return <div className="ability-create-row"><input value={value} onChange={event => onChange(event.currentTarget.value)} placeholder={placeholder} aria-label={label + " ID"}/><button className="primary-button" onClick={onAdd}><Plus size={15}/> Add {label}</button></div>;
}

export default function CharacterDevelopmentEditor({ file, onContentChange }: Props) {
  const content = file.content;
  const [error, setError] = useState("");
  const [specializationId, setSpecializationId] = useState("");
  const [treeId, setTreeId] = useState("");
  const [statusId, setStatusId] = useState("");
  const [nodeIds, setNodeIds] = useState<Record<string, string>>({});
  const roots = useMemo(() => entries(content, []), [content]);
  const validation = useMemo(() => validateCharacterDevelopmentConfiguration(content), [content]);
  const relevant = ["character-progression", "specializations", "skill-trees", "status-effects"];
  if (!file.sections.some(section => relevant.includes(section.key))) return null;
  const blocked = !file.parseable || validation.some(value => value.code.includes("duplicate") || value.code.endsWith("-root") || value.code === "status-root");
  const progression = object(roots.find(([key]) => key === "character-progression")?.[1]);
  const specializationRoots = object(roots.find(([key]) => key === "specializations")?.[1]);
  const specializationEntries = entries(content, ["specializations", "definitions"]);
  const treeEntries = entries(content, ["skill-trees"]);
  const statusRoots = object(roots.find(([key]) => key === "status-effects")?.[1]);
  const statusDefinitions = entries(content, ["status-effects", "definitions"]);
  const periodicEntries = entries(content, ["status-effects", "periodic"]);
  const abilities = entries(content, ["abilities"]);
  const abilityIds = new Set(abilities.map(([id]) => id));

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The configuration could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The configuration could not be removed."); }
  }
  function addSpecialization() {
    const id = specializationId.trim();
    if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id) || specializationEntries.some(([key]) => key === id)) { setError("Use a unique specialization ID with 1–48 lowercase letters, numbers, underscores, or hyphens."); return; }
    update(["specializations", "definitions", id], { name: id, description: "" }); setSpecializationId("");
  }
  function addTree() {
    const id = treeId.trim();
    if (!ID.test(id) || treeEntries.some(([key]) => key === id)) { setError("Use a unique skill-tree ID with 1–64 lowercase letters, numbers, dots, underscores, or hyphens."); return; }
    update(["skill-trees", id], { "first-node": { ability: "", "required-level": 1, prerequisites: [] } }); setTreeId("");
  }
  function addStatus() {
    const id = statusId.trim();
    if (!ID.test(id) || id === "stun" || statusDefinitions.some(([key]) => key === id)) { setError("Use a unique valid custom status-effect ID. 'stun' is reserved by Aetheriam."); return; }
    update(["status-effects", "definitions", id], { category: "BENEFICIAL", "stacking-policy": "REFRESH_DURATION" }); setStatusId("");
  }
  function updateEntry(path: Array<string | number>, key: string, value: unknown) {
    update([...path, key], value);
  }

  return <div className="ecology-editor">
    <div className="ecology-heading">
      <div className="ecology-heading-icon"><WandSparkles size={22}/></div>
      <div><div className="eyebrow">CHARACTER SYSTEMS STUDIO</div><h2>Character development studio</h2><p>Shape character progression, additive specializations, ability unlock trees, and status effects using Aetheriam's verified configuration schema.</p></div>
    </div>
    <div className="ecology-source-note"><Info size={15}/><span>Verified against CharacterProgressionService, PlayerProfile, MinecraftExperienceCurve, SpecializationConfiguration, SkillTreeConfiguration, StatusEffectConfiguration, and PeriodicStatusEffectConfiguration in Aetheriam { "a705679" }. Character level cap (100), XP curve, and attribute-point schedule are implemented in code, not configurable YAML values.</span></div>
    {blocked ? <div className="ecology-blocked"><Shield size={19}/><div><strong>Character development editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate character-progression, specializations, skill-trees, or status-effects mappings and YAML syntax errors manually. AetherForge preserves the original document and will not guess which duplicate Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Character progression</h3><p>Configure the currency fee for resetting allocated attributes.</p></div></div>
        <Field label="Skill redistribution fee" hint="Positive whole currency units. The reset operation debits the wallet transactionally.">
          <input type="number" min={1} step={1} value={Number(progression["skill-reset-fee"] ?? 100)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(value) && value >= 1) update(["character-progression", "skill-reset-fee"], value); }}/>
        </Field>
        <div className="ecology-source-note"><Info size={15}/><span>Character XP is persisted separately from vanilla XP, survives death, and caps at level 100. The current runtime uses the Minecraft XP curve and awards increasing attribute points by ten-level bands. Those rules cannot be edited in config.yml; this Studio deliberately does not invent controls for them.</span></div>
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Specializations</h3><p>Definitions are additive. Players may activate multiple configured specializations simultaneously; no exclusive class lock is applied.</p></div></div>
        <AddRow value={specializationId} onChange={setSpecializationId} onAdd={addSpecialization} placeholder="spellblade" label="specialization"/>
        {specializationEntries.map(([id, raw]) => {
          const fields = object(raw);
          return <div className="ability-card" key={id}>
            <div className="ability-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["specializations", "definitions", id])}><Trash2 size={13}/> Remove</button></div>
            <div className="ability-field-grid">
              <Field label="Display name"><input maxLength={64} value={String(fields.name ?? id)} onChange={event => updateEntry(["specializations", "definitions", id], "name", event.currentTarget.value)}/></Field>
              <Field label="Description"><input maxLength={240} value={String(fields.description ?? "")} onChange={event => updateEntry(["specializations", "definitions", id], "description", event.currentTarget.value)}/></Field>
            </div>
          </div>;
        })}
        {specializationEntries.length === 0 && <p className="no-abilities">No specialization definitions configured.</p>}
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Skill trees</h3><p>Each node unlocks one configured ability at a required character level and may depend on other nodes in the same tree.</p></div></div>
        <AddRow value={treeId} onChange={setTreeId} onAdd={addTree} placeholder="arcane-path" label="skill tree"/>
        {treeEntries.map(([id, raw]) => {
          const nodes = entries(content, ["skill-trees", id]);
          return <div className="ability-card" key={id}>
            <div className="ability-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["skill-trees", id])}><Trash2 size={13}/> Remove tree</button></div>
            {nodes.map(([nodeId, rawNode]) => {
              const node = object(rawNode);
              const prerequisites = Array.isArray(node.prerequisites) ? node.prerequisites.map(String).join(", ") : "";
              return <div className="ability-card" key={nodeId}>
                <div className="ability-card-title"><strong>{nodeId}</strong><button className="ability-remove" onClick={() => remove(["skill-trees", id, nodeId])}><Trash2 size={13}/> Remove node</button></div>
                <div className="ability-field-grid">
                  <Field label="Ability" hint="Must match an entry under abilities"><select value={String(node.ability ?? "")} onChange={event => update(["skill-trees", id, nodeId, "ability"], event.currentTarget.value)}><option value="">Select ability</option>{abilities.map(([ability]) => <option key={ability} value={ability}>{ability}</option>)}</select></Field>
                  <Field label="Required character level"><input type="number" min={1} max={100} step={1} value={Number(node["required-level"] ?? 1)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(value) && value >= 1 && value <= 100) update(["skill-trees", id, nodeId, "required-level"], value); }}/></Field>
                  <Field label="Prerequisite node IDs" hint="Comma-separated; leave blank for no prerequisites"><input value={prerequisites} onChange={event => update(["skill-trees", id, nodeId, "prerequisites"], event.currentTarget.value.split(",").map(value => value.trim()).filter(Boolean))}/></Field>
                </div>
              </div>;
            })}
            <AddRow value={nodeIds[id] ?? ""} onChange={value => setNodeIds(current => ({...current, [id]: value}))} placeholder="second-node" label="node" onAdd={() => {
              const nodeId = (nodeIds[id] ?? "").trim();
              if (!ID.test(nodeId) || nodes.some(([key]) => key === nodeId)) { setError("Use a unique valid node ID within this tree."); return; }
              update(["skill-trees", id, nodeId], { ability: "", "required-level": 1, prerequisites: [] });
              setNodeIds(current => ({...current, [id: ""]}));
            }}/>
          </div>;
        })}
        {treeEntries.length === 0 && <p className="no-abilities">No skill trees configured. Add abilities in Combat Studio before assigning them to nodes.</p>}
        <div className="ecology-source-note"><Info size={15}/><span>Aetheriam validates each tree as a batch: node IDs and ability IDs must be valid, each ability may appear only once per tree, prerequisites must exist in the same tree, and prerequisite cycles are rejected. Required levels are 1–100.</span></div>
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Status effects</h3><p>Configure effect categories and stacking behavior. The built-in stun effect cannot be overridden.</p></div></div>
        <AddRow value={statusId} onChange={setStatusId} onAdd={addStatus} placeholder="battle-focus" label="status effect"/>
        {statusDefinitions.map(([id, raw]) => {
          const fields = object(raw);
          return <div className="ability-card" key={id}>
            <div className="ability-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["status-effects", "definitions", id])}><Trash2 size={13}/> Remove</button></div>
            <div className="ability-field-grid">
              <Field label="Category"><select value={String(fields.category ?? "BENEFICIAL")} onChange={event => updateEntry(["status-effects", "definitions", id], "category", event.currentTarget.value)}><option>BENEFICIAL</option><option>HARMFUL</option><option>CROWD_CONTROL</option></select></Field>
              <Field label="Stacking policy"><select value={String(fields["stacking-policy"] ?? "REFRESH_DURATION")} onChange={event => updateEntry(["status-effects", "definitions", id], "stacking-policy", event.currentTarget.value)}><option>REFRESH_DURATION</option><option>REPLACE_IF_STRONGER</option><option>STACK_INTENSITY</option><option>IGNORE</option></select></Field>
              {fields["stacking-policy"] === "STACK_INTENSITY" && <Field label="Maximum stacks"><input type="number" min={1} step={1} value={Number(fields["maximum-stacks"] ?? 1)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(value) && value >= 1) updateEntry(["status-effects", "definitions", id], "maximum-stacks", value); }}/></Field>}
            </div>
          </div>;
        })}
        <div className="ecology-panel-heading"><div><h3>Periodic actions</h3><p>Attach an opt-in damage or healing pulse to a configured status effect.</p></div></div>
        {periodicEntries.map(([id, raw]) => {
          const fields = object(raw);
          return <div className="ability-card" key={id}>
            <div className="ability-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["status-effects", "periodic", id])}><Trash2 size={13}/> Remove</button></div>
            <div className="ability-field-grid">
              <Field label="Status effect"><select value={id} onChange={event => { const nextId = event.currentTarget.value; if (nextId && !periodicEntries.some(([key]) => key === nextId)) { const next = updateYamlValue(content, ["status-effects", "periodic", nextId], fields); onContentChange(deleteYamlValue(next, ["status-effects", "periodic", id])); } }}><option value={id}>{id}</option>{statusDefinitions.filter(([key]) => key !== id && !periodicEntries.some(([existing]) => existing === key)).map(([key]) => <option key={key}>{key}</option>)}</select></Field>
              <Field label="Action"><select value={String(fields.action ?? "DAMAGE")} onChange={event => updateEntry(["status-effects", "periodic", id], "action", event.currentTarget.value)}><option>DAMAGE</option><option>HEAL</option></select></Field>
              <Field label="Interval (ticks)"><input type="number" min={1} step={1} value={Number(fields["interval-ticks"] ?? 20)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(value) && value >= 1) updateEntry(["status-effects", "periodic", id], "interval-ticks", value); }}/></Field>
              <Field label="Amount per pulse"><input type="number" min={0.001} step={0.25} value={Number(fields["amount-per-pulse"] ?? 1)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value) && value > 0) updateEntry(["status-effects", "periodic", id], "amount-per-pulse", value); }}/></Field>
              <Field label="Potency scale"><input type="number" min={0} step={0.1} value={Number(fields["potency-scale"] ?? 0)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value) && value >= 0) updateEntry(["status-effects", "periodic", id], "potency-scale", value); }}/></Field>
              <Field label="Stack scale"><input type="number" min={0} step={0.1} value={Number(fields["stack-scale"] ?? 0)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value) && value >= 0) updateEntry(["status-effects", "periodic", id], "stack-scale", value); }}/></Field>
              <Field label="Maximum amount per pulse"><input type="number" min={0.001} step={0.25} value={Number(fields["maximum-amount-per-pulse"] ?? fields["amount-per-pulse"] ?? 1)} onChange={event => { const value = event.currentTarget.valueAsNumber; if (Number.isFinite(value) && value > 0) updateEntry(["status-effects", "periodic", id], "maximum-amount-per-pulse", value); }}/></Field>
              {fields.action === "DAMAGE" && <Field label="Damage type"><select value={String(fields["damage-type"] ?? "PHYSICAL")} onChange={event => updateEntry(["status-effects", "periodic", id], "damage-type", event.currentTarget.value)}><option>PHYSICAL</option><option>MAGICAL</option><option>TRUE</option></select></Field>}
            </div>
          </div>;
        })}
        <AddRow value={nodeIds["periodic"] ?? ""} onChange={value => setNodeIds(current => ({...current, periodic: value}))} placeholder="burn" label="periodic action" onAdd={() => {
          const id = (nodeIds["periodic"] ?? "").trim();
          if (!ID.test(id) || !statusDefinitions.some(([key]) => key === id) || periodicEntries.some(([key]) => key === id)) { setError("Choose a unique periodic action ID that matches a configured status effect."); return; }
          update(["status-effects", "periodic", id], { action: "DAMAGE", "interval-ticks": 20, "amount-per-pulse": 1, "damage-type": "PHYSICAL" });
          setNodeIds(current => ({...current, periodic: ""}));
        }}/>
        <div className="ecology-source-note"><Info size={15}/><span>Periodic actions support DAMAGE or HEAL. Damage types are PHYSICAL, MAGICAL, or TRUE. Interval is at least one tick; amount and maximum pulse amount must be positive; potency and stack scales are non-negative. The runtime caps the calculated pulse at maximum-amount-per-pulse.</span></div>
      </section>
    </>}
    <div className="combat-editor-footer"><Sparkles size={15}/> Changes are written into the imported YAML draft. Unrecognized settings remain in the document. Export your files from the Export Center when ready.</div>
  </div>;
}
