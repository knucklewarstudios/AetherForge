import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";
type Obj = Record<string, unknown>;
const object = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const issue = (code: string, message: string): ValidationIssue => ({ severity: "error", code, section: "dungeons", message });
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const integer = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
function duplicates(node: unknown, path: string, found: string[]): void {
  if (isMap(node)) { const seen = new Set<string>(); for (const pair of node.items) { const key = isScalar(pair.key) ? String(pair.key.value) : ""; if (key && seen.has(key)) found.push(path ? path + "." + key : key); if (key) seen.add(key); duplicates(pair.value, path && key ? path + "." + key : key || path, found); } }
  else if (isSeq(node)) node.items.forEach((item,index)=>duplicates(item,path+"["+index+"]",found));
}
export function validateDungeonConfiguration(content: string): ValidationIssue[] {
  const doc = parseDocument(content,{uniqueKeys:false,prettyErrors:true,strict:false});
  if (doc.errors.length || !isMap(doc.contents)) return [];
  const roots=doc.contents.items.filter(pair=>isScalar(pair.key)&&String(pair.key.value)==="dungeons");
  if(roots.length>1)return[issue("dungeons-duplicate-root","The top-level dungeons mapping appears more than once. Resolve duplicate roots manually.")];
  if(!roots.length)return[];
  const duplicatePaths:string[]=[];duplicates(roots[0]!.value,"dungeons",duplicatePaths);
  if(duplicatePaths.length)return[issue("dungeons-duplicate-nested","Duplicate YAML mapping key(s): "+[...new Set(duplicatePaths)].join(", ")+". Dungeon Studio is locked until they are resolved manually.")];
  if(!isMap(roots[0]!.value))return[issue("dungeons-root","dungeons must be a mapping.")];
  const root=roots[0]!.value.toJSON() as unknown;if(!object(root))return[];
  const out:ValidationIssue[]=[];
  if(root.definitions!==undefined&&!object(root.definitions))out.push(issue("dungeons-definitions","dungeons.definitions must be a mapping."));
  const defs=object(root.definitions)?root.definitions:{};
  for(const [id,raw] of Object.entries(defs)){
    const p="dungeons.definitions."+id;
    if(!idPattern.test(id))out.push(issue("dungeons-id",p+" must use a lowercase ID of 2–64 characters."));
    if(!object(raw)){out.push(issue("dungeons-shape",p+" must be a mapping."));continue;}
    if(!text(raw.name)||raw.name.length>80)out.push(issue("dungeons-name",p+".name must contain 1–80 characters."));
    const mode=String(raw.mode??"INSTANCE").toUpperCase();
    if(!["OPEN","INSTANCE"].includes(mode))out.push(issue("dungeons-mode",p+".mode must be OPEN or INSTANCE."));
    if(mode==="OPEN"&&(!text(raw["open-world"])||raw["open-world"].length>128))out.push(issue("dungeons-open-world",p+".open-world is required for OPEN dungeons and must be at most 128 characters."));
    if(mode==="INSTANCE"&&(!text(raw["template-folder"])||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(raw["template-folder"])))out.push(issue("dungeons-template",p+".template-folder must be a safe folder name of 1–64 letters, digits, underscores, or hyphens."));
    const spawn=raw.spawn,exit=raw.exit;
    for(const [label,loc] of [["spawn",spawn],["exit",exit]] as const){
      if(!object(loc)){out.push(issue("dungeons-location",p+"."+label+" must be a mapping."));continue;}
      if(label==="exit"&&(!text(loc.world)||loc.world.length>128))out.push(issue("dungeons-exit-world",p+".exit.world must be nonblank and at most 128 characters."));
      for(const key of ["x","y","z"])if(!finite(loc[key]))out.push(issue("dungeons-coordinate",p+"."+label+"."+key+" must be finite."));
      for(const key of ["yaw","pitch"])if(label==="spawn"&&loc[key]!==undefined&&!finite(loc[key]))out.push(issue("dungeons-angle",p+".spawn."+key+" must be finite."));
    }
    const min=raw["minimum-players"]??1,max=raw["maximum-players"]??5;
    if(!integer(min,1,16)||!integer(max,1,16)||min>max)out.push(issue("dungeons-party-size",p+" requires minimum-players and maximum-players from 1–16, with minimum no greater than maximum."));
    if(!integer(raw["base-level"]??1,1,100))out.push(issue("dungeons-base-level",p+".base-level must be a whole number from 1 to 100."));
    const per=raw["health-per-level"]??0.02,low=raw["minimum-scale"]??0.5,high=raw["maximum-scale"]??3;
    if(!finite(per)||per<0||per>1)out.push(issue("dungeons-health-scaling",p+".health-per-level must be from 0 to 1."));
    if(!finite(low)||!finite(high)||low<=0||high<low)out.push(issue("dungeons-scale-bounds",p+" requires positive minimum-scale and maximum-scale >= minimum-scale."));
    const checkpoints=raw.checkpoints??{};
    if(!object(checkpoints))out.push(issue("dungeons-checkpoints","checkpoints must be a mapping."));
    else for(const [checkpointId,cp] of Object.entries(checkpoints)){
      const q=p+".checkpoints."+checkpointId;
      if(!idPattern.test(checkpointId))out.push(issue("dungeons-checkpoint-id",q+" must use a lowercase ID of 2–64 characters."));
      if(!object(cp)){out.push(issue("dungeons-checkpoint-shape",q+" must be a mapping."));continue;}
      if(!text(cp.name))out.push(issue("dungeons-checkpoint-name",q+".name must be nonblank."));
      for(const key of ["x","y","z"])if(!finite(cp[key]))out.push(issue("dungeons-checkpoint-coordinate",q+"."+key+" must be finite."));
      const radius=cp.radius??2.5;if(!finite(radius)||radius<=0||radius>32)out.push(issue("dungeons-checkpoint-radius",q+".radius must be greater than 0 and at most 32."));
    }
    const boss=raw.boss;
    if(boss!==undefined&&boss!==null){
      if(!object(boss))out.push(issue("dungeons-boss","boss must be a mapping."));
      else if(boss.enabled!==false){
        if(!text(boss.id)||!idPattern.test(boss.id))out.push(issue("dungeons-boss-id",p+".boss.id must be a lowercase ID of 2–64 characters."));
        if(!text(boss["entity-type"])||!/^[A-Z][A-Z0-9_]*$/.test(boss["entity-type"]))out.push(issue("dungeons-boss-entity",p+".boss.entity-type must be a Bukkit EntityType name; Bukkit checks living and spawnable status at load."));
        if(!text(boss.name)||boss.name.length>80)out.push(issue("dungeons-boss-name",p+".boss.name must contain 1–80 characters."));
        for(const key of ["x","y","z"])if(!finite(boss[key]))out.push(issue("dungeons-boss-coordinate",p+".boss."+key+" must be finite."));
        const health=boss["base-health"]??200;
        if(!finite(health)||health<=0||!finite(high)||health*high>1024)out.push(issue("dungeons-boss-health",p+".boss.base-health must be positive and base-health × maximum-scale must not exceed 1,024."));
      }
    }
  }
  return out;
}
