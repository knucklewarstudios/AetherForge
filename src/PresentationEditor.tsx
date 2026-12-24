import { useMemo, useState } from "react";
import { Info, Music2, Plus, Trash2, Volume2, Sparkles } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validatePresentationConfiguration } from "./config/presentation-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
const entries = (content: string, path: Array<string | number>): Array<[string, unknown]> => { try { return readYamlMapEntries(content, path); } catch { return []; } };
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) {
  return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={event => onCommit(event.currentTarget.value)}/></Field>;
}
function NumberField({ label, value, onCommit, min, max, step = 1 }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number; step?: number }) {
  return <Field label={label}><input type="number" min={min} max={max} step={step} defaultValue={Number(value ?? min)} onBlur={event => {
    const next = event.currentTarget.valueAsNumber;
    if (Number.isFinite(next) && next >= min && next <= max && (step !== 1 || Number.isSafeInteger(next))) onCommit(next);
  }}/></Field>;
}
function AddRow({ value, onChange, onAdd, placeholder, label }: { value: string; onChange: (value: string) => void; onAdd: () => void; placeholder: string; label: string }) {
  return <div className="ecology-create-row"><input value={value} onChange={event => onChange(event.currentTarget.value)} placeholder={placeholder} aria-label={"New " + label + " ID"}/><button className="primary-button" onClick={onAdd}><Plus size={15}/> Add {label}</button></div>;
}
function PanelHeading({ title, description }: { title: string; description: string }) {
  return <div className="ecology-panel-heading"><div><h3>{title}</h3><p>{description}</p></div></div>;
}
const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
export default function PresentationEditor({ file, onContentChange }: Props) {
  const [ambientId, setAmbientId] = useState("");
  const [eventId, setEventId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [effectId, setEffectId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const roots = entries(content, []).filter(([key]) => key === "presentation");
  const root = object(roots[0]?.[1]);
  const music = object(root.music);
  const ambient = useMemo(() => entries(content, ["presentation", "music", "ambient"]), [content]);
  const events = useMemo(() => entries(content, ["presentation", "music", "events"]), [content]);
  const locations = useMemo(() => entries(content, ["presentation", "music", "locations"]), [content]);
  const effects = useMemo(() => entries(content, ["presentation", "effects"]), [content]);
  const validation = useMemo(() => validatePresentationConfiguration(content), [content]);
  const blocked = !file.parseable || roots.length > 1 || validation.some(issue => issue.code === "presentation-duplicate-root" || issue.code === "presentation-duplicate-nested");
  const hasSection = file.sections.some(section => section.key === "presentation");
  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Presentation setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Presentation setting could not be removed."); }
  }
  function addEntry(section: "ambient" | "events" | "locations" | "effects", rawId: string) {
    const id = rawId.trim();
    const current = section === "ambient" ? ambient : section === "events" ? events : section === "locations" ? locations : effects;
    if (!ID.test(id) || current.some(([key]) => key === id)) { setError("Use a unique ID containing 1–64 lowercase letters, numbers, dots, underscores, or hyphens."); return; }
    const value = section === "locations"
      ? { world: "world", "min-x": 0, "max-x": 100, "min-y": -64, "max-y": 320, "min-z": 0, "max-z": 100, sound: "minecraft:music.overworld", volume: 1, pitch: 1 }
      : section === "effects"
        ? { sound: "minecraft:entity.player.levelup", volume: 1, pitch: 1, particle: "HAPPY_VILLAGER", count: 8, "duration-ticks": 0, "interval-ticks": 1, "offset-x": 0.2, "offset-y": 0.4, "offset-z": 0.2, extra: 0 }
        : { sound: "minecraft:music.overworld", volume: 1, pitch: 1 };
    update(["presentation", section === "locations" || section === "ambient" || section === "events" ? "music" : "effects", section, id].filter((_, index) => !(section === "effects" && index === 2)), value);
    if (section === "ambient") setAmbientId("");
    if (section === "events") setEventId("");
    if (section === "locations") setLocationId("");
    if (section === "effects") setEffectId("");
  }
  function trackFields(section: "ambient" | "events" | "combat", id?: string, raw?: unknown) {
    const track = object(raw);
    const base: Array<string | number> = section === "combat" ? ["presentation", "music", "combat"] : ["presentation", "music", section, id ?? ""];
    return <div className="ecology-grid">
      <TextField label="Namespaced sound key" hint="Example: aetheriam:music.overworld" value={track.sound ?? ""} onCommit={value => update([...base, "sound"], value)}/>
      <NumberField label="Volume" min={0} max={16} step={0.1} value={track.volume ?? 1} onCommit={value => update([...base, "volume"], value)}/>
      <NumberField label="Pitch" min={0.5} max={2} step={0.05} value={track.pitch ?? 1} onCommit={value => update([...base, "pitch"], value)}/>
    </div>;
  }
  if (!hasSection) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Music2 size={22}/></div><div><div className="eyebrow">ENGINE SETTINGS STUDIO</div><h2>Presentation studio</h2><p>Configure ambient, combat, regional, and event music alongside player-facing sound and particle effects.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Verified against Aetheriam's PresentationService. Music priority is ambient → location → combat → event. Sound keys must be namespaced; volume is 0–16 and pitch is 0.5–2. Effects support optional sounds and particles. Bukkit validates particle names at server startup, and reduced-motion player preferences suppress particle animations.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Presentation editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate presentation roots or nested mappings and YAML syntax errors manually. AetherForge will not choose which value Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel"><PanelHeading title="Global presentation" description="Disable all presentation behavior or control how long combat music remains active after the last combat event."/>
        <div className="ecology-grid">
          <Field label="Presentation system"><select value={String(root.enabled ?? true)} onChange={event => update(["presentation","enabled"], event.currentTarget.value === "true")}><option value="true">Enabled</option><option value="false">Disabled</option></select></Field>
          <NumberField label="Combat music duration (seconds)" min={1} max={3600} value={root["combat-duration-seconds"] ?? 10} onCommit={value => update(["presentation","combat-duration-seconds"], value)}/>
        </div>
      </section>
      <section className="ecology-panel"><PanelHeading title="Combat music" description="This track takes priority over ambient and location music while the player is in combat."/>
        {music.combat ? <>{trackFields("combat", undefined, music.combat)}
          <div className="ecology-card-title"><span>Combat track is optional; remove it to disable combat music.</span><button className="ecology-remove" onClick={() => remove(["presentation","music","combat"])}><Trash2 size={14}/> Remove track</button></div>
        </> : <button className="primary-button" onClick={() => update(["presentation","music","combat"], { sound: "aetheriam:music.combat", volume: 1, pitch: 1 })}><Plus size={15}/> Add combat track</button>}
      </section>
      {(["ambient","events"] as const).map(section => {
        const rows = section === "ambient" ? ambient : events;
        const setter = section === "ambient" ? setAmbientId : setEventId;
        const value = section === "ambient" ? ambientId : eventId;
        return <section className="ecology-panel" key={section}><PanelHeading title={section === "ambient" ? "Ambient music by world" : "Event music tracks"} description={section === "ambient" ? "The map key is the world name. Ambient music is the lowest-priority track." : "Event tracks are selected by event ID and override every other music priority."}/>
          <AddRow value={value} onChange={setter} onAdd={() => addEntry(section, value)} placeholder={section === "ambient" ? "world" : "ancient-guardian"} label={section === "ambient" ? "world track" : "event track"}/>
          {rows.map(([id, raw]) => <article className="ecology-card" key={id}><div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(["presentation","music",section,id])}><Trash2 size={14}/> Remove</button></div>{trackFields(section,id,raw)}</article>)}
        </section>;
      })}
      <section className="ecology-panel"><PanelHeading title="Regional music" description="A matching world and inclusive block cuboid selects this location track. The first matching region in configuration order is used."/>
        <AddRow value={locationId} onChange={setLocationId} onAdd={() => addEntry("locations",locationId)} placeholder="emerald-forest" label="location track"/>
        {locations.map(([id,raw]) => { const region = object(raw), base: Array<string|number> = ["presentation","music","locations",id]; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid"><TextField label="World name" value={region.world ?? ""} onCommit={value => update([...base,"world"],value)}/>{(["min-x","max-x","min-y","max-y","min-z","max-z"] as const).map(key => <NumberField key={key} label={key} min={-2147483648} max={2147483647} value={region[key] ?? (key.startsWith("min") ? -2147483648 : 2147483647)} onCommit={value => update([...base,key],value)}/>)}</div>
          <div className="ecology-subheading"><Volume2 size={14}/> Music track</div><div className="ecology-grid"><TextField label="Namespaced sound key" value={region.sound ?? ""} onCommit={value => update([...base,"sound"],value)}/><NumberField label="Volume" min={0} max={16} step={0.1} value={region.volume ?? 1} onCommit={value => update([...base,"volume"],value)}/><NumberField label="Pitch" min={0.5} max={2} step={0.05} value={region.pitch ?? 1} onCommit={value => update([...base,"pitch"],value)}/></div>
        </article>; })}
      </section>
      <section className="ecology-panel"><PanelHeading title="Sound & particle effects" description="Named effects can be triggered by Aetheriam events. Particle identifiers are checked by Bukkit when the server starts."/>
        <AddRow value={effectId} onChange={setEffectId} onAdd={() => addEntry("effects",effectId)} placeholder="combat-enter" label="effect"/>
        {effects.map(([id,raw]) => { const effect = object(raw), base: Array<string|number> = ["presentation","effects",id]; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <TextField label="Sound key (optional)" value={effect.sound ?? ""} onCommit={value => value.trim() ? update([...base,"sound"],value) : remove([...base,"sound"])}/>
            <NumberField label="Sound volume" min={0} max={16} step={0.1} value={effect.volume ?? 1} onCommit={value => update([...base,"volume"],value)}/>
            <NumberField label="Sound pitch" min={0.5} max={2} step={0.05} value={effect.pitch ?? 1} onCommit={value => update([...base,"pitch"],value)}/>
            <TextField label="Bukkit particle name (optional)" hint="Validated by the server's Bukkit version." value={effect.particle ?? ""} onCommit={value => value.trim() ? update([...base,"particle"],value.toUpperCase()) : remove([...base,"particle"])}/>
            <NumberField label="Particle count" min={0} max={10000} value={effect.count ?? 1} onCommit={value => update([...base,"count"],value)}/>
            <NumberField label="Animation duration (ticks)" min={0} max={1200} value={effect["duration-ticks"] ?? 0} onCommit={value => update([...base,"duration-ticks"],value)}/>
            <NumberField label="Animation interval (ticks)" min={1} max={100} value={effect["interval-ticks"] ?? 1} onCommit={value => update([...base,"interval-ticks"],value)}/>
            {(["offset-x","offset-y","offset-z","extra"] as const).map(key => <NumberField key={key} label={key} min={-3.402823466e38} max={3.402823466e38} step={0.1} value={effect[key] ?? 0} onCommit={value => update([...base,key],value)}/>)}
          </div>
          <div className="ecology-source-note"><Sparkles size={14}/><span>Particle effects are suppressed for players with reduced-motion enabled. A duration of 0 plays a single particle burst; positive durations repeat at the configured interval.</span></div>
        </article>; })}
      </section>
    </>}
  </div>;
}
