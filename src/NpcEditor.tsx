import { useMemo, useState } from "react";
import { Info, MessageSquare, Plus, Trash2, Users } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateNpcConfiguration } from "./config/npc-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Obj = Record<string, unknown>;
const object = (value: unknown): Obj => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Obj : {};
const entries = (content: string, path: Array<string | number>): Array<[string, unknown]> => { try { return readYamlMapEntries(content, path); } catch { return []; } };
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) { return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>; }
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) { return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={event => onCommit(event.currentTarget.value)} /></Field>; }
function NumberField({ label, value, onCommit, min, max, step = 1 }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number; step?: number }) { return <Field label={label}><input type="number" min={min} max={max} step={step} defaultValue={Number(value ?? 0)} onBlur={event => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next) && next >= min && next <= max) onCommit(next); }} /></Field>; }
function AddRow({ value, onChange, onAdd, placeholder, label }: { value: string; onChange: (value: string) => void; onAdd: () => void; placeholder: string; label: string }) { return <div className="ecology-create-row"><input value={value} onChange={event => onChange(event.currentTarget.value)} placeholder={placeholder} aria-label={"New " + label + " ID"} /><button className="primary-button" onClick={onAdd}><Plus size={15} /> Add {label}</button></div>; }
const idValid = (id: string) => /^[a-z0-9][a-z0-9_-]{1,63}$/.test(id);

export default function NpcEditor({ file, onContentChange }: Props) {
  const [npcId, setNpcId] = useState("");
  const [trackId, setTrackId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const npcs = useMemo(() => entries(content, ["npcs", "definitions"]), [content]);
  const tracks = useMemo(() => entries(content, ["npcs", "reputation-tracks"]), [content]);
  const rootCount = entries(content, []).filter(([key]) => key === "npcs").length;
  const duplicate = validateNpcConfiguration(content).some(item => item.code === "npcs-duplicate-root" || item.code === "npcs-duplicate-nested");
  const blocked = !file.parseable || rootCount > 1 || duplicate;
  const hasSection = file.sections.some(section => section.key === "npcs");
  function update(path: Array<string | number>, value: unknown) { try { onContentChange(updateYamlValue(content, path, value)); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "The NPC setting could not be updated."); } }
  function remove(path: Array<string | number>) { try { onContentChange(deleteYamlValue(content, path)); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "The NPC setting could not be removed."); } }
  function addNpc() {
    const id = npcId.trim();
    if (!idValid(id) || npcs.some(([key]) => key === id)) { setError("NPC IDs must be unique lowercase IDs of 2–64 characters."); return; }
    update(["npcs", "definitions", id], { name: id.replace(/[-_]/g, " "), "entity-type": "VILLAGER", spawn: { world: "world", x: 0.5, y: 64, z: 0.5, yaw: 0, pitch: 0 }, dialogue: { start: "greeting", nodes: { greeting: { text: "Hello, traveler.", choices: {} } } } });
    setNpcId("");
  }
  function addTrack() {
    const id = trackId.trim();
    if (!idValid(id) || tracks.some(([key]) => key === id)) { setError("Reputation track IDs must be unique lowercase IDs of 2–64 characters."); return; }
    update(["npcs", "reputation-tracks", id], { minimum: -100, maximum: 100 });
    setTrackId("");
  }
  if (!hasSection) return null;
  const services = ["SHOP", "CRAFTING", "TRAINING", "QUEST", "CUSTOM"];
  const entityTypes = ["VILLAGER","WANDERING_TRADER","IRON_GOLEM","PLAYER","ZOMBIE","SKELETON","PIGLIN","ALLAY","CAT","WOLF","HORSE","ARMOR_STAND"];
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Users size={22}/></div><div><div className="eyebrow">QUESTS & STORY STUDIO</div><h2>NPCs & Dialogue studio</h2><p>Configure persistent characters, daily movement schedules, branching dialogue, reputation gates, remembered facts, and service links.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Verified against Aetheriam's NpcConfiguration, NpcDefinition, NpcRules, and NpcService. Schedules use Minecraft world time (0–23,999). Bukkit validates entity types at server startup; the editor does not assume every Bukkit version supports every entity.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>NPC Studio locked: duplicate or invalid YAML</strong><p>Resolve YAML syntax errors or duplicate npcs mappings manually. Original mappings remain preserved; the editor will not choose which mapping Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Reputation tracks</h3><p>{tracks.length} independent tracks. Each NPC choice can require or modify a track.</p></div></div>
        <AddRow value={trackId} onChange={setTrackId} onAdd={addTrack} placeholder="harbor-watch" label="track"/>
        {tracks.map(([id, raw]) => { const value = object(raw), base = ["npcs","reputation-tracks",id] as Array<string | number>; return <article className="ecology-card" key={id}><div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove track</button></div><div className="ecology-grid"><NumberField label="Minimum reputation" value={value.minimum ?? -100} min={-10000} max={9999} onCommit={next => update([...base,"minimum"],next)}/><NumberField label="Maximum reputation" value={value.maximum ?? 100} min={-9999} max={10000} onCommit={next => update([...base,"maximum"],next)}/></div></article>; })}
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>NPC definitions</h3><p>{npcs.length} configured character(s). Each NPC requires a spawn location and a valid starting dialogue node.</p></div></div>
        <AddRow value={npcId} onChange={setNpcId} onAdd={addNpc} placeholder="harbor-warden" label="NPC"/>
        {npcs.map(([id, raw]) => {
          const value = object(raw), base = ["npcs","definitions",id] as Array<string | number>, spawn = object(value.spawn), dialogue = object(value.dialogue), nodes = entries(content,[...base,"dialogue","nodes"]), schedule = Array.isArray(value.schedule) ? value.schedule as Obj[] : [];
          const start = String(dialogue.start ?? "");
          return <article className="ecology-card" key={id}>
            <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove NPC</button></div>
            <div className="ecology-grid">
              <TextField label="Display name" value={value.name ?? id} onCommit={next => update([...base,"name"],next)}/>
              <Field label="Entity type" hint="Bukkit entity identifier; runtime checks actual availability"><input defaultValue={String(value["entity-type"] ?? "VILLAGER")} onBlur={event => update([...base,"entity-type"],event.currentTarget.value.trim().toUpperCase())}/></Field>
            </div>
            <div className="ecology-subsection"><h4>Spawn location</h4><div className="ecology-grid">
              <TextField label="World" value={spawn.world ?? "world"} onCommit={next => update([...base,"spawn","world"],next)}/>
              {(["x","y","z","yaw","pitch"] as const).map(key => <NumberField key={key} label={key.toUpperCase()} value={spawn[key] ?? (key === "y" ? 64 : 0)} min={-30000000} max={30000000} step={0.1} onCommit={next => update([...base,"spawn",key],next)}/>)}
            </div></div>
            <div className="ecology-subsection"><h4>Daily movement schedule</h4><p>Each entry moves this NPC at the configured Minecraft world-time tick.</p>
              {schedule.map((entry,index) => <div className="ecology-card" key={index}><div className="ecology-grid">
                <NumberField label="Start tick" value={entry["start-tick"] ?? 0} min={0} max={23999} onCommit={next => { const nextSchedule=[...schedule]; nextSchedule[index]={...entry,"start-tick":next}; update([...base,"schedule"],nextSchedule); }}/>
                <TextField label="World" value={entry.world ?? "world"} onCommit={next => { const nextSchedule=[...schedule]; nextSchedule[index]={...entry,world:next}; update([...base,"schedule"],nextSchedule); }}/>
                {(["x","y","z"] as const).map(key => <NumberField key={key} label={key.toUpperCase()} value={entry[key] ?? 0} min={-30000000} max={30000000} step={0.1} onCommit={next => { const nextSchedule=[...schedule]; nextSchedule[index]={...entry,[key]:next}; update([...base,"schedule"],nextSchedule); }}/>)}
              </div><button className="ecology-remove" onClick={() => update([...base,"schedule"],schedule.filter((_,i)=>i!==index))}><Trash2 size={14}/> Remove schedule entry</button></div>)}
              <button className="secondary-button" onClick={() => update([...base,"schedule"],[...schedule,{ "start-tick": 6000, world: String(spawn.world ?? "world"), x: Number(spawn.x ?? 0.5), y: Number(spawn.y ?? 64), z: Number(spawn.z ?? 0.5) }])}><Plus size={14}/> Add schedule entry</button>
            </div>
            <div className="ecology-subsection"><h4>Dialogue graph</h4><p>Start node: <strong>{start || "not set"}</strong>. Choices can link to other nodes, remember facts, modify reputation, and launch services.</p>
              <Field label="Starting node"><select value={start} onChange={event => update([...base,"dialogue","start"],event.currentTarget.value)}>{nodes.map(([nodeId])=><option key={nodeId} value={nodeId}>{nodeId}</option>)}</select></Field>
              {nodes.map(([nodeId,nodeRaw]) => {
                const node=object(nodeRaw), nodeBase=[...base,"dialogue","nodes",nodeId] as Array<string|number>, choices=entries(content,[...nodeBase,"choices"]);
                return <div className="ecology-card" key={nodeId}><div className="ecology-card-title"><strong><MessageSquare size={14}/> {nodeId}</strong><button className="ecology-remove" onClick={()=>remove(nodeBase)} disabled={nodes.length<=1}><Trash2 size={14}/> Remove node</button></div>
                  <TextField label="NPC dialogue" value={node.text ?? ""} onCommit={next=>update([...nodeBase,"text"],next)}/>
                  {choices.map(([choiceId,choiceRaw])=>{
                    const choice=object(choiceRaw), choiceBase=[...nodeBase,"choices",choiceId] as Array<string|number>, requires=object(choice.requires), reputation=object(choice.reputation), remember=object(choice.remember), service=object(choice.service);
                    return <div className="ecology-subsection" key={choiceId}><div className="ecology-card-title"><strong>Choice: {choiceId}</strong><button className="ecology-remove" onClick={()=>remove(choiceBase)}><Trash2 size={14}/> Remove choice</button></div>
                      <div className="ecology-grid">
                        <TextField label="Player response" value={choice.text ?? choiceId} onCommit={next=>update([...choiceBase,"text"],next)}/>
                        <Field label="Next node"><select value={String(choice.next ?? "")} onChange={event=>update([...choiceBase,"next"],event.currentTarget.value || null)}><option value="">End conversation</option>{nodes.map(([nextId])=><option key={nextId} value={nextId}>{nextId}</option>)}</select></Field>
                        <Field label="Required reputation track"><select value={String(requires["reputation-track"] ?? "")} onChange={event=>update([...choiceBase,"requires"],event.currentTarget.value ? {...requires,"reputation-track":event.currentTarget.value,"minimum-reputation":Number(requires["minimum-reputation"] ?? 0)} : Object.fromEntries(Object.entries(requires).filter(([key])=>key!=="reputation-track"&&key!=="minimum-reputation")))}><option value="">No reputation gate</option>{tracks.map(([trackId])=><option key={trackId} value={trackId}>{trackId}</option>)}</select></Field>
                        <NumberField label="Minimum reputation" value={requires["minimum-reputation"] ?? 0} min={-10000} max={10000} onCommit={next=>update([...choiceBase,"requires"],{...requires,"minimum-reputation":next})}/>
                        <Field label="Reputation change track"><select value={String(reputation.track ?? "")} onChange={event=>update([...choiceBase,"reputation"],event.currentTarget.value ? {...reputation,track:event.currentTarget.value,change:Number(reputation.change ?? 0)} : {})}><option value="">No reputation change</option>{tracks.map(([trackId])=><option key={trackId} value={trackId}>{trackId}</option>)}</select></Field>
                        <NumberField label="Reputation change" value={reputation.change ?? 0} min={-20000} max={20000} onCommit={next=>update([...choiceBase,"reputation"],{...reputation,change:next})}/>
                        <TextField label="Remember key" value={remember.key ?? ""} onCommit={next=>update([...choiceBase,"remember"],{...remember,key:next,value:String(remember.value ?? "true")})}/>
                        <TextField label="Remember value" value={remember.value ?? ""} onCommit={next=>update([...choiceBase,"remember"],{...remember,value:next,key:String(remember.key ?? "met-npc")})}/>
                        <Field label="Service type"><select value={String(service.type ?? "")} onChange={event=>update([...choiceBase,"service"],event.currentTarget.value ? {...service,type:event.currentTarget.value,id:String(service.id ?? "service-id")} : {})}><option value="">No service</option>{services.map(type=><option key={type}>{type}</option>)}</select></Field>
                        <TextField label="Service ID" value={service.id ?? ""} onCommit={next=>update([...choiceBase,"service"],{...service,id:next,type:String(service.type ?? "CUSTOM")})}/>
                      </div>
                    </div>;
                  })}
                  <button className="secondary-button" onClick={()=>{const choiceId="new-choice";if(choices.some(([key])=>key===choiceId)){setError("Rename the existing new-choice first.");return;}update([...nodeBase,"choices",choiceId],{text:"Continue",next:null});}}><Plus size={14}/> Add player choice</button>
                </div>;
              })}
              <button className="secondary-button" onClick={()=>{const nodeId="new-node";if(nodes.some(([key])=>key===nodeId)){setError("Rename the existing new-node first.");return;}update([...base,"dialogue","nodes",nodeId],{text:"What would you like to know?",choices:{}});}}><Plus size={14}/> Add dialogue node</button>
            </div>
          </article>;
        })}
      </section>
    </>}
    <div className="ecology-editor-footer"><Info size={15}/> Changes update the imported YAML draft only. NPC dialogue, schedules, reputation, and service references are configured here; AetherForge does not spawn NPCs or change player reputation records on a running server.</div>
  </div>;
}
