import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";
type Mapping = Record<string, unknown>;
const speciesKeys = new Set(["name","type","entity-type","max-health","storage-slots","gather-radius","gather-materials","abilities"]);
const abilityKeys = new Set(["damage","range","cooldown-ticks"]);
const cosmeticKeys = new Set(["name","particle","required-active-ticks","species"]);
const acquisitionKeys = new Set(["quest-rewards","region-rewards","recipe-rewards","vendor-offers","drop-rewards"]);
const entityTypes = new Set(["WOLF","CAT","ALLAY","PARROT","FOX","RABBIT","GOAT","IRON_GOLEM"]);
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
function mapping(v: unknown): v is Mapping { return v !== null && typeof v === "object" && !Array.isArray(v); }
function finite(v: unknown): v is number { return typeof v === "number" && Number.isFinite(v); }
function integer(v: unknown,min:number,max:number):v is number{return typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;}
function text(v:unknown):v is string{return typeof v==="string"&&v.trim().length>0;}
function duplicates(node:unknown,path:string,out:string[]):void{
 if(isMap(node)){const seen=new Set<string>();for(const pair of node.items){const k=isScalar(pair.key)?String(pair.key.value):"";if(k&&seen.has(k))out.push(path?path+"."+k:k);if(k)seen.add(k);duplicates(pair.value,path&&k?path+"."+k:k||path,out);}}
 else if(isSeq(node))node.items.forEach((v,i)=>duplicates(v,path+"["+i+"]",out));
}
function issue(code:string,message:string):ValidationIssue{return{severity:"error",code,section:"companions",message};}
function checkKeys(v:Mapping,allowed:Set<string>,path:string,out:ValidationIssue[]):void{for(const key of Object.keys(v))if(!allowed.has(key))out.push(issue("companions-unknown-key",path+"."+key+" is not accepted by Aetheriam's companion configuration loader."));}
function checkId(id:string,path:string,out:ValidationIssue[]):void{if(!idPattern.test(id))out.push(issue("companions-id",path+" must be a lowercase ID of 2–64 characters using letters, numbers, underscores, or hyphens."));}
export function validateCompanionConfiguration(content:string):ValidationIssue[]{
 const doc=parseDocument(content,{uniqueKeys:false,prettyErrors:true,strict:false});if(doc.errors.length||!isMap(doc.contents))return[];
 const roots=doc.contents.items.filter(p=>isScalar(p.key)&&String(p.key.value)==="companions");
 if(roots.length>1)return[issue("companions-duplicate-root","The companions mapping appears more than once. Resolve duplicate roots manually before editing.")];
 if(!roots.length)return[];
 const dup:string[]=[];duplicates(roots[0]?.value,"companions",dup);if(dup.length)return[issue("companions-duplicate-nested","Duplicate YAML mappings inside companions: "+[...new Set(dup)].join(", ")+". Resolve them manually before editing.")];
 if(!isMap(roots[0]?.value))return[issue("companions-root","companions must be a mapping.")];
 const raw=roots[0]!.value.toJSON() as unknown;if(!mapping(raw))return[];
 const out:ValidationIssue[]=[];checkKeys(raw,new Set(["definitions","cosmetics","acquisition","restrictions"]),"companions",out);
 const definitions=raw.definitions??{};if(!mapping(definitions))out.push(issue("companions-definitions","companions.definitions must be a mapping."));
 const species=new Set(Object.keys(mapping(definitions)?definitions:{}));
 for(const [id,v] of Object.entries(mapping(definitions)?definitions:{})){
  const path="companions.definitions."+id;checkId(id,path,out);if(!mapping(v)){out.push(issue("companions-species-shape",path+" must be a mapping."));continue;}
  checkKeys(v,speciesKeys,path,out);
  if(!text(v.name)||v.name.trim().length>48)out.push(issue("companions-name",path+".name must contain 1–48 characters."));
  const type=String(v.type??"COSMETIC").toUpperCase();if(!["COSMETIC","FUNCTIONAL"].includes(type))out.push(issue("companions-type",path+".type must be COSMETIC or FUNCTIONAL."));
  const entity=String(v["entity-type"]??"WOLF").toUpperCase();if(!entityTypes.has(entity))out.push(issue("companions-entity",path+".entity-type must be one of "+[...entityTypes].join(", ")+"."));
  const health=v["max-health"]??20;if(!finite(health)||health<1||health>2048)out.push(issue("companions-health",path+".max-health must be between 1 and 2048."));
  const slots=v["storage-slots"]??27;if(!integer(slots,9,54)||slots%9!==0)out.push(issue("companions-storage",path+".storage-slots must be 9, 18, 27, 36, 45, or 54."));
  const radius=v["gather-radius"]??4;if(!finite(radius)||radius<1||radius>12)out.push(issue("companions-radius",path+".gather-radius must be between 1 and 12."));
  if(v["gather-materials"]!==undefined&&(!Array.isArray(v["gather-materials"])||!v["gather-materials"].every(text)))out.push(issue("companions-materials",path+".gather-materials must be a list of Bukkit material names."));
  const abilities=v.abilities??{};if(!mapping(abilities))out.push(issue("companions-abilities",path+".abilities must be a mapping."));
  const abilityEntries=Object.entries(mapping(abilities)?abilities:{});
  if(type==="COSMETIC"&&abilityEntries.length)out.push(issue("companions-cosmetic-abilities",path+" is COSMETIC and cannot define combat abilities."));
  if(type==="FUNCTIONAL"&&!abilityEntries.length)out.push(issue("companions-functional-abilities",path+" is FUNCTIONAL and requires at least one ability."));
  for(const [abilityId,a] of abilityEntries){const ap=path+".abilities."+abilityId;checkId(abilityId,ap,out);if(!mapping(a)){out.push(issue("companions-ability-shape",ap+" must be a mapping."));continue;}checkKeys(a,abilityKeys,ap,out);
   const damage=a.damage??4,range=a.range??3,cooldown=a["cooldown-ticks"]??40;
   if(!finite(damage)||damage<=0||damage>10000)out.push(issue("companions-ability-damage",ap+".damage must be greater than 0 and at most 10000."));
   if(!finite(range)||range<1||range>16)out.push(issue("companions-ability-range",ap+".range must be 1–16."));
   if(!integer(cooldown,1,1200))out.push(issue("companions-ability-cooldown",ap+".cooldown-ticks must be a whole number from 1 to 1200."));
  }
 }
 const cosmetics=raw.cosmetics??{};if(!mapping(cosmetics))out.push(issue("companions-cosmetics","companions.cosmetics must be a mapping."));
 for(const [id,v] of Object.entries(mapping(cosmetics)?cosmetics:{})){const path="companions.cosmetics."+id;checkId(id,path,out);if(id==="standard")out.push(issue("companions-standard-reserved","The standard companion cosmetic ID is reserved."));
  if(!mapping(v)){out.push(issue("companions-cosmetic-shape",path+" must be a mapping."));continue;}checkKeys(v,cosmeticKeys,path,out);
  if(!text(v.name)||v.name.trim().length>48)out.push(issue("companions-cosmetic-name",path+".name must contain 1–48 characters."));
  if(v.particle!==undefined&&v.particle!==null&&v.particle!==""&&!text(v.particle))out.push(issue("companions-particle",path+".particle must be a Bukkit particle name or blank."));
  if(!integer(v["required-active-ticks"]??0,0,1_000_000_000))out.push(issue("companions-cosmetic-unlock",path+".required-active-ticks must be a whole number from 0 to 1,000,000,000."));
  if(v.species!==undefined&&(!Array.isArray(v.species)||!v.species.every(text)))out.push(issue("companions-cosmetic-species",path+".species must be a list of species IDs."));
  else for(const speciesId of (Array.isArray(v.species)?v.species:[]))if(!species.has(speciesId))out.push(issue("companions-cosmetic-species-ref",path+".species references unknown species "+speciesId+"."));
 }
 const acq=raw.acquisition??{};if(!mapping(acq))out.push(issue("companions-acquisition","companions.acquisition must be a mapping."));
 if(mapping(acq)){checkKeys(acq,acquisitionKeys,"companions.acquisition",out);
  for(const key of ["quest-rewards","region-rewards","recipe-rewards"]){const m=acq[key]??{};if(!mapping(m)){out.push(issue("companions-reward-map","companions.acquisition."+key+" must be a mapping."));continue;}for(const [source,target]of Object.entries(m)){checkId(source,"companions.acquisition."+key+"."+source,out);if(!text(target)||!species.has(target))out.push(issue("companions-reward-ref","companions.acquisition."+key+"."+source+" must reference an existing companion species."));}}
  const vendors=acq["vendor-offers"]??{};if(!mapping(vendors))out.push(issue("companions-vendors","companions.acquisition.vendor-offers must be a mapping."));
  else for(const [vendor,offers]of Object.entries(vendors)){checkId(vendor,"companions.acquisition.vendor-offers."+vendor,out);if(!mapping(offers)){out.push(issue("companions-vendor-shape","Vendor offers for "+vendor+" must be a mapping."));continue;}for(const [speciesId,price]of Object.entries(offers))if(!species.has(speciesId)||!integer(price,1,1_000_000_000))out.push(issue("companions-vendor-offer","Vendor offer "+vendor+"/"+speciesId+" must reference a species and have a whole-number price from 1 to 1,000,000,000."));}
  const drops=acq["drop-rewards"]??{};if(!mapping(drops))out.push(issue("companions-drops","companions.acquisition.drop-rewards must be a mapping."));
  else for(const [entity,target]of Object.entries(drops))if(!text(entity)||!text(target)||!species.has(target))out.push(issue("companions-drop-ref","Drop reward "+entity+" must reference an existing companion species. Aetheriam validates entity names at startup."));
 }
 const restrictions=raw.restrictions??{};if(!mapping(restrictions))out.push(issue("companions-restrictions","companions.restrictions must be a mapping."));
 else {checkKeys(restrictions,new Set(["combat-lockout-seconds"]),"companions.restrictions",out);if(!integer(restrictions["combat-lockout-seconds"]??10,0,3600))out.push(issue("companions-lockout","combat-lockout-seconds must be a whole number from 0 to 3600."));}
 return out;
}
