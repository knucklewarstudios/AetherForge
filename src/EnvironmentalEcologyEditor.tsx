import { useMemo, useState } from "react";
import { Info, Leaf, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateEnvironmentalEcologyConfiguration } from "./config/environmental-ecology-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> { try { return readYamlMapEntries(content, path); } catch { return []; } }
function rootCount(content: string): number { return entries(content, []).filter(([key]) => key === "environmental-ecology").length; }
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) {
  return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={(event) => onCommit(event.currentTarget.value)}/></Field>;
}
function NumberField({ label, value, onCommit, min, max, step = 1 }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number; step?: number }) {
  return <Field label={label}><input type="number" min={min} max={max} step={step} defaultValue={Number(value)} onBlur={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= min && next <= max && (step !== 1 || Number.isSafeInteger(next))) onCommit(next); }}/></Field>;
}
function SectionHeading({ title, description }: { title: string; description: string }) {
  return <div className="ecology-panel-heading"><div><h3>{title}</h3><p>{description}</p></div></div>;
}

export default function EnvironmentalEcologyEditor({ file, onContentChange }: Props) {
  const [resourceId, setResourceId] = useState("");
  const [puzzleId, setPuzzleId] = useState("");
  const [wildlifeId, setWildlifeId] = useState("");
  const [populationId, setPopulationId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const resources = useMemo(() => entries(content, ["environmental-ecology","resources"]), [content]);
  const puzzles = useMemo(() => entries(content, ["environmental-ecology","puzzles"]), [content]);
  const wildlife = useMemo(() => entries(content, ["environmental-ecology","wildlife-reactions"]), [content]);
  const populations = useMemo(() => entries(content, ["environmental-ecology","populations"]), [content]);
  const regions = useMemo(() => entries(content, ["exploration","regions"]), [content]);
  const blocked = rootCount(content) > 1 || file.issues.some((issue) => issue.code === "yaml-parse") || validateEnvironmentalEcologyConfiguration(content).some((issue) => issue.code === "ecology-duplicate-root" || issue.code === "ecology-duplicate-nested");
  const hasSection = file.sections.some((section) => section.key === "environmental-ecology");

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The ecology setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The ecology definition could not be removed."); }
  }
  function addId(raw: string, existing: Array<[string,unknown]>, label: string): string | null {
    const id = raw.trim();
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id) || existing.some(([key]) => key === id)) {
      setError(label + " IDs must be unique, lowercase, and 1–64 characters (letters, numbers, dots, underscores, hyphens)."); return null;
    }
    return id;
  }
  function addResource() {
    const id = addId(resourceId, resources, "Resource"); if (!id) return;
    update(["environmental-ecology","resources",id], { world:"world",x:0,y:64,z:0,material:"OAK_LOG","depleted-material":"AIR","drop-material":"OAK_LOG","drop-amount":1,"recovery-seconds":3600 }); setResourceId("");
  }
  function addPuzzle() {
    const id = addId(puzzleId, puzzles, "Puzzle"); if (!id) return;
    update(["environmental-ecology","puzzles",id], { steps:["world,0,64,0","world,1,64,0"],"reward-material":"EMERALD","reward-amount":1 }); setPuzzleId("");
  }
  function addWildlife() {
    const id = addId(wildlifeId, wildlife, "Wildlife reaction"); if (!id) return;
    if (!regions.length) { setError("Create an exploration region before adding a wildlife reaction."); return; }
    update(["environmental-ecology","wildlife-reactions",id], { region:regions[0][0],"entity-types":["SHEEP"],radius:8,impulse:0.65,"cooldown-seconds":30 }); setWildlifeId("");
  }
  function addPopulation() {
    const id = addId(populationId, populations, "Population"); if (!id) return;
    if (!regions.length) { setError("Create an exploration region with bounds before adding a creature population."); return; }
    const region = object(regions[0][1]);
    if (!region.bounds || typeof region.bounds !== "object") { setError("The selected exploration region needs bounds before a creature population can use it."); return; }
    update(["environmental-ecology","populations",id], { region:regions[0][0],"entity-type":"SHEEP","spawn-medium":"LAND","maximum-population":12,"respawn-seconds":300,"minimum-group":1,"maximum-group":2,"activation-radius":64,"minimum-player-distance":20,biomes:[],"minimum-light":0,"maximum-light":15,"rare-spawn-chance":0.01,"rare-minimum-pressure":0.25,"rare-time-start":13000,"rare-time-end":23000,"rare-weather":"ANY","pressure-per-kill":0.05,"pressure-recovery-per-spawn":0.02,"maximum-respawn-delay-multiplier":4.0,"harvest-drop-amount":1,"rare-harvest-drop-amount":1 }); setPopulationId("");
  }
  function patch(path: Array<string|number>, _fields: Mapping, key: string, value: unknown) { update([...path,key], value); }
  function commitList(path: Array<string|number>, value: string) { update(path, value.split(",").map((part) => part.trim()).filter(Boolean)); }

  if (!file.parseable || !hasSection) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Leaf size={22}/></div><div><div className="eyebrow">WORLD SYSTEMS STUDIO</div><h2>Environmental ecology</h2><p>Design harvestable resource sites, persistent sequence puzzles, local wildlife reactions, and managed regional creature populations.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>These controls map to Aetheriam's implemented environmental-ecology loader and services. Resource nodes persist depletion and recover on a timer; puzzles persist per-player completion; wildlife reactions apply a short impulse; creature populations enforce regional caps and ecosystem pressure. No world generation is involved.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Ecology editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate environmental-ecology mappings or YAML syntax errors manually. AetherForge will preserve both entries and will not guess which one the server should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <SectionHeading title="Harvestable resource nodes" description={resources.length + " configured site(s). A site changes one fixed block, grants an item, and restores the source block after its cooldown."}/>
        <div className="ecology-create-row"><input value={resourceId} onChange={(event)=>setResourceId(event.currentTarget.value)} placeholder="elder-oak" aria-label="New resource node ID"/><button className="primary-button" onClick={addResource}><Plus size={15}/> Add resource</button></div>
        {resources.length===0 && <p className="ecology-empty">No resource nodes configured.</p>}
        {resources.map(([id,raw])=>{const f=object(raw),base=["environmental-ecology","resources",id] as Array<string|number>;return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <TextField label="World" value={f.world??"world"} onCommit={(v)=>patch(base,f,"world",v)}/>
            <TextField label="Source block material" value={f.material} onCommit={(v)=>patch(base,f,"material",v.toUpperCase())}/>
            <TextField label="Depleted block material" value={f["depleted-material"]??"AIR"} onCommit={(v)=>patch(base,f,"depleted-material",v.toUpperCase())}/>
            <TextField label="Harvest drop material" value={f["drop-material"]} onCommit={(v)=>patch(base,f,"drop-material",v.toUpperCase())}/>
            <NumberField label="Drop amount" value={f["drop-amount"]??1} min={1} max={64} onCommit={(v)=>patch(base,f,"drop-amount",v)}/>
            <NumberField label="Recovery (seconds)" value={f["recovery-seconds"]??3600} min={1} max={31536000} onCommit={(v)=>patch(base,f,"recovery-seconds",v)}/>
            <Field label="Linked region (optional)"><select value={String(f.region??"")} onChange={(e)=>{if(e.currentTarget.value) patch(base,f,"region",e.currentTarget.value); else remove([...base,"region"]);}}><option value="">None</option>{regions.map(([key,region])=><option key={key} value={key}>{String(object(region).name??key)}</option>)}</select></Field>
          </div>
          <div className="ecology-subheading">Fixed block coordinates</div><div className="ecology-grid ecology-coordinates">
            {(["x","y","z"] as const).map((key)=><NumberField key={key} label={key.toUpperCase()} value={f[key]??0} min={-30000000} max={30000000} onCommit={(v)=>patch(base,f,key,v)}/>)}
          </div>
        </article>;})}
      </section>
      <section className="ecology-panel">
        <SectionHeading title="Ordered environmental puzzles" description={puzzles.length+" puzzle(s). Players interact with configured block positions in order; completion is saved per player."}/>
        <div className="ecology-create-row"><input value={puzzleId} onChange={(event)=>setPuzzleId(event.currentTarget.value)} placeholder="forest-stones" aria-label="New puzzle ID"/><button className="primary-button" onClick={addPuzzle}><Plus size={15}/> Add puzzle</button></div>
        {puzzles.length===0 && <p className="ecology-empty">No environmental puzzles configured.</p>}
        {puzzles.map(([id,raw])=>{const f=object(raw),base=["environmental-ecology","puzzles",id] as Array<string|number>;return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove</button></div>
          <Field label="Ordered steps" hint="One step per line, formatted world,x,y,z (2–32 unique positions)."><textarea rows={4} defaultValue={Array.isArray(f.steps)?f.steps.join("\n"):""} onBlur={(e)=>update([...base,"steps"],e.currentTarget.value.split(/\r?\n/).map((x)=>x.trim()).filter(Boolean))}/></Field>
          <div className="ecology-grid"><TextField label="Reward item material" value={f["reward-material"]} onCommit={(v)=>patch(base,f,"reward-material",v.toUpperCase())}/><NumberField label="Reward amount" value={f["reward-amount"]??1} min={1} max={64} onCommit={(v)=>patch(base,f,"reward-amount",v)}/></div>
        </article>;})}
      </section>
      <section className="ecology-panel">
        <SectionHeading title="Wildlife reactions" description={wildlife.length+" reaction(s). Harvesting a linked resource site can push matching nearby entities away, subject to their cooldown."}/>
        <div className="ecology-create-row"><input value={wildlifeId} onChange={(event)=>setWildlifeId(event.currentTarget.value)} placeholder="forest-grazers" aria-label="New wildlife reaction ID"/><button className="primary-button" onClick={addWildlife}><Plus size={15}/> Add reaction</button></div>
        {wildlife.length===0 && <p className="ecology-empty">No wildlife reactions configured.</p>}
        {wildlife.map(([id,raw])=>{const f=object(raw),base=["environmental-ecology","wildlife-reactions",id] as Array<string|number>;return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <Field label="Linked exploration region"><select value={String(f.region??"")} onChange={(e)=>patch(base,f,"region",e.currentTarget.value)}>{regions.map(([key,region])=><option key={key} value={key}>{String(object(region).name??key)}</option>)}</select></Field>
            <TextField label="Entity types" hint="Comma-separated Bukkit entity types; PLAYER is not allowed." value={Array.isArray(f["entity-types"])?f["entity-types"].join(", "):"SHEEP"} onCommit={(v)=>commitList([...base,"entity-types"],v.toUpperCase())}/>
            <NumberField label="Reaction radius" value={f.radius??8} min={0.01} max={128} step={0.01} onCommit={(v)=>patch(base,f,"radius",v)}/>
            <NumberField label="Outward impulse" value={f.impulse??0.65} min={0.01} max={3} step={0.01} onCommit={(v)=>patch(base,f,"impulse",v)}/>
            <NumberField label="Cooldown (seconds)" value={f["cooldown-seconds"]??30} min={1} max={86400} onCommit={(v)=>patch(base,f,"cooldown-seconds",v)}/>
          </div>
        </article>;})}
      </section>
      <section className="ecology-panel">
        <SectionHeading title="Regional creature populations" description={populations.length+" managed population(s). Each definition requires an exploration region with cuboid bounds; only configured species and habitats are managed."}/>
        <div className="ecology-create-row"><input value={populationId} onChange={(event)=>setPopulationId(event.currentTarget.value)} placeholder="forest-sheep" aria-label="New creature population ID"/><button className="primary-button" onClick={addPopulation}><Plus size={15}/> Add population</button></div>
        {populations.length===0 && <p className="ecology-empty">No creature populations configured. Vanilla spawning remains unchanged outside explicitly configured habitats.</p>}
        {populations.map(([id,raw])=>{const f=object(raw),base=["environmental-ecology","populations",id] as Array<string|number>;return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid">
            <Field label="Exploration habitat"><select value={String(f.region??"")} onChange={(e)=>patch(base,f,"region",e.currentTarget.value)}>{regions.map(([key,region])=><option key={key} value={key}>{String(object(region).name??key)} ({key})</option>)}</select></Field>
            <TextField label="Entity type" hint="Must resolve to a spawnable Bukkit Mob." value={f["entity-type"]??"SHEEP"} onCommit={(v)=>patch(base,f,"entity-type",v.toUpperCase())}/>
            <Field label="Spawn medium"><select value={String(f["spawn-medium"]??"LAND")} onChange={(e)=>patch(base,f,"spawn-medium",e.currentTarget.value)}><option>LAND</option><option>WATER</option></select></Field>
            <NumberField label="Maximum population" value={f["maximum-population"]??12} min={1} max={500} onCommit={(v)=>patch(base,f,"maximum-population",v)}/>
            <NumberField label="Respawn interval (seconds)" value={f["respawn-seconds"]??300} min={10} max={31536000} onCommit={(v)=>patch(base,f,"respawn-seconds",v)}/>
            <NumberField label="Minimum group size" value={f["minimum-group"]??1} min={1} max={16} onCommit={(v)=>patch(base,f,"minimum-group",v)}/>
            <NumberField label="Maximum group size" value={f["maximum-group"]??2} min={1} max={16} onCommit={(v)=>patch(base,f,"maximum-group",v)}/>
            <NumberField label="Activation radius" value={f["activation-radius"]??64} min={24} max={128} step={0.5} onCommit={(v)=>patch(base,f,"activation-radius",v)}/>
            <NumberField label="Minimum player distance" value={f["minimum-player-distance"]??20} min={8} max={127.5} step={0.5} onCommit={(v)=>patch(base,f,"minimum-player-distance",v)}/>
            <TextField label="Allowed biomes" hint="Comma-separated Bukkit biome names; blank allows any biome." value={Array.isArray(f.biomes)?f.biomes.join(", "):""} onCommit={(v)=>commitList([...base,"biomes"],v.toUpperCase())}/>
            <NumberField label="Minimum block light" value={f["minimum-light"]??0} min={0} max={15} onCommit={(v)=>patch(base,f,"minimum-light",v)}/>
            <NumberField label="Maximum block light" value={f["maximum-light"]??15} min={0} max={15} onCommit={(v)=>patch(base,f,"maximum-light",v)}/>
          </div>
          <div className="ecology-subheading">Rare creature conditions</div><div className="ecology-grid">
            <NumberField label="Rare spawn chance" value={f["rare-spawn-chance"]??0.01} min={0} max={1} step={0.01} onCommit={(v)=>patch(base,f,"rare-spawn-chance",v)}/>
            <NumberField label="Minimum ecosystem pressure" value={f["rare-minimum-pressure"]??0.25} min={0} max={1} step={0.01} onCommit={(v)=>patch(base,f,"rare-minimum-pressure",v)}/>
            <NumberField label="World time start (0–23999)" value={f["rare-time-start"]??13000} min={0} max={23999} onCommit={(v)=>patch(base,f,"rare-time-start",v)}/>
            <NumberField label="World time end (0–23999)" value={f["rare-time-end"]??23000} min={0} max={23999} onCommit={(v)=>patch(base,f,"rare-time-end",v)}/>
            <Field label="Required weather"><select value={String(f["rare-weather"]??"ANY")} onChange={(e)=>patch(base,f,"rare-weather",e.currentTarget.value)}>{["ANY","CLEAR","RAIN","THUNDER"].map((x)=><option key={x}>{x}</option>)}</select></Field>
          </div>
          <div className="ecology-subheading">Ecosystem pressure and harvest rewards</div><div className="ecology-grid">
            <NumberField label="Pressure increase per kill" value={f["pressure-per-kill"]??0.05} min={0} max={1} step={0.01} onCommit={(v)=>patch(base,f,"pressure-per-kill",v)}/>
            <NumberField label="Pressure recovery per spawn" value={f["pressure-recovery-per-spawn"]??0.02} min={0} max={1} step={0.01} onCommit={(v)=>patch(base,f,"pressure-recovery-per-spawn",v)}/>
            <NumberField label="Maximum respawn delay multiplier" value={f["maximum-respawn-delay-multiplier"]??4} min={1} max={20} step={0.1} onCommit={(v)=>patch(base,f,"maximum-respawn-delay-multiplier",v)}/>
            <TextField label="Normal harvest drop (optional)" value={f["harvest-drop"]??""} onCommit={(v)=>{if(v.trim()) patch(base,f,"harvest-drop",v.toUpperCase()); else remove([...base,"harvest-drop"]);}}/>
            <NumberField label="Normal drop amount" value={f["harvest-drop-amount"]??1} min={1} max={64} onCommit={(v)=>patch(base,f,"harvest-drop-amount",v)}/>
            <TextField label="Rare harvest drop (optional)" value={f["rare-harvest-drop"]??""} onCommit={(v)=>{if(v.trim()) patch(base,f,"rare-harvest-drop",v.toUpperCase()); else remove([...base,"rare-harvest-drop"]);}}/>
            <NumberField label="Rare drop amount" value={f["rare-harvest-drop-amount"]??1} min={1} max={64} onCommit={(v)=>patch(base,f,"rare-harvest-drop-amount",v)}/>
          </div>
          <div className="ecology-runtime-note">Rare spawns require all configured conditions (chance, minimum pressure, world-time window, weather). Harvest pressure increases on creature death and slows respawn up to the configured multiplier. Spawn attempts use loaded chunks and require a player inside the habitat.</div>
        </article>;})}
      </section>
    </>}
    <div className="ecology-footer"><Info size={14}/> Material, biome, and entity enum names are checked by Aetheriam at load time. This editor validates structure, references, and numeric constraints without inventing enum values.</div>
  </div>;
}
