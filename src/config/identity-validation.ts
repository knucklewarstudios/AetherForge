import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";
type Mapping = Record<string, unknown>;
function mapping(value: unknown): value is Mapping { return value !== null && typeof value === "object" && !Array.isArray(value); }
function text(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
function integer(value: unknown,min:number,max:number):boolean{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=min&&value<=max;}
function duplicates(node:unknown,path:string,found:string[]):void{
 if(isMap(node)){const seen=new Set<string>();for(const pair of node.items){const key=isScalar(pair.key)?String(pair.key.value):"";if(key&&seen.has(key))found.push(path?path+"."+key:key);if(key)seen.add(key);duplicates(pair.value,path&&key?path+"."+key:key||path,found);}}
 else if(isSeq(node))node.items.forEach((item,index)=>duplicates(item,path+"["+index+"]",found));
}
function issue(code:string,message:string):ValidationIssue{return{severity:"error",code,section:"identity",message};}
const idPattern=/^[a-z0-9][a-z0-9_-]{1,63}$/;
const slots=new Set(["HEAD","CHEST","LEGS","FEET","HAND","OFF_HAND"]);
export function validateIdentityConfiguration(content:string):ValidationIssue[]{
 const doc=parseDocument(content,{uniqueKeys:false,prettyErrors:true,strict:false});
 if(doc.errors.length||!isMap(doc.contents))return[];
 const roots=doc.contents.items.filter(pair=>isScalar(pair.key)&&String(pair.key.value)==="identity");
 if(roots.length>1)return[issue("identity-duplicate-root","The identity mapping appears more than once. Resolve duplicate roots manually before editing.")];
 if(!roots.length)return[];
 const found:string[]=[];duplicates(roots[0]?.value,"identity",found);
 if(found.length)return[issue("identity-duplicate-nested","Duplicate YAML mapping key(s): "+[...new Set(found)].join(", ")+". Resolve duplicates manually before editing.")];
 if(!isMap(roots[0]?.value))return[issue("identity-root","identity must be a mapping.")];
 const raw=roots[0]!.value.toJSON() as unknown;if(!mapping(raw))return[];
 const out:ValidationIssue[]=[];
 for(const key of Object.keys(raw))if(!["titles","cosmetics"].includes(key))out.push(issue("identity-unknown-key","identity."+key+" is not supported by Aetheriam."));
 for(const group of ["titles","cosmetics"] as const){
  const values=raw[group]??{};if(!mapping(values)){out.push(issue("identity-group", "identity."+group+" must be a mapping."));continue;}
  for(const [id,value] of Object.entries(values)){
   const path="identity."+group+"."+id;
   if(!idPattern.test(id))out.push(issue("identity-id",path+" must use a 2–64 character lowercase ID containing letters, numbers, underscores, or hyphens."));
   if(!mapping(value)){out.push(issue("identity-definition",path+" must be a mapping."));continue;}
   const allowed=group==="titles"?["name","minimum-level"]:["name","slot","material"];
   for(const key of Object.keys(value))if(!allowed.includes(key))out.push(issue("identity-unknown-key",path+"."+key+" is not supported by Aetheriam."));
   if(!text(value.name)||value.name.trim().length>64)out.push(issue("identity-name",path+".name must contain 1–64 characters."));
   if(group==="titles"){
    if(!integer(value["minimum-level"]??1,1,100))out.push(issue("identity-level",path+".minimum-level must be a whole number from 1 to 100."));
   }else{
    const slot=String(value.slot??"").toUpperCase();if(!slots.has(slot))out.push(issue("identity-slot",path+".slot must be one of "+[...slots].join(", ")+"."));
    if(!text(value.material))out.push(issue("identity-material",path+".material must be a Bukkit item material name."));
    else if(value.material!==value.material.trim().toUpperCase()||! /^[A-Z0-9_]+$/.test(value.material))out.push(issue("identity-material-format",path+".material must use an uppercase Bukkit material enum name."));
   }
  }
 }
 return out;
}
