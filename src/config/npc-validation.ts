import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Obj = Record<string, unknown>;
const object = (value: unknown): value is Obj => value !== null && typeof value === "object" && !Array.isArray(value);
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const issue = (code: string, message: string): ValidationIssue => ({ severity: "error", code, section: "npcs", message });
function duplicates(node: unknown, path: string, found: string[]): void {
  if (isMap(node)) {
    const seen = new Set<string>();
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : "";
      if (key && seen.has(key)) found.push(path ? path + "." + key : key);
      if (key) seen.add(key);
      duplicates(pair.value, path && key ? path + "." + key : key || path, found);
    }
  } else if (isSeq(node)) node.items.forEach((item, index) => duplicates(item, path + "[" + index + "]", found));
}
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const integer = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const keys = (value: Obj, allowed: string[], path: string, out: ValidationIssue[]) => {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) out.push(issue("npcs-unknown-key", path + "." + key + " is not supported by Aetheriam's NPC loader."));
};

export function validateNpcConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];
  const roots = document.contents.items.filter(pair => isScalar(pair.key) && String(pair.key.value) === "npcs");
  if (roots.length > 1) return [issue("npcs-duplicate-root", "The top-level npcs mapping appears more than once. Resolve duplicate roots manually; both are preserved.")];
  if (!roots.length) return [];
  const duplicatePaths: string[] = [];
  duplicates(roots[0]!.value, "npcs", duplicatePaths);
  if (duplicatePaths.length) return [issue("npcs-duplicate-nested", "Duplicate YAML mapping key(s): " + [...new Set(duplicatePaths)].join(", ") + ". NPC Studio is locked until they are resolved manually.")];
  if (!isMap(roots[0]!.value)) return [issue("npcs-root", "npcs must be a mapping.")];
  const root = roots[0]!.value.toJSON() as unknown;
  if (!object(root)) return [];
  const issues: ValidationIssue[] = [];
  keys(root, ["reputation-tracks", "definitions"], "npcs", issues);
  const tracks = object(root["reputation-tracks"]) ? root["reputation-tracks"] : {};
  const definitions = object(root.definitions) ? root.definitions : {};
  if (root["reputation-tracks"] !== undefined && !object(root["reputation-tracks"])) issues.push(issue("npcs-tracks", "npcs.reputation-tracks must be a mapping."));
  if (root.definitions !== undefined && !object(root.definitions)) issues.push(issue("npcs-definitions", "npcs.definitions must be a mapping."));
  const trackIds = new Set(Object.keys(tracks));
  for (const [id, raw] of Object.entries(tracks)) {
    const path = "npcs.reputation-tracks." + id;
    if (!idPattern.test(id)) issues.push(issue("npcs-track-id", path + " must use a lowercase 2–64 character ID."));
    if (!object(raw)) { issues.push(issue("npcs-track-shape", path + " must be a mapping.")); continue; }
    keys(raw, ["minimum", "maximum"], path, issues);
    const min = raw.minimum ?? -100, max = raw.maximum ?? 100;
    if (!integer(min, -10000, 10000) || !integer(max, -10000, 10000) || min >= max) issues.push(issue("npcs-track-bounds", path + " requires whole-number minimum and maximum values within -10,000 to 10,000, with minimum below maximum."));
  }
  const entityTypes = new Set(["ALLAY","ARMADILLO","AXOLOTL","BAT","BEE","BLAZE","BOGGED","BREEZE","CAMEL","CAT","CAVE_SPIDER","CHICKEN","COD","COW","CREEPER","DOLPHIN","DONKEY","DROWNED","ELDER_GUARDIAN","ENDER_DRAGON","ENDERMAN","ENDERMITE","EVOKER","FOX","FROG","GHAST","GIANT","GLOW_SQUID","GOAT","GUARDIAN","HOGLIN","HORSE","HUSK","ILLUSIONER","IRON_GOLEM","LLAMA","MAGMA_CUBE","MOOSHROOM","MULE","OCELOT","PANDA","PARROT","PHANTOM","PIG","PIGLIN","PIGLIN_BRUTE","PILLAGER","POLAR_BEAR","PUFFERFISH","RABBIT","RAVAGER","SALMON","SHEEP","SHULKER","SILVERFISH","SKELETON","SKELETON_HORSE","SLIME","SNIFFER","SNOW_GOLEM","SPIDER","SQUID","STRAY","STRIDER","TADPOLE","TRADER_LLAMA","TROPICAL_FISH","TURTLE","VEX","VILLAGER","VINDICATOR","WANDERING_TRADER","WARDEN","WITCH","WITHER","WITHER_SKELETON","WOLF","ZOGLIN","ZOMBIE","ZOMBIE_HORSE","ZOMBIE_VILLAGER","ZOMBIFIED_PIGLIN"]);
  for (const [id, raw] of Object.entries(definitions)) {
    const path = "npcs.definitions." + id;
    if (!idPattern.test(id)) issues.push(issue("npcs-id", path + " must use a lowercase 2–64 character ID."));
    if (!object(raw)) { issues.push(issue("npcs-definition-shape", path + " must be a mapping.")); continue; }
    keys(raw, ["name", "entity-type", "spawn", "schedule", "dialogue"], path, issues);
    if (raw.name !== undefined && (!text(raw.name) || raw.name.length > 80)) issues.push(issue("npcs-name", path + ".name must be nonblank text of at most 80 characters."));
    const entity = String(raw["entity-type"] ?? "VILLAGER").toUpperCase();
    if (!entityTypes.has(entity)) issues.push(issue("npcs-entity-type", path + ".entity-type must be a known Bukkit entity type. Bukkit remains authoritative for version-specific entity availability."));
    const spawn = raw.spawn;
    if (!object(spawn)) issues.push(issue("npcs-spawn", path + ".spawn must define a world and finite x, y, and z coordinates."));
    else {
      keys(spawn, ["world", "x", "y", "z", "yaw", "pitch"], path + ".spawn", issues);
      if (!text(spawn.world) || !["x","y","z"].every(key => finite(spawn[key]))) issues.push(issue("npcs-spawn-location", path + ".spawn requires a world and finite x, y, and z coordinates."));
      for (const key of ["yaw","pitch"]) if (spawn[key] !== undefined && !finite(spawn[key])) issues.push(issue("npcs-spawn-angle", path + ".spawn." + key + " must be finite."));
    }
    if (raw.schedule !== undefined && !Array.isArray(raw.schedule)) issues.push(issue("npcs-schedule", path + ".schedule must be a list."));
    if (Array.isArray(raw.schedule)) {
      const ticks = new Set<number>();
      raw.schedule.forEach((entry, index) => {
        const p = path + ".schedule[" + index + "]";
        if (!object(entry)) { issues.push(issue("npcs-schedule-entry", p + " must be a mapping.")); return; }
        keys(entry, ["start-tick", "world", "x", "y", "z", "yaw", "pitch"], p, issues);
        if (!integer(entry["start-tick"], 0, 23999)) issues.push(issue("npcs-schedule-tick", p + ".start-tick must be a whole number from 0 to 23,999."));
        else if (ticks.has(entry["start-tick"] as number)) issues.push(issue("npcs-schedule-duplicate-tick", p + " duplicates another schedule start-tick."));
        else ticks.add(entry["start-tick"] as number);
        if (!text(entry.world) || !["x","y","z"].every(key => finite(entry[key]))) issues.push(issue("npcs-schedule-location", p + " requires a world and finite x, y, and z coordinates."));
        for (const key of ["yaw","pitch"]) if (entry[key] !== undefined && !finite(entry[key])) issues.push(issue("npcs-schedule-angle", p + "." + key + " must be finite."));
      });
    }
    const dialogue = raw.dialogue;
    if (!object(dialogue)) { issues.push(issue("npcs-dialogue", path + ".dialogue must define start and nodes.")); continue; }
    keys(dialogue, ["start", "nodes"], path + ".dialogue", issues);
    if (!object(dialogue.nodes)) { issues.push(issue("npcs-dialogue-nodes", path + ".dialogue.nodes must be a mapping.")); continue; }
    const nodes = dialogue.nodes;
    if (!text(dialogue.start) || !Object.prototype.hasOwnProperty.call(nodes, dialogue.start)) issues.push(issue("npcs-dialogue-start", path + ".dialogue.start must reference an existing dialogue node."));
    for (const [nodeId, node] of Object.entries(nodes)) {
      const nodePath = path + ".dialogue.nodes." + nodeId;
      if (!idPattern.test(nodeId)) issues.push(issue("npcs-node-id", nodePath + " must use a lowercase 2–64 character ID."));
      if (!object(node)) { issues.push(issue("npcs-node-shape", nodePath + " must be a mapping.")); continue; }
      keys(node, ["text", "choices"], nodePath, issues);
      if (typeof node.text !== "string" || node.text.length > 2000) issues.push(issue("npcs-node-text", nodePath + ".text must be text of at most 2,000 characters."));
      const choices = node.choices ?? {};
      if (!object(choices)) { issues.push(issue("npcs-choices", nodePath + ".choices must be a mapping.")); continue; }
      for (const [choiceId, choice] of Object.entries(choices)) {
        const cp = nodePath + ".choices." + choiceId;
        if (!idPattern.test(choiceId)) issues.push(issue("npcs-choice-id", cp + " must use a lowercase 2–64 character ID."));
        if (!object(choice)) { issues.push(issue("npcs-choice-shape", cp + " must be a mapping.")); continue; }
        keys(choice, ["text", "next", "requires", "reputation", "remember", "service"], cp, issues);
        if (typeof choice.text !== "string" || !choice.text.trim() || choice.text.length > 200) issues.push(issue("npcs-choice-text", cp + ".text must be nonblank text of at most 200 characters."));
        if (choice.next !== undefined && choice.next !== null && (!text(choice.next) || !Object.prototype.hasOwnProperty.call(nodes, choice.next))) issues.push(issue("npcs-choice-next", cp + ".next must reference an existing dialogue node."));
        if (choice.requires !== undefined) {
          if (!object(choice.requires)) issues.push(issue("npcs-choice-requires", cp + ".requires must be a mapping."));
          else {
            keys(choice.requires, ["reputation-track", "minimum-reputation", "memory-key", "memory-value"], cp + ".requires", issues);
            const track = choice.requires["reputation-track"];
            if (track !== undefined && (!text(track) || !trackIds.has(track))) issues.push(issue("npcs-choice-track-ref", cp + ".requires.reputation-track must reference a configured reputation track."));
            if (choice.requires["minimum-reputation"] !== undefined && !integer(choice.requires["minimum-reputation"], -10000, 10000)) issues.push(issue("npcs-choice-minimum", cp + ".requires.minimum-reputation must be a whole number from -10,000 to 10,000."));
            if ((choice.requires["memory-key"] === undefined) !== (choice.requires["memory-value"] === undefined)) issues.push(issue("npcs-choice-memory-requirement", cp + ".requires must provide both memory-key and memory-value."));
          }
        }
        if (choice.reputation !== undefined) {
          if (!object(choice.reputation)) issues.push(issue("npcs-choice-reputation", cp + ".reputation must be a mapping."));
          else {
            keys(choice.reputation, ["track", "change"], cp + ".reputation", issues);
            if (!text(choice.reputation.track) || !trackIds.has(choice.reputation.track)) issues.push(issue("npcs-choice-reputation-track", cp + ".reputation.track must reference a configured reputation track."));
            if (choice.reputation.change !== undefined && !integer(choice.reputation.change, -20000, 20000)) issues.push(issue("npcs-choice-reputation-change", cp + ".reputation.change must be a whole number from -20,000 to 20,000."));
          }
        }
        if (choice.remember !== undefined) {
          if (!object(choice.remember)) issues.push(issue("npcs-choice-remember", cp + ".remember must be a mapping."));
          else {
            keys(choice.remember, ["key", "value"], cp + ".remember", issues);
            if (!text(choice.remember.key) || choice.remember.key.length > 64 || !text(choice.remember.value) || choice.remember.value.length > 256) issues.push(issue("npcs-choice-remember-values", cp + ".remember requires a key up to 64 characters and a value up to 256 characters."));
          }
        }
        if (choice.service !== undefined) {
          if (!object(choice.service)) issues.push(issue("npcs-choice-service", cp + ".service must be a mapping."));
          else {
            keys(choice.service, ["type", "id"], cp + ".service", issues);
            if (!["SHOP","CRAFTING","TRAINING","QUEST","CUSTOM"].includes(String(choice.service.type ?? "").toUpperCase()) || !text(choice.service.id)) issues.push(issue("npcs-choice-service-values", cp + ".service requires type SHOP, CRAFTING, TRAINING, QUEST, or CUSTOM and a nonblank id."));
          }
        }
      }
    }
  }
  return issues;
}
