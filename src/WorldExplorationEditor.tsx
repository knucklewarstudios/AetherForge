import { useMemo, useState } from "react";
import { Compass, Info, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
function object(value: unknown): Mapping {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
}
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
function countRoot(content: string, key: string): number {
  return entries(content, []).filter(([name]) => name === key).length;
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="exploration-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function NumberField({ label, value, onCommit, min, max, hint, step = 1 }: { label: string; value: number; onCommit: (value: number) => void; min: number; max: number; hint?: string; step?: number }) {
  return <Field label={label} hint={hint}><input type="number" min={min} max={max} step={step} defaultValue={value} onBlur={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next) && (step !== 1 || Number.isSafeInteger(next)) && next >= min && next <= max) onCommit(next); }}/></Field>;
}

export default function WorldExplorationEditor({ file, onContentChange }: Props) {
  const [regionId, setRegionId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const regions = useMemo(() => entries(content, ["exploration", "regions"]), [content]);
  const blocked = countRoot(content, "exploration") > 1;
  const hasSection = file.sections.some((section) => section.key === "exploration");

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The exploration setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The region could not be removed."); }
  }
  function addRegion() {
    const id = regionId.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || regions.some(([key]) => key === id)) {
      setError("Region IDs must be unique, 2–64 lowercase characters using letters, numbers, underscores, or hyphens."); return;
    }
    update(["exploration", "regions", id], {
      name: "New Region", description: "", world: "world",
      bounds: { "min-x": 0, "max-x": 0, "min-y": -64, "max-y": 320, "min-z": 0, "max-z": 0 },
      "recommended-level": 1, "discovery-xp": 0, "discovery-currency": 0,
      "discovery-currency-id": "gold", "event-schedule": "",
      "enemy-scaling": { enabled: false, "damage-per-level-difference": 0.02, "minimum-damage-multiplier": 0.5, "maximum-damage-multiplier": 2.0 }
    });
    setRegionId("");
  }

  if (!file.parseable || !hasSection) return null;
  return <div className="exploration-editor">
    <div className="exploration-editor-heading"><div className="exploration-heading-icon"><Compass size={21}/></div><div><div className="eyebrow">WORLD SYSTEMS STUDIO</div><h2>Exploration regions</h2><p>Define rectangular discovery regions, one-time rewards, recommended levels, and optional local enemy scaling.</p></div></div>
    <div className="exploration-source-note"><Info size={15}/><span>Regions are inclusive block-coordinate bounds. Discovery rewards are one-time per player and region. Recommended levels guide difficulty only; they never gate entry. Event schedules are informational text, not an event scheduler.</span></div>
    {blocked ? <div className="exploration-blocked"><Info size={19}/><div><strong>Exploration editor locked: duplicate top-level section</strong><p>This YAML contains multiple <code>exploration:</code> mappings. Both are preserved. Resolve the duplicate manually before editing so AetherForge does not choose which mapping the server should load.</p></div></div> : <>
      {error && <div className="exploration-error">{error}</div>}
      <section className="exploration-panel">
        <div className="exploration-panel-heading"><div><h3>Configured regions</h3><p>{regions.length} region definition{regions.length === 1 ? "" : "s"}</p></div></div>
        <div className="exploration-create-row"><input value={regionId} onChange={(event) => setRegionId(event.currentTarget.value)} placeholder="emerald-forest" aria-label="New region ID"/><button className="primary-button" onClick={addRegion}><Plus size={15}/> Add region</button></div>
        {regions.length === 0 && <p className="exploration-empty">No exploration regions are configured. Add a region to define its world bounds and discovery behavior.</p>}
        {regions.map(([id, raw]) => {
          const fields = object(raw), bounds = object(fields.bounds), scaling = object(fields["enemy-scaling"]);
          return <article className="exploration-region-card" key={id}>
            <div className="exploration-card-title"><strong>{id}</strong><button className="exploration-remove" onClick={() => remove(["exploration", "regions", id])}><Trash2 size={14}/> Remove region</button></div>
            <div className="exploration-field-grid">
              <Field label="Display name"><input defaultValue={String(fields.name ?? id)} onBlur={(event) => update(["exploration", "regions", id, "name"], event.currentTarget.value)}/></Field>
              <Field label="World name" hint="Exact Bukkit world name"><input defaultValue={String(fields.world ?? "world")} onBlur={(event) => update(["exploration", "regions", id, "world"], event.currentTarget.value)}/></Field>
              <Field label="Description"><textarea rows={2} defaultValue={String(fields.description ?? "")} onBlur={(event) => update(["exploration", "regions", id, "description"], event.currentTarget.value)}/></Field>
              <NumberField label="Recommended level" value={Number(fields["recommended-level"] ?? 1)} min={1} max={100} hint="Guidance only; no entry restriction" onCommit={(value) => update(["exploration", "regions", id, "recommended-level"], value)}/>
              <NumberField label="Discovery XP" value={Number(fields["discovery-xp"] ?? 0)} min={0} max={Number.MAX_SAFE_INTEGER} onCommit={(value) => update(["exploration", "regions", id, "discovery-xp"], value)}/>
              <NumberField label="Discovery currency" value={Number(fields["discovery-currency"] ?? 0)} min={0} max={Number.MAX_SAFE_INTEGER} onCommit={(value) => update(["exploration", "regions", id, "discovery-currency"], value)}/>
              <Field label="Currency ID" hint="Defaults to gold"><input defaultValue={String(fields["discovery-currency-id"] ?? "gold")} onBlur={(event) => update(["exploration", "regions", id, "discovery-currency-id"], event.currentTarget.value)}/></Field>
              <Field label="Event schedule note" hint="Informational text only"><input defaultValue={String(fields["event-schedule"] ?? "")} onBlur={(event) => update(["exploration", "regions", id, "event-schedule"], event.currentTarget.value)}/></Field>
            </div>
            <div className="exploration-subheading">Inclusive block-coordinate bounds</div>
            <div className="exploration-field-grid exploration-bounds-grid">
              {(["min-x", "max-x", "min-y", "max-y", "min-z", "max-z"] as const).map((key) => <NumberField key={key} label={key} value={Number(bounds[key] ?? (key === "min-y" ? -64 : key === "max-y" ? 320 : 0))} min={key.endsWith("y") ? -2048 : -30000000} max={key.endsWith("y") ? 2048 : 30000000} onCommit={(value) => update(["exploration", "regions", id, "bounds", key], value)}/>)}
            </div>
            <div className="exploration-scaling">
              <label><input type="checkbox" checked={scaling.enabled === true} onChange={(event) => update(["exploration", "regions", id, "enemy-scaling", "enabled"], event.currentTarget.checked)}/><span><strong>Enable local enemy scaling</strong><small>Scales damage around the recommended character level; it does not impose an entry requirement.</small></span></label>
              <div className="exploration-field-grid">
                <NumberField label="Damage per level difference" value={Number(scaling["damage-per-level-difference"] ?? 0.02)} min={0} max={1} step={0.01} onCommit={(value) => update(["exploration", "regions", id, "enemy-scaling", "damage-per-level-difference"], value)}/>
                <NumberField label="Minimum damage multiplier" value={Number(scaling["minimum-damage-multiplier"] ?? 0.5)} min={0.01} max={10} step={0.01} onCommit={(value) => update(["exploration", "regions", id, "enemy-scaling", "minimum-damage-multiplier"], value)}/>
                <NumberField label="Maximum damage multiplier" value={Number(scaling["maximum-damage-multiplier"] ?? 2)} min={0.01} max={10} step={0.01} onCommit={(value) => update(["exploration", "regions", id, "enemy-scaling", "maximum-damage-multiplier"], value)}/>
              </div>
            </div>
          </article>;
        })}
      </section>
    </>}
  </div>;
}
