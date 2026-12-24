import { isMap, isScalar, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";
type Mapping = Record<string, unknown>;
const mapping=(v:unknown):v is Mapping=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const issue=(code:string,message:string):ValidationIssue=>({severity:"error",code,section:"social-community",message});
function duplicates(node:unknown,path:string,out:string[]):void{
 if(isMap(node)){const seen=new Set<string>();for(const pair of node.items){const key=isScalar(pair.key)?String(pair.key.value):"";if(key&&seen.has(key))out.push(path?path+"."+key:key);if(key)seen.add(key);duplicates(pair.value,path&&key?path+"."+key:key||path,out);}}
}
function number(v:unknown,min:number,max:number):boolean{return typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;}
export function validateSocialCommunityConfiguration(content:string):ValidationIssue[]{
 const doc=parseDocument(content,{uniqueKeys:false,prettyErrors:true,strict:false});
 if(doc.errors.length||!isMap(doc.contents))return[];
 const sections=["party","guilds","social"];
 const roots=new Map<string,unknown>();const issues:ValidationIssue[]=[];
 for(const name of sections){
  const matches=doc.contents.items.filter(p=>isScalar(p.key)&&String(p.key.value)===name);
  if(matches.length>1){issues.push(issue(name+"-duplicate-root,"+name+" appears more than once. Resolve duplicate roots manually before editing."));continue;}
  if(!matches.length)continue;
  const duplicateKeys:string[]=[];duplicates(matches[0]?.value,name,duplicateKeys);
  if(duplicateKeys.length){issues.push(issue(name+"-duplicate-nested","Duplicate YAML mapping key(s): "+[...new Set(duplicateKeys)].join(", ")+". Resolve duplicates manually before editing."));continue;}
  if(!isMap(matches[0]?.value)){issues.push(issue(name+"-root",name+" must be a mapping."));continue;}
  const raw=matches[0]!.value.toJSON();if(!mapping(raw)){continue;}roots.set(name,raw);
 }
 const specs=[
  ["party","maximum-members",2,16],["party","invitation-lifetime-seconds",10,86400],
  ["guilds","maximum-members",2,500],["guilds","invitation-lifetime-seconds",10,86400],
  ["social","invitation-lifetime-seconds",10,86400]
 ] as const;
 const allowed:Record<string,string[]>={party:["maximum-members","invitation-lifetime-seconds","reward-radius","enemy-damage-per-additional-member"],guilds:["maximum-members","invitation-lifetime-seconds"],social:["invitation-lifetime-seconds"]};
 for(const [section,raw] of roots){
  for(const key of Object.keys(raw))if(!allowed[section]?.includes(key))issues.push(issue(section+"-unknown-key",section+"."+key+" is not supported by Aetheriam."));
 }
 for(const [section,key,min,max] of specs){
  const raw=roots.get(section);if(!raw)continue;
  const value=raw[key];if(value!==undefined&&!number(value,min,max))issues.push(issue(section+"-"+key,section+"."+key+" must be a whole number from "+min+" to "+max+"."));
 }
 return issues;
}
