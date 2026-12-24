import { useMemo, useState } from "react";
import { Info, Users } from "lucide-react";
import { readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateSocialCommunityConfiguration } from "./config/social-community-validation";
type Props={file:ImportedConfigFile;onContentChange:(content:string)=>void};
const read=(content:string,path:string[])=>{try{return readYamlMapEntries(content,path);}catch{return[];}};
function Field({label,hint,value,min,max,onCommit}:{label:string;hint:string;value:unknown;min:number;max:number;onCommit:(v:number)=>void}){
 return <label className="ecology-field"><span>{label}<small>{hint}</small></span><input type="number" min={min} max={max} step={1} defaultValue={Number(value??min)} onBlur={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isSafeInteger(v)&&v>=min&&v<=max)onCommit(v);}}/></label>;
}
export default function SocialCommunityEditor({file,onContentChange}:Props){
 const [error,setError]=useState("");
 const content=file.content;
 const roots=useMemo(()=>read(content,[]),[content]);
 const validation=useMemo(()=>validateSocialCommunityConfiguration(content),[content]);
 const has=["party","guilds","social"].some(k=>file.sections.some(s=>s.key===k));
 const blocked=!file.parseable||validation.some(v=>v.code.includes("duplicate"));
 function update(path:string[],value:number){try{onContentChange(updateYamlValue(content,path,value));setError("");}catch(e){setError(e instanceof Error?e.message:"The setting could not be updated.");}}
 function section(name:string){return roots.find(([k])=>k===name)?.[1] as Record<string,unknown>|undefined;}
 if(!has)return null;
 return <div className="ecology-editor">
  <div className="ecology-heading"><div className="ecology-heading-icon"><Users size={22}/></div><div><div className="eyebrow">PLAYER SYSTEMS STUDIO</div><h2>Social & community studio</h2><p>Configure party capacity, guild membership, and social invitation lifetimes.</p></div></div>
  <div className="ecology-source-note"><Info size={15}/><span>Controls follow Aetheriam's PartyService, GuildService, and SocialService. Party capacity is 2–16; guild capacity is 2–500. Invitation lifetimes are 10–86,400 seconds. Friend requests, messages, guild records, and membership are persisted by Aetheriam and are not modified here.</span></div>
  {blocked?<div className="ecology-blocked"><Info size={19}/><div><strong>Social editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate party, guilds, or social mappings and YAML syntax errors manually. AetherForge will not choose which mapping Aetheriam should load.</p></div></div>:<>
   {error&&<div className="ecology-error">{error}</div>}
   {([{name:"party",title:"Party settings",fields:[["maximum-members","Maximum party members",2,16],["invitation-lifetime-seconds","Invitation lifetime (seconds)",10,86400]]},{name:"guilds",title:"Guild settings",fields:[["maximum-members","Maximum guild members",2,500],["invitation-lifetime-seconds","Invitation lifetime (seconds)",10,86400]]},{name:"social",title:"Friend & direct-message settings",fields:[["invitation-lifetime-seconds","Friend request lifetime (seconds)",10,86400]]}] as const).map(group=>{
    const values=section(group.name)??{};
    return <section className="ecology-panel" key={group.name}><div className="ecology-panel-heading"><div><h3>{group.title}</h3><p>Changes affect newly created invitations or future membership limits only.</p></div></div><div className="ecology-grid">{group.fields.map(([key,label,min,max])=><Field key={key} label={label} hint={"Allowed range: "+min+"–"+max} value={values[key]??(key==="maximum-members"?(group.name==="party"?5:50):300)} min={min} max={max} onCommit={v=>update([group.name,key],v)}/>)}</div></section>;
   })}
  </>}
 </div>;
}
