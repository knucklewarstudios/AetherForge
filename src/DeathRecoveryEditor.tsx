import { useMemo, useState } from "react";
import { Info, MapPin, Plus, Shield, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateDeathRecoveryConfiguration } from "./config/death-recovery-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> { try { return readYamlMapEntries(content, path); } catch { return []; } }
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) {
  return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={(event) => onCommit(event.currentTarget.value)}/></Field>;
}
function NumberField({ label, value, onCommit, min, max, step = 0.1, hint }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number; step?: number; hint?: string }) {
  return <Field label={label} hint={hint}><input type="number" min={min} max={max} step={step} defaultValue={Number(value)} onBlur={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= min && next <= max && (step !== 1 || Number.isSafeInteger(next))) onCommit(next); }}/></Field>;
}
function PanelHeading({ title, description }: { title: string; description: string }) {
  return <div className="ecology-panel-heading"><div><h3>{title}</h3><p>{description}</p></div></div>;
}
export default function DeathRecoveryEditor({ file, onContentChange }: Props) {
  const [checkpointId, setCheckpointId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const checkpoints = useMemo(() => entries(content, ["death-recovery", "checkpoints"]), [content]);
  const roots = entries(content, []).filter(([key]) => key === "death-recovery");
  const validation = useMemo(() => validateDeathRecoveryConfiguration(content), [content]);
  const blocked = !file.parseable || roots.length > 1 || validation.some((entry) => entry.code === "death-recovery-duplicate-root" || entry.code === "death-recovery-duplicate-nested");
  const hasSection = file.sections.some((section) => section.key === "death-recovery");
  const settings = object(roots[0]?.[1]);
  const fallback = object(settings["default-respawn"]);
  const hasFallback = settings["default-respawn"] !== undefined;
  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The death recovery setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The death recovery setting could not be removed."); }
  }
  function addCheckpoint() {
    const id = checkpointId.trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || checkpoints.some(([key]) => key === id)) {
      setError("Checkpoint IDs must be unique and use 2–64 lowercase letters, numbers, underscores, or hyphens."); return;
    }
    update(["death-recovery", "checkpoints", id], { world: "world", x: 0, y: 64, z: 0, radius: 5 });
    setCheckpointId("");
  }
  function addFallback() {
    update(["death-recovery", "default-respawn"], { world: "world", x: 0.5, y: 65, z: 0.5, yaw: 0, pitch: 0 });
  }
  if (!hasSection) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Shield size={22}/></div><div><div className="eyebrow">PLAYER SYSTEMS STUDIO</div><h2>Death & recovery</h2><p>Configure recoverable bodies, resurrection limits, durability loss, respawn destinations, and persistent checkpoints.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Controls follow Aetheriam's DeathRecoveryConfiguration and DeathCheckpoint runtime. Character XP, levels, and allocated attributes are preserved on death; inventory is retained. Durability loss is a fraction (0.15 = 15%). Checkpoints activate inside a spherical radius and persist with player data.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Death & recovery editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate death-recovery mappings or YAML syntax errors manually. Both entries remain preserved; AetherForge will not choose which mapping Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <PanelHeading title="Recovery rules" description="Configure the limits used by resurrection abilities and recoverable death bodies."/>
        <div className="ecology-grid">
          <NumberField label="Equipment durability loss" hint="Fraction from 0 to 1 (0.15 = 15%)" value={settings["equipment-durability-loss-percent"] ?? 0} min={0} max={1} step={0.01} onCommit={(v) => update(["death-recovery", "equipment-durability-loss-percent"], v)}/>
          <NumberField label="Revive range (blocks)" hint="Greater than 0, at most 16" value={settings["revive-range"] ?? 4} min={0.01} max={16} onCommit={(v) => update(["death-recovery", "revive-range"], v)}/>
          <NumberField label="Revived health fraction" hint="Greater than 0, at most 1" value={settings["revive-health-fraction"] ?? 0.25} min={0.01} max={1} step={0.01} onCommit={(v) => update(["death-recovery", "revive-health-fraction"], v)}/>
          <NumberField label="Maximum revives per encounter" hint="Whole number from 1 to 100" value={settings["maximum-revives-per-encounter"] ?? 1} min={1} max={100} step={1} onCommit={(v) => update(["death-recovery", "maximum-revives-per-encounter"], v)}/>
          <TextField label="Resurrection ability ID" hint="Lowercase ability ID" value={settings["resurrection-ability-id"] ?? "resurrection"} onCommit={(v) => update(["death-recovery", "resurrection-ability-id"], v.toLowerCase())}/>
          <Field label="Allow resurrection during boss encounters"><select value={String(settings["allow-during-boss-encounters"] ?? false)} onChange={(event) => update(["death-recovery", "allow-during-boss-encounters"], event.currentTarget.value === "true")}><option value="false">Disabled</option><option value="true">Enabled</option></select></Field>
        </div>
        <p className="ecology-runtime-note">The runtime preserves inventory and vanilla level on death. The durability setting controls the configured equipment durability penalty; it does not configure XP loss.</p>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Default respawn location</h3><p>Optional fallback used when the player has no valid saved checkpoint.</p></div>{hasFallback ? <button className="ecology-remove" onClick={() => remove(["death-recovery", "default-respawn"])}><Trash2 size={14}/> Remove fallback</button> : <button className="primary-button" onClick={addFallback}><Plus size={15}/> Add fallback</button>}</div>
        {hasFallback && <article className="ecology-card"><div className="ecology-grid">
          <TextField label="World name" value={fallback.world} onCommit={(v) => update(["death-recovery", "default-respawn", "world"], v)}/>
          <NumberField label="X" value={fallback.x} min={-1e308} max={1e308} onCommit={(v) => update(["death-recovery", "default-respawn", "x"], v)}/>
          <NumberField label="Y" value={fallback.y} min={-1e308} max={1e308} onCommit={(v) => update(["death-recovery", "default-respawn", "y"], v)}/>
          <NumberField label="Z" value={fallback.z} min={-30000000} max={30000000} onCommit={(v) => update(["death-recovery", "default-respawn", "z"], v)}/>
          <NumberField label="Yaw" value={fallback.yaw ?? 0} min={-3.4e38} max={3.4e38} onCommit={(v) => update(["death-recovery", "default-respawn", "yaw"], v)}/>
          <NumberField label="Pitch" value={fallback.pitch ?? 0} min={-360000} max={360000} onCommit={(v) => update(["death-recovery", "default-respawn", "pitch"], v)}/>
        </div></article>}
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Persistent checkpoints</h3><p>{checkpoints.length} checkpoint(s). A checkpoint is saved when a player enters its spherical radius.</p></div></div>
        <div className="ecology-create-row"><input value={checkpointId} onChange={(event) => setCheckpointId(event.currentTarget.value)} placeholder="village-gate" aria-label="New checkpoint ID"/><button className="primary-button" onClick={addCheckpoint}><Plus size={15}/> Add checkpoint</button></div>
        {checkpoints.length === 0 && <p className="ecology-empty">No checkpoints configured.</p>}
        {checkpoints.map(([id, raw]) => { const cp = object(raw), base = ["death-recovery", "checkpoints", id] as Array<string | number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong><MapPin size={14}/> {id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <TextField label="World name" value={cp.world} onCommit={(v) => update([...base, "world"], v)}/>
            <NumberField label="X" value={cp.x} min={-30000000} max={30000000} onCommit={(v) => update([...base, "x"], v)}/>
            <NumberField label="Y" value={cp.y} min={-2048} max={2048} onCommit={(v) => update([...base, "y"], v)}/>
            <NumberField label="Z" value={cp.z} min={-30000000} max={30000000} onCommit={(v) => update([...base, "z"], v)}/>
            <NumberField label="Activation radius" hint="Greater than 0, at most 128 blocks" value={cp.radius} min={0.01} max={128} onCommit={(v) => update([...base, "radius"], v)}/>
          </div>
        </article>; })}
      </section>
    </>}
  </div>;
}
