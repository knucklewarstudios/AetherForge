import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const idPattern = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const resourceKeys = new Set(["world","x","y","z","material","depleted-material","drop-material","drop-amount","recovery-seconds","region"]);
const puzzleKeys = new Set(["steps","reward-material","reward-amount"]);
const wildlifeKeys = new Set(["region","entity-types","radius","impulse","cooldown-seconds"]);
const populationKeys = new Set(["region","entity-type","spawn-medium","maximum-population","respawn-seconds","minimum-group","maximum-group","activation-radius","minimum-player-distance","biomes","minimum-light","maximum-light","rare-spawn-chance","rare-minimum-pressure","rare-time-start","rare-time-end","rare-weather","pressure-per-kill","pressure-recovery-per-spawn","maximum-respawn-delay-multiplier","harvest-drop","harvest-drop-amount","rare-harvest-drop","rare-harvest-drop-amount"]);

function mapping(value: unknown): value is Mapping { return value !== null && typeof value === "object" && !Array.isArray(value); }
function integer(value: unknown, min: number, max: number): boolean { return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max; }
function finite(value: unknown, min: number, max: number, exclusiveMin = false): boolean {
  return typeof value === "number" && Number.isFinite(value) && (exclusiveMin ? value > min : value >= min) && value <= max;
}
function text(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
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
function recordEntries(value: unknown): Array<[string, unknown]> { return mapping(value) ? Object.entries(value) : []; }
function keysAllowed(raw: Mapping, allowed: Set<string>, path: string, issues: ValidationIssue[]): void {
  for (const key of Object.keys(raw)) if (!allowed.has(key)) issues.push({ severity: "error", code: "ecology-unknown-key", section: "environmental-ecology", message: path + "." + key + " is not accepted by the current Aetheriam configuration loader." });
}
function numberField(raw: Mapping, key: string, fallback: number): unknown { return raw[key] ?? fallback; }
function stringList(value: unknown): value is string[] { return Array.isArray(value) && value.every((item) => text(item)); }
function checkId(id: string, path: string, issues: ValidationIssue[]): void {
  if (!idPattern.test(id)) issues.push({ severity: "error", code: "ecology-id", section: "environmental-ecology", message: path + " must be a lowercase ID of 1–64 characters using letters, numbers, dots, underscores, or hyphens." });
}
function checkMaterial(value: unknown, path: string, issues: ValidationIssue[], required = true): void {
  if (value === undefined && !required) return;
  if (!text(value)) issues.push({ severity: "error", code: "ecology-material", section: "environmental-ecology", message: path + " must be a nonblank Bukkit material name. The server validates the material enum and whether it is a block or item." });
}

export function validateEnvironmentalEcologyConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0 || !isMap(document.contents)) return [];
  const issues: ValidationIssue[] = [];
  const roots = document.contents.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === "environmental-ecology");
  if (roots.length > 1) {
    issues.push({ severity: "error", code: "ecology-duplicate-root", section: "environmental-ecology", message: "The environmental-ecology mapping appears more than once. Both mappings are preserved; resolve the duplicate manually before editing." });
    return issues;
  }
  if (roots.length === 0) return issues;
  const duplicatePaths: string[] = [];
  duplicates(roots[0]?.value, "environmental-ecology", duplicatePaths);
  if (duplicatePaths.length) {
    issues.push({ severity: "error", code: "ecology-duplicate-nested", section: "environmental-ecology", message: "Duplicate YAML mapping key(s) inside environmental-ecology: " + [...new Set(duplicatePaths)].join(", ") + ". The editor is locked until these are resolved manually." });
    return issues;
  }
  if (!isMap(roots[0]?.value)) {
    issues.push({ severity: "error", code: "ecology-root", section: "environmental-ecology", message: "environmental-ecology must be a mapping." });
    return issues;
  }
  const ecology = roots[0]!.value.toJSON() as unknown;
  if (!mapping(ecology)) return issues;
  keysAllowed(ecology, new Set(["resources","puzzles","wildlife-reactions","populations"]), "environmental-ecology", issues);
  const full = document.toJSON() as unknown;
  const exploration = mapping(full) && mapping(full.exploration) ? full.exploration : {};
  const regions = mapping(exploration.regions) ? exploration.regions : {};
  const regionIds = new Set(Object.keys(regions));

  const resources = ecology.resources ?? {};
  if (!mapping(resources)) issues.push({ severity: "error", code: "ecology-resources-shape", section: "environmental-ecology", message: "environmental-ecology.resources must be a mapping." });
  const resourceIds = new Set<string>(), positions = new Set<string>();
  for (const [id, value] of recordEntries(resources)) {
    const path = "environmental-ecology.resources." + id; checkId(id, path, issues);
    if (resourceIds.has(id)) issues.push({ severity: "error", code: "ecology-resource-duplicate", section: "environmental-ecology", message: path + " is duplicated." });
    resourceIds.add(id);
    if (!mapping(value)) { issues.push({ severity: "error", code: "ecology-resource-shape", section: "environmental-ecology", message: path + " must be a mapping." }); continue; }
    keysAllowed(value, resourceKeys, path, issues);
    if (!text(value.world)) issues.push({ severity: "error", code: "ecology-resource-world", section: "environmental-ecology", message: path + ".world must be nonblank." });
    for (const key of ["x","y","z"]) if (!integer(value[key], -30_000_000, 30_000_000)) issues.push({ severity: "error", code: "ecology-resource-coordinate", section: "environmental-ecology", message: path + "." + key + " must be a whole block coordinate." });
    checkMaterial(value.material, path + ".material", issues);
    checkMaterial(value["depleted-material"] ?? "AIR", path + ".depleted-material", issues);
    if (text(value.material) && text(value["depleted-material"] ?? "AIR") && value.material.toUpperCase() === String(value["depleted-material"] ?? "AIR").toUpperCase()) issues.push({ severity: "error", code: "ecology-resource-depleted-same", section: "environmental-ecology", message: path + ".depleted-material must differ from the source material." });
    checkMaterial(value["drop-material"], path + ".drop-material", issues);
    const amount = numberField(value, "drop-amount", 1), recovery = numberField(value, "recovery-seconds", 3600);
    if (!integer(amount, 1, 64)) issues.push({ severity: "error", code: "ecology-resource-drop-amount", section: "environmental-ecology", message: path + ".drop-amount must be an integer from 1 to 64." });
    if (!integer(recovery, 1, 31_536_000)) issues.push({ severity: "error", code: "ecology-resource-recovery", section: "environmental-ecology", message: path + ".recovery-seconds must be an integer from 1 to 31,536,000." });
    if (value.region !== undefined && value.region !== "" && (!text(value.region) || !regionIds.has(value.region))) issues.push({ severity: "error", code: "ecology-resource-region", section: "environmental-ecology", message: path + ".region must reference an existing exploration region when supplied." });
    if (["x","y","z"].every((key) => integer(value[key], -30_000_000, 30_000_000)) && text(value.world)) {
      const position = [value.world, value.x, value.y, value.z].join(",");
      if (positions.has(position)) issues.push({ severity: "error", code: "ecology-resource-position-duplicate", section: "environmental-ecology", message: path + " shares a block position with another resource node." });
      positions.add(position);
    }
  }

  const puzzles = ecology.puzzles ?? {};
  if (!mapping(puzzles)) issues.push({ severity: "error", code: "ecology-puzzles-shape", section: "environmental-ecology", message: "environmental-ecology.puzzles must be a mapping." });
  const puzzlePositions = new Set<string>();
  for (const [id, value] of recordEntries(puzzles)) {
    const path = "environmental-ecology.puzzles." + id; checkId(id, path, issues);
    if (!mapping(value)) { issues.push({ severity: "error", code: "ecology-puzzle-shape", section: "environmental-ecology", message: path + " must be a mapping." }); continue; }
    keysAllowed(value, puzzleKeys, path, issues);
    if (!stringList(value.steps) || value.steps.length < 2 || value.steps.length > 32) {
      issues.push({ severity: "error", code: "ecology-puzzle-steps", section: "environmental-ecology", message: path + ".steps must be an ordered list of 2–32 strings encoded as world,x,y,z." });
    } else for (const encoded of value.steps) {
      const parts = encoded.split(",");
      if (parts.length !== 4 || !parts[0]?.trim() || parts.slice(1).some((part) => !/^-?\d+$/.test(part.trim()))) {
        issues.push({ severity: "error", code: "ecology-puzzle-step-format", section: "environmental-ecology", message: path + ".steps entries must use world,x,y,z with whole-number coordinates." });
      } else {
        const position = [parts[0].trim(), ...parts.slice(1).map((part) => String(Number(part.trim())))].join(",");
        if (puzzlePositions.has(position)) issues.push({ severity: "error", code: "ecology-puzzle-position-duplicate", section: "environmental-ecology", message: path + " reuses a block position already assigned to another puzzle step." });
        puzzlePositions.add(position);
      }
    }
    checkMaterial(value["reward-material"], path + ".reward-material", issues);
    if (!integer(numberField(value, "reward-amount", 1), 1, 64)) issues.push({ severity: "error", code: "ecology-puzzle-reward-amount", section: "environmental-ecology", message: path + ".reward-amount must be an integer from 1 to 64." });
  }

  const wildlife = ecology["wildlife-reactions"] ?? {};
  if (!mapping(wildlife)) issues.push({ severity: "error", code: "ecology-wildlife-shape", section: "environmental-ecology", message: "environmental-ecology.wildlife-reactions must be a mapping." });
  for (const [id, value] of recordEntries(wildlife)) {
    const path = "environmental-ecology.wildlife-reactions." + id; checkId(id, path, issues);
    if (!mapping(value)) { issues.push({ severity: "error", code: "ecology-wildlife-entry-shape", section: "environmental-ecology", message: path + " must be a mapping." }); continue; }
    keysAllowed(value, wildlifeKeys, path, issues);
    if (!text(value.region) || !regionIds.has(value.region)) issues.push({ severity: "error", code: "ecology-wildlife-region", section: "environmental-ecology", message: path + ".region must reference an existing exploration region." });
    if (!stringList(value["entity-types"]) || value["entity-types"].length < 1 || value["entity-types"].some((type) => type.toUpperCase() === "PLAYER")) issues.push({ severity: "error", code: "ecology-wildlife-entities", section: "environmental-ecology", message: path + ".entity-types must be a nonempty list of entity type names and cannot include PLAYER. Aetheriam validates enum names at load time." });
    if (!finite(numberField(value, "radius", 8), 0, 128, true)) issues.push({ severity: "error", code: "ecology-wildlife-radius", section: "environmental-ecology", message: path + ".radius must be greater than 0 and no more than 128." });
    if (!finite(numberField(value, "impulse", 0.65), 0, 3, true)) issues.push({ severity: "error", code: "ecology-wildlife-impulse", section: "environmental-ecology", message: path + ".impulse must be greater than 0 and no more than 3." });
    if (!integer(numberField(value, "cooldown-seconds", 30), 1, 86400)) issues.push({ severity: "error", code: "ecology-wildlife-cooldown", section: "environmental-ecology", message: path + ".cooldown-seconds must be an integer from 1 to 86,400." });
  }

  const populations = ecology.populations ?? {};
  if (!mapping(populations)) issues.push({ severity: "error", code: "ecology-populations-shape", section: "environmental-ecology", message: "environmental-ecology.populations must be a mapping." });
  for (const [id, value] of recordEntries(populations)) {
    const path = "environmental-ecology.populations." + id; checkId(id, path, issues);
    if (!mapping(value)) { issues.push({ severity: "error", code: "ecology-population-entry-shape", section: "environmental-ecology", message: path + " must be a mapping." }); continue; }
    keysAllowed(value, populationKeys, path, issues);
    const regionId = typeof value.region === "string" ? value.region.toLowerCase() : "";
    const region = recordEntries(regions).find(([key]) => key.toLowerCase() === regionId)?.[1];
    if (!regionId || !mapping(region) || !mapping(region.bounds)) issues.push({ severity: "error", code: "ecology-population-region", section: "environmental-ecology", message: path + ".region must reference an exploration region with configured bounds." });
    if (!text(value["entity-type"]) || String(value["entity-type"]).toUpperCase() === "PLAYER") issues.push({ severity: "error", code: "ecology-population-entity", section: "environmental-ecology", message: path + ".entity-type must be a Bukkit spawnable mob type and cannot be PLAYER. The server validates the entity enum and mob capability." });
    const medium = String(value["spawn-medium"] ?? "LAND").toUpperCase();
    if (!["LAND","WATER"].includes(medium)) issues.push({ severity: "error", code: "ecology-population-medium", section: "environmental-ecology", message: path + ".spawn-medium must be LAND or WATER." });
    const ranged: Array<[string, number, number, number]> = [
      ["maximum-population",1,500,12],["respawn-seconds",10,31536000,300],["minimum-group",1,16,1],["maximum-group",1,16,2],
      ["minimum-light",0,15,0],["maximum-light",0,15,15],["rare-time-start",0,23999,13000],["rare-time-end",0,23999,23000],
      ["harvest-drop-amount",1,64,1],["rare-harvest-drop-amount",1,64,1]
    ];
    for (const [key,min,max,fallback] of ranged) if (!integer(numberField(value,key,fallback),min,max)) issues.push({ severity: "error", code: "ecology-population-number", section: "environmental-ecology", message: path + "." + key + " must be an integer from " + min + " to " + max + "." });
    const minGroup = numberField(value,"minimum-group",1), maxGroup = numberField(value,"maximum-group",2);
    if (typeof minGroup === "number" && typeof maxGroup === "number" && integer(minGroup,1,16) && integer(maxGroup,1,16) && maxGroup < minGroup) issues.push({ severity: "error", code: "ecology-population-group-order", section: "environmental-ecology", message: path + ".maximum-group cannot be lower than minimum-group." });
    const minLight = numberField(value,"minimum-light",0), maxLight = numberField(value,"maximum-light",15);
    if (typeof minLight === "number" && typeof maxLight === "number" && integer(minLight,0,15) && integer(maxLight,0,15) && maxLight < minLight) issues.push({ severity: "error", code: "ecology-population-light-order", section: "environmental-ecology", message: path + ".maximum-light cannot be lower than minimum-light." });
    if (!finite(numberField(value,"activation-radius",64),24,128)) issues.push({ severity: "error", code: "ecology-population-radius", section: "environmental-ecology", message: path + ".activation-radius must be from 24 to 128." });
    if (!finite(numberField(value,"minimum-player-distance",20),8,128,true) || Number(numberField(value,"minimum-player-distance",20)) >= Number(numberField(value,"activation-radius",64))) issues.push({ severity: "error", code: "ecology-population-player-distance", section: "environmental-ecology", message: path + ".minimum-player-distance must be at least 8 and lower than activation-radius." });
    if (value.biomes !== undefined && !stringList(value.biomes)) issues.push({ severity: "error", code: "ecology-population-biomes", section: "environmental-ecology", message: path + ".biomes must be a list of Bukkit biome names." });
    for (const [key,fallback] of [["rare-spawn-chance",0.01],["rare-minimum-pressure",0.25],["pressure-per-kill",0.05],["pressure-recovery-per-spawn",0.02]] as Array<[string,number]>) if (!finite(numberField(value,key,fallback),0,1)) issues.push({ severity: "error", code: "ecology-population-fraction", section: "environmental-ecology", message: path + "." + key + " must be a finite fraction from 0 to 1." });
    if (!finite(numberField(value,"maximum-respawn-delay-multiplier",4),1,20)) issues.push({ severity: "error", code: "ecology-population-delay", section: "environmental-ecology", message: path + ".maximum-respawn-delay-multiplier must be from 1 to 20." });
    if (!["ANY","CLEAR","RAIN","THUNDER"].includes(String(value["rare-weather"] ?? "ANY").toUpperCase())) issues.push({ severity: "error", code: "ecology-population-weather", section: "environmental-ecology", message: path + ".rare-weather must be ANY, CLEAR, RAIN, or THUNDER." });
    checkMaterial(value["harvest-drop"], path + ".harvest-drop", issues, false);
    checkMaterial(value["rare-harvest-drop"], path + ".rare-harvest-drop", issues, false);
    if (value["harvest-drop"] === undefined && numberField(value,"harvest-drop-amount",1) !== 1) issues.push({ severity: "error", code: "ecology-population-drop-amount", section: "environmental-ecology", message: path + ".harvest-drop-amount must remain 1 when harvest-drop is not configured." });
    if (value["rare-harvest-drop"] === undefined && numberField(value,"rare-harvest-drop-amount",1) !== 1) issues.push({ severity: "error", code: "ecology-population-rare-drop-amount", section: "environmental-ecology", message: path + ".rare-harvest-drop-amount must remain 1 when rare-harvest-drop is not configured." });
  }
  return issues;
}
