import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const mountKeys = new Set(["name", "type", "entity-type", "speed", "storage-slots"]);
const cosmeticKeys = new Set(["name", "particle", "required-ride-ticks", "mounts"]);
const acquisitionKeys = new Set(["quest-rewards", "region-rewards", "recipe-rewards", "vendor-offers"]);
const restrictionKeys = new Set(["combat-lockout-seconds", "block-in-dungeons", "blocked-worlds", "blocked-regions"]);
const entities = new Set(["HORSE", "PHANTOM"]);
function object(value: unknown): value is Mapping { return value !== null && typeof value === "object" && !Array.isArray(value); }
function issue(code: string, message: string): ValidationIssue { return { severity: "error", code, section: "mounts", message }; }
function duplicates(node: unknown, path: string, found: string[]): void {
  if (isMap(node)) {
    const seen = new Set<string>();
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : "";
      if (key && seen.has(key)) found.push(path ? path + "." + key : key);
      if (key) seen.add(key);
      duplicates(pair.value, path && key ? path + "." + key : key || path, found);
    }
  } else if (isSeq(node)) node.items.forEach((value, index) => duplicates(value, path + "[" + index + "]", found));
}
function keys(value: Mapping, allowed: Set<string>, path: string, out: ValidationIssue[]) {
  for (const key of Object.keys(value)) if (!allowed.has(key)) out.push(issue("mounts-unknown-key", path + "." + key + " is not accepted by Aetheriam's mount configuration loader."));
}
function validId(id: string, path: string, out: ValidationIssue[]) {
  if (!idPattern.test(id)) out.push(issue("mounts-id", path + " must be a lowercase ID of 2–64 characters."));
}
function text(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
function integer(value: unknown, min: number, max: number): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max; }

export function validateMountConfiguration(content: string): ValidationIssue[] {
  const doc = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (doc.errors.length || !isMap(doc.contents)) return [];
  const roots = doc.contents.items.filter(pair => isScalar(pair.key) && String(pair.key.value) === "mounts");
  if (roots.length > 1) return [issue("mounts-duplicate-root", "The mounts mapping appears more than once. Resolve duplicate roots manually before editing.")];
  if (!roots.length) return [];
  const duplicatePaths: string[] = [];
  duplicates(roots[0]!.value, "mounts", duplicatePaths);
  if (duplicatePaths.length) return [issue("mounts-duplicate-nested", "Duplicate YAML mappings inside mounts: " + [...new Set(duplicatePaths)].join(", ") + ". Resolve them manually before editing.")];
  if (!isMap(roots[0]!.value)) return [issue("mounts-root", "mounts must be a mapping.")];
  const raw = roots[0]!.value.toJSON() as unknown;
  if (!object(raw)) return [];
  const out: ValidationIssue[] = [];
  keys(raw, new Set(["definitions", "cosmetics", "acquisition", "restrictions"]), "mounts", out);

  const definitions = raw.definitions ?? {};
  if (!object(definitions)) out.push(issue("mounts-definitions", "mounts.definitions must be a mapping."));
  const mountIds = new Set(Object.keys(object(definitions) ? definitions : {}));
  for (const [id, value] of Object.entries(object(definitions) ? definitions : {})) {
    const path = "mounts.definitions." + id;
    validId(id, path, out);
    if (!object(value)) { out.push(issue("mounts-definition-shape", path + " must be a mapping.")); continue; }
    keys(value, mountKeys, path, out);
    if (!text(value.name) || value.name.trim().length > 48) out.push(issue("mounts-name", path + ".name must contain 1–48 characters."));
    const type = String(value.type ?? "GROUND").toUpperCase();
    if (!["GROUND", "FLYING"].includes(type)) out.push(issue("mounts-type", path + ".type must be GROUND or FLYING."));
    const entity = String(value["entity-type"] ?? "HORSE").toUpperCase();
    if (!entities.has(entity)) out.push(issue("mounts-entity", path + ".entity-type must be HORSE or PHANTOM; Bukkit validates the actual entity enum at startup."));
    if (type === "GROUND" && entity !== "HORSE") out.push(issue("mounts-ground-entity", path + " is GROUND and currently requires entity-type HORSE."));
    if (type === "FLYING" && entity !== "PHANTOM") out.push(issue("mounts-flying-entity", path + " is FLYING and currently requires entity-type PHANTOM."));
    const speed = value.speed ?? 0.35;
    if (typeof speed !== "number" || !Number.isFinite(speed) || speed <= 0 || speed > 1.25) out.push(issue("mounts-speed", path + ".speed must be greater than 0 and at most 1.25."));
    const slots = value["storage-slots"] ?? 9;
    if (!integer(slots, 9, 54) || slots % 9 !== 0) out.push(issue("mounts-storage", path + ".storage-slots must be 9, 18, 27, 36, 45, or 54."));
  }

  const cosmetics = raw.cosmetics ?? {};
  if (!object(cosmetics)) out.push(issue("mounts-cosmetics", "mounts.cosmetics must be a mapping."));
  for (const [id, value] of Object.entries(object(cosmetics) ? cosmetics : {})) {
    const path = "mounts.cosmetics." + id;
    validId(id, path, out);
    if (!object(value)) { out.push(issue("mounts-cosmetic-shape", path + " must be a mapping.")); continue; }
    keys(value, cosmeticKeys, path, out);
    if (!text(value.name) || value.name.trim().length > 48) out.push(issue("mounts-cosmetic-name", path + ".name must contain 1–48 characters."));
    if (value.particle !== undefined && value.particle !== null && value.particle !== "" && !text(value.particle)) out.push(issue("mounts-particle", path + ".particle must be a Bukkit particle name or omitted."));
    if (!integer(value["required-ride-ticks"] ?? 0, 0, 100_000_000)) out.push(issue("mounts-cosmetic-ticks", path + ".required-ride-ticks must be a whole number from 0 to 100,000,000."));
    const compatible = value.mounts;
    if (!Array.isArray(compatible) || compatible.length === 0 || !compatible.every(text)) out.push(issue("mounts-cosmetic-mounts", path + ".mounts must list at least one mount ID."));
    else for (const mount of compatible) if (!mountIds.has(mount)) out.push(issue("mounts-cosmetic-reference", path + ".mounts references unknown mount " + mount + "."));
  }

  const acquisition = raw.acquisition ?? {};
  if (!object(acquisition)) out.push(issue("mounts-acquisition", "mounts.acquisition must be a mapping."));
  else {
    keys(acquisition, acquisitionKeys, "mounts.acquisition", out);
    for (const key of ["quest-rewards", "region-rewards", "recipe-rewards"]) {
      const map = acquisition[key] ?? {};
      if (!object(map)) { out.push(issue("mounts-reward-map", "mounts.acquisition." + key + " must be a mapping.")); continue; }
      for (const [source, mount] of Object.entries(map)) {
        validId(source, "mounts.acquisition." + key + "." + source, out);
        if (!text(mount) || !mountIds.has(mount)) out.push(issue("mounts-reward-reference", "Mount reward " + source + " in " + key + " must reference a configured mount ID."));
      }
    }
    const vendors = acquisition["vendor-offers"] ?? {};
    if (!object(vendors)) out.push(issue("mounts-vendors", "mounts.acquisition.vendor-offers must be a mapping."));
    else for (const [vendor, offers] of Object.entries(vendors)) {
      validId(vendor, "mounts.acquisition.vendor-offers." + vendor, out);
      if (!object(offers)) { out.push(issue("mounts-vendor-shape", "Vendor offers for " + vendor + " must be a mapping.")); continue; }
      for (const [mount, price] of Object.entries(offers)) if (!mountIds.has(mount) || !integer(price, 1, 1_000_000_000)) out.push(issue("mounts-vendor-offer", "Vendor offer " + vendor + "/" + mount + " must reference a configured mount and have a whole-number price from 1 to 1,000,000,000."));
    }
  }

  const restrictions = raw.restrictions ?? {};
  if (!object(restrictions)) out.push(issue("mounts-restrictions", "mounts.restrictions must be a mapping."));
  else {
    keys(restrictions, restrictionKeys, "mounts.restrictions", out);
    if (!integer(restrictions["combat-lockout-seconds"] ?? 10, 0, 3600)) out.push(issue("mounts-lockout", "combat-lockout-seconds must be a whole number from 0 to 3600."));
    if (restrictions["block-in-dungeons"] !== undefined && typeof restrictions["block-in-dungeons"] !== "boolean") out.push(issue("mounts-dungeon-policy", "block-in-dungeons must be true or false."));
    for (const key of ["blocked-worlds", "blocked-regions"]) if (restrictions[key] !== undefined && (!Array.isArray(restrictions[key]) || !restrictions[key].every(text))) out.push(issue("mounts-restriction-list", key + " must be a list of non-empty strings."));
  }
  return out;
}
