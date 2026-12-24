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
function issue(code: string, message: string): ValidationIssue { return { severity: "error", code, section: "death-recovery", message }; }
function validatePoint(value: unknown, path: string, optionalOrientation: boolean, issues: ValidationIssue[]): void {
  if (!mapping(value)) { issues.push(issue("death-recovery-point", path + " must be a mapping.")); return; }
  const allowed = optionalOrientation ? ["world", "x", "y", "z", "yaw", "pitch"] : ["world", "x", "y", "z"];
  for (const key of Object.keys(value)) if (!allowed.includes(key)) issues.push(issue("death-recovery-unknown-key", path + "." + key + " is not supported by Aetheriam."));
  if (typeof value.world !== "string" || !value.world.trim()) issues.push(issue("death-recovery-world", path + ".world must be non-empty text."));
  for (const key of ["x", "y", "z"]) if (!finite(value[key])) issues.push(issue("death-recovery-coordinate", path + "." + key + " must be a finite number."));
  if (optionalOrientation) for (const key of ["yaw", "pitch"]) if (value[key] !== undefined && (!finite(value[key]) || Math.abs(value[key]) > 3.4028234663852886e38)) issues.push(issue("death-recovery-orientation", path + "." + key + " must be a finite 32-bit floating-point number."));
}
export function validateDeathRecoveryConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];
  const roots = document.contents.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === "death-recovery");
  if (roots.length > 1) return [issue("death-recovery-duplicate-root", "The top-level death-recovery mapping appears more than once. Resolve duplicates manually before editing.")];
  if (!roots.length) return [];
  const found: string[] = [];
  duplicates(roots[0]?.value, "death-recovery", found);
  if (found.length) return [issue("death-recovery-duplicate-nested", "Duplicate YAML mapping key(s): " + [...new Set(found)].join(", ") + ". Resolve duplicates manually before editing.")];
  const node = roots[0]?.value;
  if (!isMap(node)) return [issue("death-recovery-root", "death-recovery must be a mapping.")];
  const raw = node.toJSON() as unknown;
  if (!mapping(raw)) return [issue("death-recovery-root", "death-recovery must be a mapping.")];
  const issues: ValidationIssue[] = [];
  const allowed = ["equipment-durability-loss-percent", "default-respawn", "checkpoints", "revive-range", "revive-health-fraction", "maximum-revives-per-encounter", "allow-during-boss-encounters", "resurrection-ability-id"];
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) issues.push(issue("death-recovery-unknown-key", "death-recovery." + key + " is not supported by Aetheriam."));
  const loss = raw["equipment-durability-loss-percent"] ?? 0;
  if (!finite(loss) || loss < 0 || loss > 1) issues.push(issue("death-recovery-durability", "equipment-durability-loss-percent must be between 0 and 1."));
  const range = raw["revive-range"] ?? 4;
  if (!finite(range) || range <= 0 || range > 16) issues.push(issue("death-recovery-range", "revive-range must be greater than 0 and at most 16."));
  const health = raw["revive-health-fraction"] ?? 0.25;
  if (!finite(health) || health <= 0 || health > 1) issues.push(issue("death-recovery-health", "revive-health-fraction must be greater than 0 and at most 1."));
  const maximum = raw["maximum-revives-per-encounter"] ?? 1;
  if (!integer(maximum, 1, 100)) issues.push(issue("death-recovery-maximum", "maximum-revives-per-encounter must be a whole number from 1 to 100."));
  const boss = raw["allow-during-boss-encounters"] ?? false;
  if (typeof boss !== "boolean") issues.push(issue("death-recovery-boss", "allow-during-boss-encounters must be true or false."));
  const ability = raw["resurrection-ability-id"] ?? "resurrection";
  if (typeof ability !== "string" || !/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(ability)) issues.push(issue("death-recovery-ability", "resurrection-ability-id must be a valid lowercase ability ID (1–64 characters)."));
  if (raw["default-respawn"] !== undefined) validatePoint(raw["default-respawn"], "default-respawn", true, issues);
  if (raw.checkpoints !== undefined) {
    if (!mapping(raw.checkpoints)) issues.push(issue("death-recovery-checkpoints", "checkpoints must be a mapping of checkpoint IDs to definitions."));
    else for (const [id, value] of Object.entries(raw.checkpoints)) {
      const path = "checkpoints." + id;
      if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)) issues.push(issue("death-recovery-checkpoint-id", path + " must use a 2–64 character lowercase ID."));
      if (!mapping(value)) { issues.push(issue("death-recovery-checkpoint", path + " must be a mapping.")); continue; }
      for (const key of Object.keys(value)) if (!["world", "x", "y", "z", "radius"].includes(key)) issues.push(issue("death-recovery-unknown-key", path + "." + key + " is not supported by Aetheriam."));
      if (typeof value.world !== "string" || !value.world.trim()) issues.push(issue("death-recovery-world", path + ".world must be non-empty text."));
      for (const key of ["x", "y", "z"]) if (!finite(value[key])) issues.push(issue("death-recovery-coordinate", path + "." + key + " must be a finite number."));
      if (!finite(value.radius) || value.radius <= 0 || value.radius > 128) issues.push(issue("death-recovery-radius", path + ".radius must be greater than 0 and at most 128."));
    }
  }
  return issues;
}
