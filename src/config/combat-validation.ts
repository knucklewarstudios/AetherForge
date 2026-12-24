import { isMap, isScalar, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

const COMBAT_KEYS = new Set([
  "enabled", "critical-chance", "critical-multiplier", "critical-before-mitigation",
  "true-damage-ignores-resistance", "maximum-resistance", "profiles", "equipment-profiles",
  "equipment-critical-profiles", "status-effect-critical-profiles", "attributes",
  "global-cooldown-ticks", "cast-interruption", "resources",
]);
const ATTRIBUTE_KEYS = new Set([
  "strength-physical-damage-per-point", "dexterity-attack-speed-per-point",
  "vitality-maximum-health-per-point", "intelligence-maximum-mana-per-point",
]);
const ABILITY_REQUIRED = new Set([
  "maximum-range", "allow-friendly-fire", "require-line-of-sight",
  "cooldown-ticks", "resource-type", "resource-cost",
]);
const ABILITY_OPTIONAL = new Set(["critical-chance-bonus", "targeting-mode", "area-radius"]);

function entries(node: unknown): Array<[string, unknown]> {
  if (!isMap(node)) return [];
  return node.items.flatMap((pair) => {
    if (!isScalar(pair.key)) return [];
    return [[String(pair.key.value), pair.value] as [string, unknown]];
  });
}

function add(issues: ValidationIssue[], path: string, message: string) {
  issues.push({ severity: "error", code: "combat-validation", section: path.split(".")[0], message: `${path}: ${message}` });
}

function normalizedValues(fields: Array<[string, unknown]>, path: string, issues: ValidationIssue[]): Map<string, unknown> {
  const values = new Map<string, unknown>();
  for (const [key, value] of fields) {
    const normalized = key.toLowerCase();
    if (values.has(normalized)) add(issues, `${path}.${normalized}`, "is duplicated (setting names are case-insensitive)");
    values.set(normalized, value);
  }
  return values;
}

function unwrap(value: unknown): unknown {
  return isScalar(value) ? value.value : value;
}

function finiteNumber(value: unknown): value is number {
  const unwrapped = unwrap(value);
  return typeof unwrapped === "number" && Number.isFinite(unwrapped);
}

function checkBoolean(issues: ValidationIssue[], path: string, value: unknown) {
  const unwrapped = unwrap(value);
  if (unwrapped !== undefined && typeof unwrapped !== "boolean") add(issues, path, "must be true or false");
}

function checkNumber(issues: ValidationIssue[], path: string, value: unknown, valid: (n: number) => boolean, rule: string) {
  const unwrapped = unwrap(value);
  if (unwrapped === undefined) return;
  if (!finiteNumber(unwrapped) || !valid(unwrapped)) add(issues, path, rule);
}

function validateAbilities(issues: ValidationIssue[], abilityEntries: Array<[string, unknown]>) {
  for (const [id, raw] of abilityEntries) {
    const path = `abilities.${id}`;
    if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(id)) add(issues, path, "ID must contain 1–64 lowercase letters, numbers, dots, underscores, or hyphens");
    const fields = entries(raw);
    if (!isMap(raw)) {
      add(issues, path, "must be a configuration section");
      continue;
    }
    const values = normalizedValues(fields, path, issues);
    for (const key of ABILITY_REQUIRED) if (!values.has(key)) add(issues, `${path}.${key}`, "is required");
    for (const [key] of fields) if (!ABILITY_REQUIRED.has(key.toLowerCase()) && !ABILITY_OPTIONAL.has(key.toLowerCase())) add(issues, `${path}.${key}`, "is not a supported ability setting");
    checkNumber(issues, `${path}.maximum-range`, values.get("maximum-range"), (n) => n > 0, "must be a finite number greater than zero");
    checkBoolean(issues, `${path}.allow-friendly-fire`, values.get("allow-friendly-fire"));
    checkBoolean(issues, `${path}.require-line-of-sight`, values.get("require-line-of-sight"));
    checkNumber(issues, `${path}.cooldown-ticks`, values.get("cooldown-ticks"), (n) => Number.isInteger(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER, "must be a non-negative whole number");
    const resource = unwrap(values.get("resource-type"));
    if (resource !== undefined && !["NONE", "MANA", "STAMINA"].includes(String(resource).toUpperCase())) add(issues, `${path}.resource-type`, "must be NONE, MANA, or STAMINA");
    const cost = unwrap(values.get("resource-cost"));
    checkNumber(issues, `${path}.resource-cost`, cost, (n) => n >= 0, "must be a finite non-negative number");
    if (String(resource).toUpperCase() === "NONE" && cost !== 0) add(issues, `${path}.resource-cost`, "must be 0 when resource-type is NONE");
    checkNumber(issues, `${path}.critical-chance-bonus`, values.get("critical-chance-bonus"), (n) => n >= 0, "must be a finite non-negative number");
    const mode = String(unwrap(values.get("targeting-mode")) ?? "MANUAL").toUpperCase();
    if (!["MANUAL", "AUTO", "AREA", "SELF"].includes(mode)) add(issues, `${path}.targeting-mode`, "must be MANUAL, AUTO, AREA, or SELF");
    const radius = unwrap(values.get("area-radius"));
    if (mode === "AREA") {
      if (radius === undefined) add(issues, `${path}.area-radius`, "is required for AREA targeting");
      else checkNumber(issues, `${path}.area-radius`, radius, (n) => n > 0, "must be greater than zero for AREA targeting");
    } else if (radius !== undefined) add(issues, `${path}.area-radius`, "is only valid when targeting-mode is AREA");
  }
}

export function validateCombatConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0) return [];
  const issues: ValidationIssue[] = [];
  const root = entries(document.contents);
  const combatSections = root.filter(([key]) => key === "combat");
  const abilitySections = root.filter(([key]) => key === "abilities");
  if (combatSections.length > 1) add(issues, "combat", "top-level section is duplicated; the visual editor is disabled until it is resolved");
  if (abilitySections.length > 1) add(issues, "abilities", "top-level section is duplicated; resolve it before editing ability definitions");

  const combat = combatSections[0]?.[1];
  if (combat !== undefined) {
    if (!isMap(document.getIn(["combat"], true))) add(issues, "combat", "must be a configuration section");
    else {
      const fields = entries(combat);
      const values = normalizedValues(fields, "combat", issues);
      for (const [key] of fields) if (!COMBAT_KEYS.has(key.toLowerCase())) add(issues, `combat.${key}`, "is not a supported combat setting");
      for (const key of ["enabled", "critical-before-mitigation", "true-damage-ignores-resistance"]) checkBoolean(issues, `combat.${key}`, values.get(key));
      checkNumber(issues, "combat.critical-chance", values.get("critical-chance"), (n) => n >= 0 && n < 1, "must be in [0, 1)");
      checkNumber(issues, "combat.critical-multiplier", values.get("critical-multiplier"), (n) => n >= 1, "must be at least 1");
      checkNumber(issues, "combat.maximum-resistance", values.get("maximum-resistance"), (n) => n >= 0 && n < 1, "must be in [0, 1)");
      checkNumber(issues, "combat.global-cooldown-ticks", values.get("global-cooldown-ticks"), (n) => Number.isInteger(n) && n >= 0 && n <= 2147483647, "must be a whole number in [0, 2147483647]");

      const interruption = values.get("cast-interruption");
      if (interruption !== undefined) {
        const nested = entries(interruption);
        if (!isMap(interruption)) add(issues, "combat.cast-interruption", "must be a configuration section");
        for (const [key, value] of nested) {
          if (!["on-damage", "on-movement"].includes(key)) add(issues, `combat.cast-interruption.${key}`, "is not a supported setting");
          checkBoolean(issues, `combat.cast-interruption.${key}`, value);
        }
      }

      const resources = entries(values.get("resources"));
      if (values.has("resources") && !isMap(values.get("resources"))) add(issues, "combat.resources", "must be a configuration section");
      const resourceValues = new Map(resources);
      checkNumber(issues, "combat.resources.mana-maximum", resourceValues.get("mana-maximum"), (n) => n > 0, "must be finite and positive");
      checkNumber(issues, "combat.resources.stamina-maximum", resourceValues.get("stamina-maximum"), (n) => n > 0, "must be finite and positive");
      checkNumber(issues, "combat.resources.mana-regeneration-per-second", resourceValues.get("mana-regeneration-per-second"), (n) => n >= 0, "must be finite and non-negative");
      checkNumber(issues, "combat.resources.stamina-regeneration-per-second", resourceValues.get("stamina-regeneration-per-second"), (n) => n >= 0, "must be finite and non-negative");
      if (resourceValues.has("death-policy") && !["KEEP", "RESET", "EMPTY"].includes(String(unwrap(resourceValues.get("death-policy"))).toUpperCase())) add(issues, "combat.resources.death-policy", "must be KEEP, RESET, or EMPTY");

      const attributes = entries(values.get("attributes"));
      if (values.has("attributes") && !isMap(values.get("attributes"))) add(issues, "combat.attributes", "must be a configuration section");
      const attributeValues = normalizedValues(attributes, "combat.attributes", issues);
      for (const [key, value] of attributeValues) {
        if (!ATTRIBUTE_KEYS.has(key)) add(issues, `combat.attributes.${key}`, "is not a supported attribute scaling setting");
        checkNumber(issues, `combat.attributes.${key}`, value, (n) => n >= 0, "must be finite and non-negative");
      }
    }
  }
  if (abilitySections.length === 1) {
    const abilities = abilitySections[0][1];
    if (!isMap(document.getIn(["abilities"], true))) add(issues, "abilities", "must be a configuration section");
    else validateAbilities(issues, entries(abilities));
  }
  return issues;
}
