import { useMemo, useState } from "react";
import { Award, Info, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateIdentityConfiguration } from "./config/identity-validation";
type Props={file:ImportedConfigFile;onContentChange:(content:string)=>void};
type Mapping=Record<string,unknown>;
const object=(v:unknown):Mapping=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Mapping:{};
function entries(content:string,path:Array<string|number>):Array<[string,unknown]>{try{return readYamlMapEntries(content,path);}catch{return[];}}
function Field({label,hint,children}:{label:string;hint?:string;children:React.ReactNode}){return <label className="ecology-field"><span>{label}{hint&&<small>{hint}</small>}</span>{children}</label>;}
function TextField({label,value,onCommit,hint}:{label:string;value:unknown;onCommit:(v:string)=>void;hint?:string}){return <Field label={label} hint={hint}><input defaultValue={String(value??"")} onBlur={e=>onCommit(e.currentTarget.value)}/></Field>;}
function NumberField({label,value,onCommit,min,max}:{label:string;value:unknown;onCommit:(v:number)=>void;min:number;max:number}){return <Field label={label}><input type="number" min={min} max={max} step={1} defaultValue={Number(value??1)} onBlur={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isSafeInteger(v)&&v>=min&&v<=max)onCommit(v);}}/></Field>;}
function AddRow({value,onChange,onAdd,placeholder,label}:{value:string;onChange:(v:string)=>void;onAdd:()=>void;placeholder:string;label:string}){return <div className="ecology-create-row"><input value={value} onChange={e=>onChange(e.currentTarget.value)} placeholder={placeholder} aria-label={"New "+label+" ID"}/><button className="primary-button" onClick={onAdd}><Plus size={15}/> Add {label}</button></div>;}
export default function IdentityEditor({file,onContentChange}:Props){
 const [titleId,setTitleId]=useState(""),[cosmeticId,setCosmeticId]=useState(""),[error,setError]=useState("");
 const content=file.content,titles=useMemo(()=>entries(content,["identity","titles"]),[content]),cosmetics=useMemo(()=>entries(content,["identity","cosmetics"]),[content]);
 const roots=entries(content,[]).filter(([key])=>key==="identity");
 const validation=useMemo(()=>validateIdentityConfiguration(content),[content]);
 const blocked=!file.parseable||roots.length>1||validation.some(x=>x.code==="identity-duplicate-root"||x.code==="identity-duplicate-nested");
 const hasSection=file.sections.some(x=>x.key==="identity");
 function update(path:Array<string|number>,value:unknown){try{onContentChange(updateYamlValue(content,path,value));setError("");}catch(e){setError(e instanceof Error?e.message:"Identity setting could not be updated.");}}
 function remove(path:Array<string|number>){try{onContentChange(deleteYamlValue(content,path));setError("");}catch(e){setError(e instanceof Error?e.message:"Identity setting could not be removed.");}}
 function addTitle(){const id=titleId.trim();if(!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)||titles.some(([k])=>k===id)){setError("Title IDs must be unique and use 2–64 lowercase characters, numbers, underscores, or hyphens.");return;}update(["identity","titles",id],{name:id.replace(/[-_]/g," ").replace(/\b\w/g,c=>c.toUpperCase()),"minimum-level":1});setTitleId("");}
 function addCosmetic(){const id=cosmeticId.trim();if(!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)||cosmetics.some(([k])=>k===id)){setError("Cosmetic IDs must be unique and use 2–64 lowercase characters, numbers, underscores, or hyphens.");return;}update(["identity","cosmetics",id],{name:id.replace(/[-_]/g," "),slot:"HEAD",material:"GOLDEN_HELMET"});setCosmeticId("");}
 if(!hasSection)return null;
 return <div className="ecology-editor">
  <div className="ecology-heading"><div className="ecology-heading-icon"><Award size={22}/></div><div><div className="eyebrow">PLAYER SYSTEMS STUDIO</div><h2>Identity studio</h2><p>Design level-unlocked titles and cosmetic equipment appearances for character identity.</p></div></div>
  <div className="ecology-source-note"><Info size={15}/><span>Controls follow Aetheriam's CharacterIdentityCatalog, CharacterIdentityService, and CharacterIdentityCommand. Titles unlock automatically at their minimum level. Cosmetics are visual-only item appearances in six supported equipment slots; they do not grant gameplay statistics. Material names are checked by Bukkit at startup and must resolve to non-air item materials.</span></div>
  {blocked?<div className="ecology-blocked"><Info size={19}/><div><strong>Identity editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate identity mappings or YAML syntax errors manually. Both entries remain preserved; AetherForge will not choose which mapping Aetheriam should load.</p></div></div>:<>
   {error&&<div className="ecology-error">{error}</div>}
   <section className="ecology-panel"><div className="ecology-panel-heading"><div><h3>Character titles</h3><p>{titles.length} title definition(s). Titles are unlocked automatically when the character reaches the configured minimum level.</p></div></div>
    <AddRow value={titleId} onChange={setTitleId} onAdd={addTitle} placeholder="dragon-slayer" label="title"/>
    {titles.map(([id,raw])=>{const f=object(raw),base=["identity","titles",id] as Array<string|number>;return <article className="ecology-card" key={id}><div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove title</button></div><div className="ecology-grid"><TextField label="Display name" value={f.name??id} onCommit={v=>update([...base,"name"],v)}/><NumberField label="Minimum character level" value={f["minimum-level"]??1} min={1} max={100} onCommit={v=>update([...base,"minimum-level"],v)}/></div></article>;})}
   </section>
   <section className="ecology-panel"><div className="ecology-panel-heading"><div><h3>Cosmetic appearances</h3><p>{cosmetics.length} cosmetic definition(s). Equipping a cosmetic changes the visual item shown in its slot; no armor or combat attributes are added.</p></div></div>
    <AddRow value={cosmeticId} onChange={setCosmeticId} onAdd={addCosmetic} placeholder="bronze-circlet" label="cosmetic"/>
    {cosmetics.map(([id,raw])=>{const f=object(raw),base=["identity","cosmetics",id] as Array<string|number>;return <article className="ecology-card" key={id}><div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={()=>remove(base)}><Trash2 size={14}/> Remove cosmetic</button></div><div className="ecology-grid"><TextField label="Display name" value={f.name??id} onCommit={v=>update([...base,"name"],v)}/><Field label="Equipment slot"><select value={String(f.slot??"HEAD").toUpperCase()} onChange={e=>update([...base,"slot"],e.currentTarget.value)}>{["HEAD","CHEST","LEGS","FEET","HAND","OFF_HAND"].map(v=><option key={v}>{v}</option>)}</select></Field><TextField label="Bukkit item material" hint="Uppercase enum name; runtime verifies it is a usable item." value={f.material??"GOLDEN_HELMET"} onCommit={v=>update([...base,"material"],v.trim().toUpperCase())}/></div></article>;})}
   </section>
  </>}
 </div>;
}
