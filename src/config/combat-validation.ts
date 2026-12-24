import { isMap, isScalar, isSeq, parseDocument } from "yaml";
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
  validateSkillTrees(issues, root.filter(([key]) => key === "skill-trees"), abilitySections.length === 1 ? entries(abilitySections[0][1]).map(([id]) => id) : []);
  validateStatusEffects(issues, root.filter(([key]) => key === "status-effects"));
  return issues;
}


function validateSkillTrees(issues: ValidationIssue[], roots: Array<[string, unknown]>, abilityIds: string[]) {
  if (roots.length > 1) {
    add(issues, "skill-trees", "top-level section is duplicated; resolve it before editing skill trees");
    return;
  }
  if (!roots.length) return;
  const root = roots[0][1];
  if (!isMap(root)) { add(issues, "skill-trees", "must be a configuration section"); return; }
  for (const [treeId, rawTree] of entries(root)) {
    const path = `skill-trees.${treeId}`;
    if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(treeId)) add(issues, path, "tree ID must contain 1–64 lowercase letters, numbers, dots, underscores, or hyphens");
    if (!isMap(rawTree)) { add(issues, path, "must be a configuration section"); continue; }
    const nodeEntries = entries(rawTree);
    if (!nodeEntries.length) add(issues, path, "must define at least one node");
    const nodes = new Map<string, Set<string>>();
    const abilityOwners = new Set<string>();
    for (const [nodeId, rawNode] of nodeEntries) {
      const nodePath = `${path}.${nodeId}`;
      if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(nodeId)) add(issues, nodePath, "node ID must contain 1–64 lowercase letters, numbers, dots, underscores, or hyphens");
      if (!isMap(rawNode)) { add(issues, nodePath, "must be a configuration section"); continue; }
      const fields = entries(rawNode);
      const values = normalizedValues(fields, nodePath, issues);
      for (const [key] of fields) if (!["ability", "required-level", "prerequisites"].includes(key.toLowerCase())) add(issues, `${nodePath}.${key}`, "is not a supported skill-tree node setting");
      for (const key of ["ability", "required-level", "prerequisites"]) if (!values.has(key)) add(issues, `${nodePath}.${key}`, "is required");
      const ability = unwrap(values.get("ability"));
      if (typeof ability !== "string" || !ability.trim()) add(issues, `${nodePath}.ability`, "must be a non-empty configured ability ID");
      else {
        if (!abilityIds.includes(ability)) add(issues, `${nodePath}.ability`, `references unknown ability '${ability}'`);
        if (abilityOwners.has(ability)) add(issues, `${nodePath}.ability`, "an ability may only be assigned to one node per skill tree");
        abilityOwners.add(ability);
      }
      checkNumber(issues, `${nodePath}.required-level`, values.get("required-level"), n => Number.isInteger(n) && n >= 1 && n <= 100, "must be a whole number from 1 to 100");
      const rawPrerequisites = values.get("prerequisites");
      const prerequisites = new Set<string>();
      if (!isSeq(rawPrerequisites)) add(issues, `${nodePath}.prerequisites`, "must be a YAML list (use [] when there are none)");
      else for (const rawPrerequisite of rawPrerequisites.items) {
        const prerequisite = unwrap(rawPrerequisite);
        if (typeof prerequisite !== "string" || !prerequisite.trim()) add(issues, `${nodePath}.prerequisites`, "must contain only non-empty node IDs");
        else if (prerequisites.has(prerequisite)) add(issues, `${nodePath}.prerequisites`, `contains duplicate prerequisite '${prerequisite}'`);
        else prerequisites.add(prerequisite);
      }
      if (prerequisites.has(nodeId)) add(issues, `${nodePath}.prerequisites`, "a node cannot depend on itself");
      nodes.set(nodeId, prerequisites);
    }
    for (const [nodeId, prerequisites] of nodes) for (const prerequisite of prerequisites) if (!nodes.has(prerequisite)) add(issues, `${path}.${nodeId}.prerequisites`, `references unknown node '${prerequisite}'`);
    const visiting = new Set<string>(), visited = new Set<string>();
    const visit = (id: string): boolean => {
      if (visiting.has(id)) return false;
      if (visited.has(id)) return true;
      visiting.add(id);
      for (const dependency of nodes.get(id) ?? []) if (nodes.has(dependency) && !visit(dependency)) return false;
      visiting.delete(id); visited.add(id); return true;
    };
    for (const id of nodes.keys()) if (!visit(id)) { add(issues, path, "contains a prerequisite cycle"); break; }
  }
}

function validateStatusEffects(issues: ValidationIssue[], roots: Array<[string, unknown]>) {
  if (roots.length > 1) {
    add(issues, "status-effects", "top-level section is duplicated; resolve it before editing status effects");
    return;
  }
  if (!roots.length) return;
  const root = roots[0][1];
  if (!isMap(root)) { add(issues, "status-effects", "must be a configuration section"); return; }
  const rootFields = entries(root);
  const rootValues = normalizedValues(rootFields, "status-effects", issues);
  for (const [key] of rootFields) if (!["definitions", "periodic"].includes(key.toLowerCase())) add(issues, `status-effects.${key}`, "is not a supported setting");
  const definitions = rootValues.get("definitions");
  const definitionIds = new Set<string>();
  if (definitions !== undefined && !isMap(definitions)) add(issues, "status-effects.definitions", "must be a configuration section");
  for (const [id, raw] of entries(definitions)) {
    const path = `status-effects.definitions.${id}`;
    if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(id)) add(issues, path, "effect ID must contain 1–64 lowercase letters, numbers, dots, underscores, or hyphens");
    if (id === "stun") add(issues, path, "'stun' is built-in and cannot be overridden");
    if (!isMap(raw)) { add(issues, path, "must be a configuration section"); continue; }
    definitionIds.add(id);
    const fields = entries(raw), values = normalizedValues(fields, path, issues);
    for (const [key] of fields) if (!["category", "stacking-policy", "maximum-stacks"].includes(key.toLowerCase())) add(issues, `${path}.${key}`, "is not a supported status-effect setting");
    for (const key of ["category", "stacking-policy"]) if (!values.has(key)) add(issues, `${path}.${key}`, "is required");
    const category = String(unwrap(values.get("category")) ?? "").toUpperCase();
    const policy = String(unwrap(values.get("stacking-policy")) ?? "").toUpperCase();
    if (values.has("category") && !["BENEFICIAL", "HARMFUL", "CROWD_CONTROL"].includes(category)) add(issues, `${path}.category`, "must be BENEFICIAL, HARMFUL, or CROWD_CONTROL");
    if (values.has("stacking-policy") && !["REFRESH_DURATION", "REPLACE_IF_STRONGER", "STACK_INTENSITY", "IGNORE"].includes(policy)) add(issues, `${path}.stacking-policy`, "must be REFRESH_DURATION, REPLACE_IF_STRONGER, STACK_INTENSITY, or IGNORE");
    checkNumber(issues, `${path}.maximum-stacks`, values.get("maximum-stacks"), n => Number.isInteger(n) && n >= 1 && (policy === "STACK_INTENSITY" || n === 1), "must be a positive whole number; values above 1 require STACK_INTENSITY");
  }
  const periodic = rootValues.get("periodic");
  if (periodic !== undefined && !isMap(periodic)) add(issues, "status-effects.periodic", "must be a configuration section");
  for (const [id, raw] of entries(periodic)) {
    const path = `status-effects.periodic.${id}`;
    if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(id)) add(issues, path, "effect ID must contain 1–64 lowercase letters, numbers, dots, underscores, or hyphens");
    if (!isMap(raw)) { add(issues, path, "must be a configuration section"); continue; }
    if (!definitionIds.has(id)) add(issues, path, "must reference an ID in status-effects.definitions");
    const fields = entries(raw), values = normalizedValues(fields, path, issues);
    const required = ["action", "interval-ticks", "amount-per-pulse"];
    const optional = ["potency-scale", "stack-scale", "maximum-amount-per-pulse", "damage-type"];
    for (const key of required) if (!values.has(key)) add(issues, `${path}.${key}`, "is required");
    for (const [key] of fields) if (![...required, ...optional].includes(key.toLowerCase())) add(issues, `${path}.${key}`, "is not a supported periodic status-effect setting");
    const action = String(unwrap(values.get("action")) ?? "").toUpperCase();
    if (values.has("action") && !["DAMAGE", "HEAL"].includes(action)) add(issues, `${path}.action`, "must be DAMAGE or HEAL");
    checkNumber(issues, `${path}.interval-ticks`, values.get("interval-ticks"), n => Number.isInteger(n) && n >= 1, "must be a positive whole number of ticks");
    checkNumber(issues, `${path}.amount-per-pulse`, values.get("amount-per-pulse"), n => n > 0, "must be a positive finite number");
    checkNumber(issues, `${path}.potency-scale`, values.get("potency-scale"), n => n >= 0, "must be finite and non-negative");
    checkNumber(issues, `${path}.stack-scale`, values.get("stack-scale"), n => n >= 0, "must be finite and non-negative");
    checkNumber(issues, `${path}.maximum-amount-per-pulse`, values.get("maximum-amount-per-pulse"), n => n > 0 && n >= Number(unwrap(values.get("amount-per-pulse")) ?? 0), "must be positive and at least amount-per-pulse");
    const damageType = String(unwrap(values.get("damage-type")) ?? "PHYSICAL").toUpperCase();
    if (values.has("damage-type") && !["PHYSICAL", "MAGICAL", "TRUE"].includes(damageType)) add(issues, `${path}.damage-type`, "must be PHYSICAL, MAGICAL, or TRUE");
  }
}
