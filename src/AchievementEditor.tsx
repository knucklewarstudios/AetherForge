import { useMemo, useState } from "react";
import { Award, Info, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
const periods = ["definitions", "repeatable", "daily", "weekly"] as const;
const categories = ["COMBAT", "EXPLORATION", "CRAFTING", "QUESTS", "SOCIAL", "PROGRESSION"];
const objectives: Record<string, string[]> = {
  COMBAT: ["KILL"], EXPLORATION: ["DISCOVER_REGION"], CRAFTING: ["CRAFT"],
  QUESTS: ["COMPLETE_QUEST"], SOCIAL: ["COMPLETE_TRADE", "JOIN_PARTY"],
  PROGRESSION: ["LEVEL_UP", "ABILITY_UNLOCK"],
};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) {
  return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={(event) => onCommit(event.currentTarget.value)} /></Field>;
}
function NumberField({ label, value, onCommit }: { label: string; value: unknown; onCommit: (value: number) => void }) {
  return <Field label={label}><input type="number" min={0} max={1000000000} step={1} defaultValue={Number(value ?? 0)} onBlur={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(next) && next >= 0 && next <= 1000000000) onCommit(next); }} /></Field>;
}
export default function AchievementEditor({ file, onContentChange }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const content = file.content;
  const groups = useMemo(() => Object.fromEntries(periods.map((period) => [period, entries(content, ["achievements", period])])) as Record<typeof periods[number], Array<[string, unknown]>>, [content]);
  const rootCount = entries(content, []).filter(([key]) => key === "achievements").length;
  const duplicate = file.issues.some((issue) => issue.code === "duplicate-key" && issue.section === "achievements");
  const blocked = !file.parseable || rootCount > 1 || duplicate;
  const hasSection = file.sections.some((section) => section.key === "achievements");
  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Achievement setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Achievement could not be removed."); }
  }
  function add(period: typeof periods[number]) {
    const id = (drafts[period] ?? "").trim();
    const allIds = periods.flatMap((key) => groups[key].map(([entryId]) => entryId));
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || allIds.includes(id)) {
      setError("Achievement IDs must be unique across all periods and use 2–64 lowercase letters, numbers, underscores, or hyphens.");
      return;
    }
    update(["achievements", period, id], {
      title: id.replace(/[-_]/g, " ").replace(/\\b\\w/g, (letter) => letter.toUpperCase()),
      description: "Describe the achievement objective.",
      category: "COMBAT", objective: "KILL", target: "*",
      "required-progress": 1, "currency-reward": 1, "currency-id": "gold",
    });
    setDrafts((current) => ({ ...current, [period]: "" }));
  }
  if (!hasSection) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Award size={22}/></div><div><div className="eyebrow">ACHIEVEMENT STUDIO</div><h2>Achievements & challenges</h2><p>Design permanent milestones, repeatable achievements, and UTC-based daily and weekly challenges.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Controls follow Aetheriam's AchievementModule. Supported categories are COMBAT, EXPLORATION, CRAFTING, QUESTS, SOCIAL, and PROGRESSION. Objectives must match their category. IDs are unique across all four periods. Each entry needs at least one reward; title and cosmetic rewards must reference IDs configured in Aetheriam's identity catalog.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Achievement editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate achievements mappings or YAML syntax errors manually. Original entries remain preserved; AetherForge will not guess which mapping the server should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      {periods.map((period) => <section className="ecology-panel" key={period}>
        <div className="ecology-panel-heading"><div><h3>{period === "definitions" ? "Permanent achievements" : period === "repeatable" ? "Repeatable achievements" : period === "daily" ? "Daily challenges (UTC)" : "Weekly challenges (UTC)"}</h3><p>{groups[period].length} definition(s). {period === "definitions" ? "Completed permanently." : period === "repeatable" ? "Restart after reward delivery." : "Reset on UTC calendar boundaries."}</p></div></div>
        <div className="ecology-create-row"><input value={drafts[period] ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [period]: event.currentTarget.value }))} placeholder="first-victory" aria-label={"New " + period + " achievement ID"}/><button className="primary-button" onClick={() => add(period)}><Plus size={15}/> Add definition</button></div>
        {groups[period].length === 0 && <p className="ecology-empty">No definitions configured in this period.</p>}
        {groups[period].map(([id, raw]) => {
          const item = object(raw), base = ["achievements", period, id] as Array<string | number>;
          const category = String(item.category ?? "COMBAT").toUpperCase();
          const validObjectives = objectives[category] ?? objectives.COMBAT;
          const objective = String(item.objective ?? validObjectives[0]).toUpperCase();
          return <article className="ecology-card" key={id}>
            <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
            <div className="ecology-grid">
              <TextField label="Display title" value={item.title} hint="1–64 characters" onCommit={(v) => update([...base, "title"], v)}/>
              <TextField label="Description" value={item.description} hint="1–256 characters" onCommit={(v) => update([...base, "description"], v)}/>
              <Field label="Category"><select value={category} onChange={(event) => { const next = event.currentTarget.value; try { let yaml = updateYamlValue(content, [...base, "category"], next); yaml = updateYamlValue(yaml, [...base, "objective"], objectives[next][0]); onContentChange(yaml); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "Achievement category could not be updated."); } }}>{categories.map((value) => <option key={value}>{value}</option>)}</select></Field>
              <Field label="Objective"><select value={validObjectives.includes(objective) ? objective : validObjectives[0]} onChange={(event) => update([...base, "objective"], event.currentTarget.value)}>{validObjectives.map((value) => <option key={value}>{value}</option>)}</select></Field>
              <TextField label="Target" value={item.target ?? "*"} hint="Use * for any target" onCommit={(v) => update([...base, "target"], v === "*" ? "*" : v.toUpperCase())}/>
              <NumberField label="Required progress" value={item["required-progress"] ?? 1} onCommit={(v) => update([...base, "required-progress"], Math.max(1, v))}/>
              <NumberField label="Currency reward" value={item["currency-reward"] ?? 0} onCommit={(v) => update([...base, "currency-reward"], v)}/>
              <TextField label="Currency ID" value={item["currency-id"] ?? "gold"} hint="Must exist in Economy Studio" onCommit={(v) => update([...base, "currency-id"], v.toLowerCase())}/>
              <TextField label="Title reward ID" value={item["title-reward"] ?? ""} hint="Optional identity catalog ID" onCommit={(v) => v.trim() ? update([...base, "title-reward"], v.toLowerCase()) : remove([...base, "title-reward"])}/>
              <TextField label="Cosmetic reward ID" value={item["cosmetic-reward"] ?? ""} hint="Optional identity catalog ID" onCommit={(v) => v.trim() ? update([...base, "cosmetic-reward"], v.toLowerCase()) : remove([...base, "cosmetic-reward"])}/>
            </div>
            {Number(item["required-progress"] ?? 1) < 1 && <p className="ecology-runtime-note">Required progress must be at least 1.</p>}
            {Number(item["currency-reward"] ?? 0) === 0 && !item["title-reward"] && !item["cosmetic-reward"] && <p className="ecology-runtime-note">This definition currently has no reward. Aetheriam will reject it until at least one reward is configured.</p>}
          </article>;
        })}
      </section>)}
    </>}
  </div>;
}
