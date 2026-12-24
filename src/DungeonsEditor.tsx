import { useMemo, useState } from "react";
import { Info, Layers3, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateDungeonConfiguration } from "./config/dungeon-validation";
type Props={file:ImportedConfigFile;onContentChange:(content:string)=>void};
type Obj=Record<string,unknown>;
const object=(v:unknown):Obj=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Obj:{};
const entries=(content:string,path:Array<string|number>):Array<[string,unknown]>=>{try{return readYamlMapEntries(content,path);}catch{return[];}};
function Field({label,hint,children}:{label:string;hint?:string;children:React.ReactNode}){return <label className="ecology-field"><span>{label}{hint&&<small>{hint}</small>}</span>{children}</label>;}
function TextField({label,value,onCommit,hint}:{label:string;value:unknown;onCommit:(v:string)=>void;hint?:string}){return <Field label={label} hint={hint}><input defaultValue={String(value??"")} onBlur={e=>onCommit(e.currentTarget.value)}/></Field>;}
function NumberField({label,value,onCommit,min,max,step=1}:{label:string;value:unknown;onCommit:(v:number)=>void;min:number;max:number;step?:number}){return <Field label={label}><input type="number" min={min} max={max} step={step} defaultValue={Number(value??0)} onBlur={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isFinite(v)&&v>=min&&v<=max&&(step!==1||Number.isSafeInteger(v)))onCommit(v);}}/></Field>;}
function AddRow({value,onChange,onAdd,placeholder,label}:{value:string;onChange:(v:string)=>void;onAdd:()=>void;placeholder:string;label:string}){return <div className="ecology-create-row"><input value={value} onChange={e=>onChange(e.currentTarget.value)} placeholder={placeholder} aria-label={"New "+label+" ID"}/><button className="primary-button" onClick={onAdd}><Plus size={15}/> Add {label}</button></div>;}
const validId=(id:string)=>/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id);
export default function DungeonsEditor({file,onContentChange}:Props){
 const [id,setId]=useState(""),[error,setError]=useState("");
 const content=file.content, dungeons=useMemo(()=>entries(content,["dungeons","definitions"]),[content]);
 const roots=entries(content,[]).filter(([key])=>key==="dungeons").length;
 const duplicate=validateDungeonConfiguration(content).some(x=>x.code==="dungeons-duplicate-root"||x.code==="dungeons-duplicate-nested");
 const blocked=!file.parseable||roots>1||duplicate,hasSection=file.sections.some(x=>x.key==="dungeons");
 function update(path:Array<string|number>,value:unknown){try{onContentChange(updateYamlValue(content,path,value));setError("");}catch(e){setError(e instanceof Error?e.message:"Dungeon setting could not be updated.");}}
 function remove(path:Array<string|number>){try{onContentChange(deleteYamlValue(content,path));setError("");}catch(e){setError(e instanceof Error?e.message:"Dungeon setting could not be removed.");}}
 function add(){const next=id.trim();if(!validId(next)||dungeons.some(([key])=>key===next)){setError("Dungeon IDs must be unique lowercase IDs of 2–64 characters.");return;}update(["dungeons","definitions",next],{name:next.replace(/[-_]/g," "),mode:"INSTANCE","template-folder":next,"minimum-players":1,"maximum-players":5,"base-level":1,"health-per-level":0.02,"minimum-scale":0.5,"maximum-scale":3,spawn:{x:0.5,y:65,z:0.5,yaw:0,pitch:0},exit:{world:"world",x:0.5,y:80,z:0.5},checkpoints:{}});setId("");}
 if(!hasSection)return null;
 return <div className="ecology-editor">
  <div className="ecology-heading"><div className="ecology-heading-icon"><Layers3 size={22}/></div><div><div className="eyebrow">WORLD SYSTEMS STUDIO</div><h2>Dungeons & Instances studio</h2><p>Configure open-world and private dungeons, entry and exit locations, party limits, group-level scaling, checkpoints, and boss encounters.</p></div></div>
  <div className="ecology-source-note"><Info size={15}/><span>Verified against Aetheriam's DungeonDefinition, DungeonCheckpoint, DungeonLevelScaling, and DungeonService. Instance templates must already exist under plugins/Aetheriam/dungeons/templates and contain level.dat; AetherForge does not create world files. Instance world copies are created by Aetheriam at runtime.</span></div>
  {blocked?<div className="ecology-blocked"><Info size={19}/><div><strong>Dungeon Studio locked: duplicate or invalid YAML</strong><p>Resolve YAML syntax errors or duplicate dungeons mappings manually. Original mappings remain preserved.</p></div></div>:<>
   {error&&<div className="ecology-error">{error}</div>}
   <section className="ecology-panel"><div className="ecology-panel-heading"><div><h3>Dungeon definitions</h3><p>{dungeons.length} dungeon(s). Instance mode requires a prebuilt template; OPEN mode uses an existing world.</p></div></div>
    <AddRow value={id} onChange={setId} onAdd={add} placeholder="sunken-crypt" label="dungeon"/>
    {dungeons.map(([dungeonId,raw])=>{
     const v=object(raw),base=["dungeons","definitions",dungeonId] as Array<string|number>,mode=String(v.mode??"INSTANCE").toUpperCase(),spawn=object(v.spawn),exit=object(v.exit),checkpoints=entries(content,[...base,"checkpoints"]),boss=object(v.boss);
     return <article className="ecology-card" key={dungeonId}>
      <div className="ecology-card-title"><strong>{dungeonId}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove dungeon</button></div>
      <div className="ecology-grid">
       <TextField label="Display name" value={v.name??dungeonId} onCommit={n=>update([...base,"name"],n)}/>
       <Field label="Dungeon mode"><select value={mode} onChange={e=>{const next=e.currentTarget.value;update([...base,"mode"],next);}}><option value="INSTANCE">Private instance</option><option value="OPEN">Open world</option></select></Field>
       {mode==="INSTANCE"?<TextField label="Template folder" value={v["template-folder"]??dungeonId} hint="Folder inside plugins/Aetheriam/dungeons/templates" onCommit={n=>update([...base,"template-folder"],n)}/>:<TextField label="Open world" value={v["open-world"]??"world"} onCommit={n=>update([...base,"open-world"],n)}/>}
       <NumberField label="Minimum players" value={v["minimum-players"]??1} min={1} max={16} onCommit={n=>update([...base,"minimum-players"],n)}/>
       <NumberField label="Maximum players" value={v["maximum-players"]??5} min={1} max={16} onCommit={n=>update([...base,"maximum-players"],n)}/>
       <NumberField label="Base character level" value={v["base-level"]??1} min={1} max={100} onCommit={n=>update([...base,"base-level"],n)}/>
       <NumberField label="Health scaling per level" value={v["health-per-level"]??0.02} min={0} max={1} step={0.01} onCommit={n=>update([...base,"health-per-level"],n)}/>
       <NumberField label="Minimum scale multiplier" value={v["minimum-scale"]??0.5} min={0.001} max={100} step={0.05} onCommit={n=>update([...base,"minimum-scale"],n)}/>
       <NumberField label="Maximum scale multiplier" value={v["maximum-scale"]??3} min={0.001} max={100} step={0.05} onCommit={n=>update([...base,"maximum-scale"],n)}/>
      </div>
      <div className="ecology-subsection"><h4>Entry spawn</h4><div className="ecology-grid">
       {(["x","y","z","yaw","pitch"] as const).map(k=><NumberField key={k} label={k.toUpperCase()} value={spawn[k]??(k==="y"?65:0)} min={-30000000} max={30000000} step={0.1} onCommit={n=>update([...base,"spawn",k],n)}/>)}
      </div></div>
      <div className="ecology-subsection"><h4>Exit location</h4><div className="ecology-grid">
       <TextField label="World" value={exit.world??"world"} onCommit={n=>update([...base,"exit","world"],n)}/>
       {(["x","y","z"] as const).map(k=><NumberField key={k} label={k.toUpperCase()} value={exit[k]??(k==="y"?80:0)} min={-30000000} max={30000000} step={0.1} onCommit={n=>update([...base,"exit",k],n)}/>)}
      </div></div>
      <div className="ecology-subsection"><h4>Checkpoints</h4><p>Checkpoint coordinates are relative to the dungeon world. Radius must be greater than 0 and no more than 32 blocks.</p>
       {checkpoints.map(([checkpointId,rawCheckpoint])=>{const cp=object(rawCheckpoint),path=[...base,"checkpoints",checkpointId] as Array<string|number>;return <div className="ecology-card" key={checkpointId}><div className="ecology-card-title"><strong>{checkpointId}</strong><button className="ecology-remove" onClick={()=>remove(path)}><Trash2 size={14}/> Remove checkpoint</button></div><div className="ecology-grid">
        <TextField label="Display name" value={cp.name??checkpointId} onCommit={n=>update([...path,"name"],n)}/>
        {(["x","y","z"] as const).map(k=><NumberField key={k} label={k.toUpperCase()} value={cp[k]??0} min={-30000000} max={30000000} step={0.1} onCommit={n=>update([...path,k],n)}/>)}
        <NumberField label="Activation radius" value={cp.radius??2.5} min={0.001} max={32} step={0.1} onCommit={n=>update([...path,"radius"],n)}/>
       </div></div>;})}
       <button className="secondary-button" onClick={()=>{const next="new-checkpoint";if(checkpoints.some(([key])=>key===next)){setError("Rename the existing new-checkpoint first.");return;}update([...base,"checkpoints",next],{name:"New Checkpoint",x:0,y:65,z:0,radius:2.5});}}><Plus size={14}/> Add checkpoint</button>
      </div>
      <div className="ecology-subsection"><h4>Boss encounter</h4><Field label="Boss enabled"><select value={String(v.boss===undefined?false:boss.enabled!==false)} onChange={e=>update([...base,"boss"],e.currentTarget.value==="true"?{...boss,enabled:true,id:String(boss.id??dungeonId+"-boss"),"entity-type":String(boss["entity-type"]??"WITHER_SKELETON"),name:String(boss.name??"Dungeon Guardian"),x:Number(boss.x??0),y:Number(boss.y??65),z:Number(boss.z??0),"base-health":Number(boss["base-health"]??200)}:{...boss,enabled:false})}><option value="false">Disabled</option><option value="true">Enabled</option></select></Field>
       {v.boss!==undefined&&boss.enabled!==false&&<div className="ecology-grid">
        <TextField label="Boss ID" value={boss.id??dungeonId+"-boss"} onCommit={n=>update([...base,"boss","id"],n)}/>
        <TextField label="Display name" value={boss.name??"Dungeon Guardian"} onCommit={n=>update([...base,"boss","name"],n)}/>
        <TextField label="Bukkit entity type" value={boss["entity-type"]??"WITHER_SKELETON"} hint="Must be a living, spawnable Bukkit EntityType" onCommit={n=>update([...base,"boss","entity-type"],n.toUpperCase())}/>
        {(["x","y","z"] as const).map(k=><NumberField key={k} label={k.toUpperCase()} value={boss[k]??0} min={-30000000} max={30000000} step={0.1} onCommit={n=>update([...base,"boss",k],n)}/>)}
        <NumberField label="Base health" value={boss["base-health"]??200} min={0.001} max={1024} step={1} onCommit={n=>update([...base,"boss","base-health"],n)}/>
       </div>}
      </div>
     </article>;
    })}
   </section>
  </>}
  <div className="ecology-editor-footer"><Info size={15}/> Changes update the imported YAML draft only. Dungeon templates, world copying, run creation, party membership, checkpoints, and boss spawning remain Aetheriam runtime responsibilities.</div>
 </div>;
}
