import { useMemo, useState } from "react";
import { Info, Mountain, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateMountConfiguration } from "./config/mount-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Obj = Record<string, unknown>;
const object = (value: unknown): Obj => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Obj : {};
const entries = (content: string, path: Array<string | number>): Array<[string, unknown]> => { try { return readYamlMapEntries(content, path); } catch { return []; } };
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) { return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>; }
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) { return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={event => onCommit(event.currentTarget.value)} /></Field>; }
function NumberField({ label, value, onCommit, min, max, step = 1 }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number; step?: number }) { return <Field label={label}><input type="number" min={min} max={max} step={step} defaultValue={Number(value ?? 0)} onBlur={event => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= min && next <= max && (step !== 1 || Number.isSafeInteger(next))) onCommit(next); }} /></Field>; }
function AddRow({ value, onChange, onAdd, placeholder, label }: { value: string; onChange: (value: string) => void; onAdd: () => void; placeholder: string; label: string }) { return <div className="ecology-create-row"><input value={value} onChange={event => onChange(event.currentTarget.value)} placeholder={placeholder} aria-label={"New " + label + " ID"} /><button className="primary-button" onClick={onAdd}><Plus size={15} /> Add {label}</button></div>; }

export default function MountEditor({ file, onContentChange }: Props) {
  const [mountId, setMountId] = useState("");
  const [cosmeticId, setCosmeticId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const mounts = useMemo(() => entries(content, ["mounts", "definitions"]), [content]);
  const cosmetics = useMemo(() => entries(content, ["mounts", "cosmetics"]), [content]);
  const acquisition = useMemo(() => entries(content, ["mounts", "acquisition"]), [content]);
  const rootCount = entries(content, []).filter(([key]) => key === "mounts").length;
  const duplicate = validateMountConfiguration(content).some(item => item.code === "mounts-duplicate-root" || item.code === "mounts-duplicate-nested");
  const blocked = !file.parseable || rootCount > 1 || duplicate;
  const hasSection = file.sections.some(section => section.key === "mounts");

  function update(path: Array<string | number>, value: unknown) { try { onContentChange(updateYamlValue(content, path, value)); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "The mount setting could not be updated."); } }
  function remove(path: Array<string | number>) { try { onContentChange(deleteYamlValue(content, path)); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "The mount setting could not be removed."); } }
  function addMount() {
    const id = mountId.trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || mounts.some(([key]) => key === id)) { setError("Mount IDs must be unique lowercase IDs of 2–64 characters."); return; }
    update(["mounts", "definitions", id], { name: id.replace(/[-_]/g, " "), type: "GROUND", "entity-type": "HORSE", speed: 0.35, "storage-slots": 9 });
    setMountId("");
  }
  function addCosmetic() {
    const id = cosmeticId.trim();
    if (id === "standard" || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || cosmetics.some(([key]) => key === id)) { setError("Cosmetic IDs must be unique lowercase IDs; standard is reserved by Aetheriam."); return; }
    if (!mounts.length) { setError("Add at least one mount before creating a cosmetic."); return; }
    update(["mounts", "cosmetics", id], { name: id.replace(/[-_]/g, " "), particle: "", "required-ride-ticks": 0, mounts: [mounts[0]![0]] });
    setCosmeticId("");
  }
  function addVendor() {
    const id = vendorId.trim();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || entries(content, ["mounts", "acquisition", "vendor-offers"]).some(([key]) => key === id)) { setError("Vendor IDs must be unique lowercase IDs of 2–64 characters."); return; }
    update(["mounts", "acquisition", "vendor-offers", id], {});
    setVendorId("");
  }
  if (!hasSection) return null;
  const restrictions = object(entries(content, ["mounts", "restrictions"])[0]?.[1]);
  const rewardSections = ["quest-rewards", "region-rewards", "recipe-rewards"] as const;

  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Mountain size={22} /></div><div><div className="eyebrow">PLAYER SYSTEMS STUDIO</div><h2>Mounts studio</h2><p>Design rideable mounts, progression cosmetics, acquisition rewards, vendor offers, and travel restrictions.</p></div></div>
    <div className="ecology-source-note"><Info size={15} /><span>Verified against Aetheriam's MountConfiguration, MountDefinition, MountCosmeticDefinition, and MountType. Ground mounts currently require HORSE; flying mounts require PHANTOM. Mount speed is greater than 0 and at most 1.25; storage is 9–54 slots in multiples of 9. Bukkit validates particle enum values and whether particles require data at startup.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19} /><div><strong>Mounts Studio locked: duplicate or invalid YAML</strong><p>Resolve YAML syntax errors or duplicate mounts mappings manually. Original mappings remain preserved; the editor will not choose which mapping Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Mount definitions</h3><p>{mounts.length} mount(s). GROUND mounts use horses; FLYING mounts use phantoms.</p></div></div>
        <AddRow value={mountId} onChange={setMountId} onAdd={addMount} placeholder="trail-horse" label="mount" />
        {mounts.map(([id, raw]) => { const value = object(raw), base = ["mounts", "definitions", id] as Array<string | number>, type = String(value.type ?? "GROUND").toUpperCase(); return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14} /> Remove mount</button></div>
          <div className="ecology-grid">
            <TextField label="Display name" value={value.name ?? id} onCommit={next => update([...base, "name"], next)} />
            <Field label="Mount type"><select value={type} onChange={event => { const nextType = event.currentTarget.value; update(base, { ...value, type: nextType, "entity-type": nextType === "FLYING" ? "PHANTOM" : "HORSE" }); }}><option value="GROUND">Ground</option><option value="FLYING">Flying</option></select></Field>
            <Field label="Entity type"><select value={String(value["entity-type"] ?? (type === "FLYING" ? "PHANTOM" : "HORSE"))} onChange={event => update([...base, "entity-type"], event.currentTarget.value)}><option value="HORSE">HORSE</option><option value="PHANTOM">PHANTOM</option></select></Field>
            <NumberField label="Movement speed" value={value.speed ?? 0.35} min={0.000001} max={1.25} step={0.01} onCommit={next => update([...base, "speed"], next)} />
            <Field label="Storage slots"><select value={String(value["storage-slots"] ?? 9)} onChange={event => update([...base, "storage-slots"], Number(event.currentTarget.value))}>{[9, 18, 27, 36, 45, 54].map(slots => <option key={slots} value={slots}>{slots}</option>)}</select></Field>
          </div>
        </article>; })}
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Mount cosmetics</h3><p>{cosmetics.length} custom cosmetic(s). Aetheriam supplies a built-in standard cosmetic whenever mounts exist; its ID is reserved.</p></div></div>
        <AddRow value={cosmeticId} onChange={setCosmeticId} onAdd={addCosmetic} placeholder="ember-trail" label="cosmetic" />
        {cosmetics.map(([id, raw]) => { const value = object(raw), base = ["mounts", "cosmetics", id] as Array<string | number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14} /> Remove cosmetic</button></div>
          <div className="ecology-grid">
            <TextField label="Display name" value={value.name ?? id} onCommit={next => update([...base, "name"], next)} />
            <TextField label="Particle" value={value.particle ?? ""} hint="Optional Bukkit particle; blank disables the effect" onCommit={next => update([...base, "particle"], next.trim().toUpperCase())} />
            <NumberField label="Required ride ticks" value={value["required-ride-ticks"] ?? 0} min={0} max={100000000} onCommit={next => update([...base, "required-ride-ticks"], next)} />
          </div>
          <Field label="Compatible mounts" hint="Select one or more configured mount IDs"><select multiple value={Array.isArray(value.mounts) ? value.mounts as string[] : []} onChange={event => update([...base, "mounts"], Array.from(event.currentTarget.selectedOptions, option => option.value))}>{mounts.map(([mountId]) => <option key={mountId} value={mountId}>{mountId}</option>)}</select></Field>
        </article>; })}
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Acquisition sources</h3><p>Quest, region, and recipe IDs map directly to configured mount IDs. Source IDs are not validated against other imported files.</p></div></div>
        {rewardSections.map(key => { const path = ["mounts", "acquisition", key] as Array<string | number>, values = entries(content, path); return <div className="ecology-subsection" key={key}><h4>{key.replace(/-/g, " ")}</h4>
          {values.map(([source, mount]) => <div className="ecology-inline-row" key={source}><TextField label="Source ID" value={source} onCommit={next => { if (/^[a-z0-9][a-z0-9_-]{1,63}$/.test(next) && !values.some(([existing]) => existing === next)) try { const without = deleteYamlValue(content, [...path, source]); onContentChange(updateYamlValue(without, [...path, next], mount)); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "Source ID could not be renamed."); } else setError("Enter a unique lowercase source ID."); }} /><Field label="Mount reward"><select value={String(mount ?? "")} onChange={event => update([...path, source], event.currentTarget.value)}><option value="">Select mount</option>{mounts.map(([mountId]) => <option key={mountId} value={mountId}>{mountId}</option>)}</select></Field><button className="ecology-remove" onClick={() => remove([...path, source])}><Trash2 size={14} /></button></div>)}
          <button className="secondary-button" onClick={() => { const id = "new-source"; if (values.some(([existing]) => existing === id)) { setError("Rename the existing new-source entry first."); return; } update([...path, id], mounts[0]?.[0] ?? ""); }}><Plus size={14} /> Add mapping</button>
        </div>; })}
        <div className="ecology-subsection"><h4>Vendor offers</h4><AddRow value={vendorId} onChange={setVendorId} onAdd={addVendor} placeholder="stable-master" label="vendor" />
          {entries(content, ["mounts", "acquisition", "vendor-offers"]).map(([vendor, offers]) => <article className="ecology-card" key={vendor}><div className="ecology-card-title"><strong>{vendor}</strong><button className="ecology-remove" onClick={() => remove(["mounts", "acquisition", "vendor-offers", vendor])}><Trash2 size={14} /> Remove vendor</button></div>
            {Object.entries(object(offers)).map(([mount, price]) => <div className="ecology-inline-row" key={mount}><Field label="Mount"><select value={mount} onChange={event => { const next = { ...object(offers) }; delete next[mount]; next[event.currentTarget.value] = price; update(["mounts", "acquisition", "vendor-offers", vendor], next); }}>{mounts.map(([mountId]) => <option key={mountId} value={mountId}>{mountId}</option>)}</select></Field><NumberField label="Price" value={price} min={1} max={1000000000} onCommit={next => update(["mounts", "acquisition", "vendor-offers", vendor, mount], next)} /><button className="ecology-remove" onClick={() => remove(["mounts", "acquisition", "vendor-offers", vendor, mount])}><Trash2 size={14} /></button></div>)}
            <button className="secondary-button" onClick={() => { const available = mounts.find(([id]) => !Object.prototype.hasOwnProperty.call(object(offers), id))?.[0]; if (!available) { setError("Add another mount or remove an existing offer before adding an offer."); return; } update(["mounts", "acquisition", "vendor-offers", vendor, available], 100); }}><Plus size={14} /> Add mount offer</button>
          </article>)}
        </div>
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Mount restrictions</h3><p>Control combat dismount lockout and where mounts can be used.</p></div></div>
        <div className="ecology-grid">
          <NumberField label="Combat lockout (seconds)" value={restrictions["combat-lockout-seconds"] ?? 10} min={0} max={3600} onCommit={next => update(["mounts", "restrictions", "combat-lockout-seconds"], next)} />
          <Field label="Block mounts in dungeons"><select value={String(restrictions["block-in-dungeons"] ?? true)} onChange={event => update(["mounts", "restrictions", "block-in-dungeons"], event.currentTarget.value === "true")}><option value="true">Yes</option><option value="false">No</option></select></Field>
          <TextField label="Blocked worlds" value={Array.isArray(restrictions["blocked-worlds"]) ? restrictions["blocked-worlds"].join(", ") : ""} hint="Comma-separated world names" onCommit={next => update(["mounts", "restrictions", "blocked-worlds"], next.split(",").map(item => item.trim()).filter(Boolean))} />
          <TextField label="Blocked regions" value={Array.isArray(restrictions["blocked-regions"]) ? restrictions["blocked-regions"].join(", ") : ""} hint="Comma-separated exploration region IDs" onCommit={next => update(["mounts", "restrictions", "blocked-regions"], next.split(",").map(item => item.trim()).filter(Boolean))} />
        </div>
      </section>
    </>}
    <div className="ecology-editor-footer"><Info size={15} /> Changes update the imported YAML draft only. Unknown sections and unrelated YAML are retained. AetherForge does not spawn mounts, award unlocks, or apply restrictions to a running server.</div>
  </div>;
}
