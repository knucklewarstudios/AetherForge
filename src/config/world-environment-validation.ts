import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";
type Mapping = Record<string, unknown>;
function mapping(value: unknown): value is Mapping { return value !== null && typeof value === "object" && !Array.isArray(value); }
function finite(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }
function integer(value: unknown, min: number, max: number): boolean { return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max; }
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
function issue(code: string, message: string): ValidationIssue { return { severity: "error", code, section: "world-environment", message }; }
const RULE_KEYS = ["persistent-building", "day-night-cycle", "weather-cycle"];
function validateRules(value: unknown, path: string, issues: ValidationIssue[]): void {
  if (!mapping(value)) { issues.push(issue("world-environment-rules", path + " must be a mapping.")); return; }
  for (const key of Object.keys(value)) if (!RULE_KEYS.includes(key)) issues.push(issue("world-environment-unknown-key", path + "." + key + " is not supported by Aetheriam."));
  for (const key of RULE_KEYS) if (value[key] !== undefined && typeof value[key] !== "boolean") issues.push(issue("world-environment-boolean", path + "." + key + " must be true or false."));
}
export function validateWorldEnvironmentConfiguration(content: string): ValidationIssue[] {
  const doc = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (doc.errors.length || !isMap(doc.contents)) return [];
  const roots = doc.contents.items.filter(pair => isScalar(pair.key) && String(pair.key.value) === "world-environment");
  if (roots.length > 1) return [issue("world-environment-duplicate-root", "The world-environment mapping appears more than once. Resolve duplicate roots manually before editing.")];
  if (!roots.length) return [];
  const duplicateKeys: string[] = [];
  duplicates(roots[0]?.value, "world-environment", duplicateKeys);
  if (duplicateKeys.length) return [issue("world-environment-duplicate-nested", "Duplicate YAML mapping key(s): " + [...new Set(duplicateKeys)].join(", ") + ". Resolve duplicates manually before editing.")];
  const raw = roots[0]?.value?.toJSON?.() as unknown;
  if (!mapping(raw)) return [issue("world-environment-root", "world-environment must be a mapping.")];
  const issues: ValidationIssue[] = [];
  for (const key of Object.keys(raw)) if (!["defaults", "worlds", "season-length-days", "hazards"].includes(key)) issues.push(issue("world-environment-unknown-key", "world-environment." + key + " is not supported by Aetheriam."));
  if (raw.defaults !== undefined) validateRules(raw.defaults, "world-environment.defaults", issues);
  if (raw.worlds !== undefined) {
    if (!mapping(raw.worlds)) issues.push(issue("world-environment-worlds", "world-environment.worlds must be a mapping."));
    else for (const [name, rules] of Object.entries(raw.worlds)) {
      if (!name.trim() || name.length > 64) issues.push(issue("world-environment-world-name", "World names must contain 1–64 characters."));
      validateRules(rules, "world-environment.worlds." + name, issues);
    }
  }
  if (raw["season-length-days"] !== undefined && !integer(raw["season-length-days"], 1, 365))
    issues.push(issue("world-environment-season-length", "world-environment.season-length-days must be a whole number from 1 to 365."));
  if (raw.hazards !== undefined) {
    if (!mapping(raw.hazards)) issues.push(issue("world-environment-hazards", "world-environment.hazards must be a mapping."));
    else for (const [id, hazard] of Object.entries(raw.hazards)) {
      const path = "world-environment.hazards." + id;
      if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)) issues.push(issue("world-environment-hazard-id", path + " must use a 2–64 character lowercase ID containing letters, numbers, underscores, or hyphens."));
      if (!mapping(hazard)) { issues.push(issue("world-environment-hazard", path + " must be a mapping.")); continue; }
      for (const key of Object.keys(hazard)) if (!["world", "bounds", "damage", "interval-ticks"].includes(key)) issues.push(issue("world-environment-unknown-key", path + "." + key + " is not supported by Aetheriam."));
      if (typeof hazard.world !== "string" || !hazard.world.trim()) issues.push(issue("world-environment-hazard-world", path + ".world must be a non-empty world name."));
      if (!finite(hazard.damage) || hazard.damage <= 0 || hazard.damage > 1000) issues.push(issue("world-environment-hazard-damage", path + ".damage must be a finite number greater than 0 and at most 1000."));
      if (!integer(hazard["interval-ticks"], 20, 1000000)) issues.push(issue("world-environment-hazard-interval", path + ".interval-ticks must be a whole number from 20 to 1,000,000 ticks."));
      if (!mapping(hazard.bounds)) issues.push(issue("world-environment-hazard-bounds", path + ".bounds must be a mapping."));
      else {
        const bounds = hazard.bounds;
        const keys = ["min-x", "max-x", "min-y", "max-y", "min-z", "max-z"];
        for (const key of Object.keys(bounds)) if (!keys.includes(key)) issues.push(issue("world-environment-unknown-key", path + ".bounds." + key + " is not supported by Aetheriam."));
        for (const key of keys) if (!integer(bounds[key], -2147483648, 2147483647)) issues.push(issue("world-environment-hazard-coordinate", path + ".bounds." + key + " must be a 32-bit whole number."));
        for (const axis of ["x", "y", "z"]) {
          const min = bounds["min-" + axis], max = bounds["max-" + axis];
          if (typeof min === "number" && typeof max === "number" && integer(min, -2147483648, 2147483647) && integer(max, -2147483648, 2147483647) && min > max)
            issues.push(issue("world-environment-hazard-order", path + ".bounds min-" + axis + " must not exceed max-" + axis + "."));
        }
      }
    }
  }
  return issues;
}
