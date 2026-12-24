import { useMemo, useState } from "react";
import { Info, Leaf, Plus, Trash2, CloudSun } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateWorldEnvironmentConfiguration } from "./config/world-environment-validation";
type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> { try { return readYamlMapEntries(content, path); } catch { return []; } }
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) { return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>; }
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) { return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={event => onCommit(event.currentTarget.value)}/></Field>; }
function NumberField({ label, value, onCommit, min, max, step = 1 }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number; step?: number }) { return <Field label={label}><input type="number" min={min} max={max} step={step} defaultValue={Number(value)} onBlur={event => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= min && next <= max && (step !== 1 || Number.isSafeInteger(next))) onCommit(next); }}/></Field>; }
function Heading({ title, description }: { title: string; description: string }) { return <div className="ecology-panel-heading"><div><h3>{title}</h3><p>{description}</p></div></div>; }
function AddRow({ value, onChange, onAdd, placeholder, label }: { value: string; onChange: (value: string) => void; onAdd: () => void; placeholder: string; label: string }) { return <div className="ecology-create-row"><input value={value} onChange={event => onChange(event.currentTarget.value)} placeholder={placeholder} aria-label={"New " + label + " ID"}/><button className="primary-button" onClick={onAdd}><Plus size={15}/> Add {label}</button></div>; }
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
export default function WorldEnvironmentEditor({ file, onContentChange }: Props) {
  const [worldId, setWorldId] = useState(""); const [hazardId, setHazardId] = useState(""); const [error, setError] = useState("");
  const content = file.content;
  const roots = entries(content, []).filter(([key]) => key === "world-environment");
  const root = object(roots[0]?.[1]);
  const defaults = object(root.defaults);
  const worlds = useMemo(() => entries(content, ["world-environment", "worlds"]), [content]);
  const hazards = useMemo(() => entries(content, ["world-environment", "hazards"]), [content]);
  const validation = useMemo(() => validateWorldEnvironmentConfiguration(content), [content]);
  const blocked = !file.parseable || roots.length > 1 || validation.some(x => x.code === "world-environment-duplicate-root" || x.code === "world-environment-duplicate-nested");
  const hasSection = file.sections.some(x => x.key === "world-environment");
  function update(path: Array<string | number>, value: unknown) { try { onContentChange(updateYamlValue(content, path, value)); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "World environment setting could not be updated."); } }
  function remove(path: Array<string | number>) { try { onContentChange(deleteYamlValue(content, path)); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "World environment setting could not be removed."); } }
  function addWorld() {
    const id = worldId.trim();
    if (!id || id.length > 64 || worlds.some(([key]) => key === id)) { setError("World names must be unique and contain 1–64 characters."); return; }
    update(["world-environment", "worlds", id], {}); setWorldId("");
  }
  function addHazard() {
    const id = hazardId.trim();
    if (!idPattern.test(id) || hazards.some(([key]) => key === id)) { setError("Hazard IDs must be unique and use 2–64 lowercase letters, numbers, underscores, or hyphens."); return; }
    update(["world-environment", "hazards", id], { world: "world", bounds: { "min-x": 0, "max-x": 10, "min-y": 50, "max-y": 80, "min-z": 0, "max-z": 10 }, damage: 2, "interval-ticks": 40 }); setHazardId("");
  }
  if (!hasSection) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><CloudSun size={22}/></div><div><div className="eyebrow">WORLD SYSTEMS STUDIO</div><h2>World environment studio</h2><p>Configure shared world behavior, world-specific overrides, the seasonal calendar, and opt-in environmental hazards.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Controls are verified against Aetheriam's WorldEnvironmentConfiguration and WorldEnvironmentService. Persistent building enables world autosave and a shutdown save; disabling it opts out of the engine's explicit save guarantee but does not roll back blocks. Day/night and weather cycles use shared world gamerules. Seasons derive from saved world time and each configured season lasts 1–365 in-game days. Hazards are axis-aligned cuboids and deal damage through Bukkit's normal damage event. No world generation is configured here.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>World environment editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate world-environment mappings, duplicate nested keys, or YAML syntax errors manually. AetherForge preserves both entries and will not guess which setting Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel"><Heading title="Default world rules" description="These shared settings apply to worlds without a specific override. Missing world override values inherit these defaults."/>
        <div className="ecology-grid">
          {([["persistent-building","Persistent building / autosave"],["day-night-cycle","Day and night cycle"],["weather-cycle","Weather cycle"]] as const).map(([key,label]) => <Field key={key} label={label}><select value={String(defaults[key] ?? true)} onChange={event => update(["world-environment","defaults",key], event.currentTarget.value === "true")}><option value="true">Enabled</option><option value="false">Disabled</option></select></Field>)}
        </div>
      </section>
      <section className="ecology-panel"><Heading title="Per-world overrides" description={worlds.length + " world override(s). Each world can override any default independently; omitted values inherit the defaults."}/>
        <AddRow value={worldId} onChange={setWorldId} onAdd={addWorld} placeholder="resource_world" label="world"/>
        {worlds.map(([id,raw]) => { const rules = object(raw), base = ["world-environment","worlds",id] as Array<string|number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove world</button></div>
          <div className="ecology-grid">{([["persistent-building","Persistent building / autosave"],["day-night-cycle","Day and night cycle"],["weather-cycle","Weather cycle"]] as const).map(([key,label]) => <Field key={key} label={label}><select value={String(rules[key] ?? "inherit")} onChange={event => event.currentTarget.value === "inherit" ? remove([...base,key]) : update([...base,key], event.currentTarget.value === "true")}><option value="inherit">Inherit default</option><option value="true">Enabled</option><option value="false">Disabled</option></select></Field>)}</div>
        </article>; })}
      </section>
      <section className="ecology-panel"><Heading title="Season calendar" description="The calendar cycles Spring → Summer → Autumn → Winter based on each world's saved in-game day."/>
        <div className="ecology-grid"><NumberField label="Days per season" min={1} max={365} value={root["season-length-days"] ?? 7} onCommit={value => update(["world-environment","season-length-days"], value)}/></div>
      </section>
      <section className="ecology-panel"><Heading title="Environmental hazards" description={hazards.length + " configured hazard zone(s). Players inside a zone receive the configured damage at its interval. Hazards are disabled when this mapping is empty."}/>
        <AddRow value={hazardId} onChange={setHazardId} onAdd={addHazard} placeholder="ashlands" label="hazard"/>
        {hazards.map(([id,raw]) => { const hazard = object(raw), bounds = object(hazard.bounds), base = ["world-environment","hazards",id] as Array<string|number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove hazard</button></div>
          <div className="ecology-grid">
            <TextField label="World name" value={hazard.world ?? "world"} onCommit={value => update([...base,"world"],value)}/>
            <NumberField label="Damage per trigger" min={0.000001} max={1000} step={0.1} value={hazard.damage ?? 2} onCommit={value => update([...base,"damage"],value)}/>
            <NumberField label="Interval (ticks)" min={20} max={1000000} value={hazard["interval-ticks"] ?? 40} onCommit={value => update([...base,"interval-ticks"],value)}/>
          </div>
          <div className="ecology-subheading"><Leaf size={14}/> Cuboid bounds (inclusive block coordinates)</div>
          <div className="ecology-grid">{(["min-x","max-x","min-y","max-y","min-z","max-z"] as const).map(key => <NumberField key={key} label={key} min={-2147483648} max={2147483647} value={bounds[key] ?? (key.startsWith("min") ? 0 : 10)} onCommit={value => update([...base,"bounds",key],value)}/>)}</div>
        </article>; })}
      </section>
    </>}
  </div>;
}
