import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const currencyPattern = /^[a-z0-9][a-z0-9_-]{1,31}$/;

function mapping(value: unknown): value is Mapping {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function finite(value: unknown, min: number, max: number, exclusiveMin = false): boolean {
  return typeof value === "number" && Number.isFinite(value)
    && (exclusiveMin ? value > min : value >= min) && value <= max;
}
function duplicates(node: unknown, path: string, found: string[]): void {
  if (isMap(node)) {
    const seen = new Set<string>();
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : "";
      if (key && seen.has(key)) found.push(path ? path + "." + key : key);
      if (key) seen.add(key);
      duplicates(pair.value, path && key ? path + "." + key : key || path, found);
    }
  } else if (isSeq(node)) {
    node.items.forEach((item, index) => duplicates(item, path + "[" + index + "]", found));
  }
}

export function validateWorldExplorationConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0 || !isMap(document.contents)) return [];
  const issues: ValidationIssue[] = [];
  const roots = document.contents.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === "exploration");
  if (roots.length > 1) {
    issues.push({ severity: "error", code: "exploration-duplicate-root", section: "exploration", message: "The top-level exploration mapping appears more than once. Both mappings are preserved; resolve the duplicate manually before editing." });
    return issues;
  }
  if (roots.length === 0) return issues;
  const duplicatePaths: string[] = [];
  duplicates(roots[0]?.value, "exploration", duplicatePaths);
  if (duplicatePaths.length > 0) {
    issues.push({ severity: "error", code: "exploration-duplicate-nested", section: "exploration", message: "Duplicate YAML mapping key(s) inside exploration: " + [...new Set(duplicatePaths)].join(", ") + ". The editor is locked until these are resolved manually." });
    return issues;
  }
  const exploration = roots[0]?.value;
  if (!isMap(exploration)) {
    issues.push({ severity: "error", code: "exploration-root", section: "exploration", message: "exploration must be a mapping." });
    return issues;
  }
  const regionPairs = exploration.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === "regions");
  if (regionPairs.length === 0) return issues;
  const regionNode = regionPairs[0]?.value;
  if (!isMap(regionNode)) {
    issues.push({ severity: "error", code: "exploration-regions", section: "exploration", message: "exploration.regions must be a mapping of region IDs to definitions." });
    return issues;
  }
  const ids = new Set<string>();
  for (const pair of regionNode.items) {
    if (!isScalar(pair.key)) continue;
    const id = String(pair.key.value);
    const path = "exploration.regions." + id;
    if (!idPattern.test(id)) issues.push({ severity: "error", code: "exploration-region-id", section: "exploration", message: path + " must use a 2–64 character lowercase ID containing letters, numbers, underscores, or hyphens." });
    if (ids.has(id)) issues.push({ severity: "error", code: "exploration-region-duplicate", section: "exploration", message: path + " is defined more than once." });
    ids.add(id);
    if (!isMap(pair.value)) {
      issues.push({ severity: "error", code: "exploration-region-shape", section: "exploration", message: path + " must be a mapping." });
      continue;
    }
    const value = pair.value.toJSON() as unknown;
    if (!mapping(value)) continue;
    const name = value.name ?? id;
    const world = value.world ?? "world";
    if (typeof name !== "string" || !name.trim()) issues.push({ severity: "error", code: "exploration-region-name", section: "exploration", message: path + ".name must be nonblank." });
    if (typeof world !== "string" || !world.trim()) issues.push({ severity: "error", code: "exploration-region-world", section: "exploration", message: path + ".world must be nonblank." });
    if (value.description !== undefined && typeof value.description !== "string") issues.push({ severity: "error", code: "exploration-region-description", section: "exploration", message: path + ".description must be text." });
    const bounds = value.bounds;
    if (!mapping(bounds)) {
      issues.push({ severity: "error", code: "exploration-region-bounds", section: "exploration", message: path + ".bounds must define min-x, max-x, min-z, and max-z." });
    } else {
      const boundsMap = bounds as Mapping;
      for (const key of ["min-x", "max-x", "min-z", "max-z"]) if (!integer(boundsMap[key], -30_000_000, 30_000_000)) issues.push({ severity: "error", code: "exploration-region-bound", section: "exploration", message: path + ".bounds." + key + " must be an integer between -30,000,000 and 30,000,000." });
      const minY = boundsMap["min-y"] ?? -64, maxY = boundsMap["max-y"] ?? 320;
      if (!integer(minY, -2048, 2048) || !integer(maxY, -2048, 2048)) issues.push({ severity: "error", code: "exploration-region-y-bound", section: "exploration", message: path + ".bounds min-y and max-y must be integers between -2048 and 2048." });
      if (integer(boundsMap["min-x"], -30_000_000, 30_000_000) && integer(boundsMap["max-x"], -30_000_000, 30_000_000) && Number(boundsMap["min-x"]) > Number(boundsMap["max-x"])) issues.push({ severity: "error", code: "exploration-region-bound-order", section: "exploration", message: path + ".bounds min-x cannot exceed max-x." });
      if (integer(boundsMap["min-z"], -30_000_000, 30_000_000) && integer(boundsMap["max-z"], -30_000_000, 30_000_000) && Number(boundsMap["min-z"]) > Number(boundsMap["max-z"])) issues.push({ severity: "error", code: "exploration-region-bound-order", section: "exploration", message: path + ".bounds min-z cannot exceed max-z." });
      if (integer(minY, -2048, 2048) && integer(maxY, -2048, 2048) && Number(minY) > Number(maxY)) issues.push({ severity: "error", code: "exploration-region-bound-order", section: "exploration", message: path + ".bounds min-y cannot exceed max-y." });
    }
    const level = value["recommended-level"] ?? 1;
    if (!integer(level, 1, 100)) issues.push({ severity: "error", code: "exploration-region-level", section: "exploration", message: path + ".recommended-level must be an integer from 1 to 100. It is guidance only, not an entry requirement." });
    for (const key of ["discovery-xp", "discovery-currency"]) {
      const amount = value[key] ?? 0;
      if (!integer(amount, 0, Number.MAX_SAFE_INTEGER)) issues.push({ severity: "error", code: "exploration-region-reward", section: "exploration", message: path + "." + key + " must be a nonnegative safe integer." });
    }
    const currencyId = value["discovery-currency-id"] ?? "gold";
    if (typeof currencyId !== "string" || !currencyPattern.test(currencyId)) issues.push({ severity: "error", code: "exploration-region-currency", section: "exploration", message: path + ".discovery-currency-id must be a 2–32 character lowercase currency ID." });
    if (value["event-schedule"] !== undefined && typeof value["event-schedule"] !== "string") issues.push({ severity: "error", code: "exploration-region-schedule", section: "exploration", message: path + ".event-schedule must be text." });
    if (value["enemy-scaling"] !== undefined) {
      const scaling = value["enemy-scaling"];
      if (!mapping(scaling)) {
        issues.push({ severity: "error", code: "exploration-scaling-shape", section: "exploration", message: path + ".enemy-scaling must be a mapping." });
      } else {
        if (scaling.enabled !== undefined && typeof scaling.enabled !== "boolean") issues.push({ severity: "error", code: "exploration-scaling-enabled", section: "exploration", message: path + ".enemy-scaling.enabled must be true or false." });
        const rate = scaling["damage-per-level-difference"] ?? 0.02;
        const min = scaling["minimum-damage-multiplier"] ?? 0.5;
        const max = scaling["maximum-damage-multiplier"] ?? 2.0;
        if (!finite(rate, 0, 1)) issues.push({ severity: "error", code: "exploration-scaling-rate", section: "exploration", message: path + ".enemy-scaling.damage-per-level-difference must be a finite number from 0 to 1." });
        if (!finite(min, 0, 10, true) || !finite(max, 0, 10, true) || (finite(min, 0, 10, true) && finite(max, 0, 10, true) && max < min)) issues.push({ severity: "error", code: "exploration-scaling-bounds", section: "exploration", message: path + ".enemy-scaling multipliers must be greater than 0, ordered, and no greater than 10." });
      }
    }
  }
  return issues;
}
