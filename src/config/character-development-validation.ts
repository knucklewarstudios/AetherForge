import { isMap, isScalar, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const mapping = (value: unknown): value is Mapping => value !== null && typeof value === "object" && !Array.isArray(value);
const issue = (code: string, message: string, severity: ValidationIssue["severity"] = "error"): ValidationIssue =>
  ({ severity, code, section: "character-development", message });
const ID = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
const SPECIALIZATION_ID = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const CATEGORIES = ["BENEFICIAL", "HARMFUL", "CROWD_CONTROL"];
const POLICIES = ["REFRESH_DURATION", "REPLACE_IF_STRONGER", "STACK_INTENSITY", "IGNORE"];
const DAMAGE_TYPES = ["PHYSICAL", "MAGICAL", "TRUE"];

function duplicates(node: unknown, path: string, found: string[]): void {
  if (!isMap(node)) return;
  const seen = new Set<string>();
  for (const pair of node.items) {
    const key = isScalar(pair.key) ? String(pair.key.value) : "";
    if (key && seen.has(key)) found.push(path ? path + "." + key : key);
    if (key) seen.add(key);
    duplicates(pair.value, path && key ? path + "." + key : key || path, found);
  }
}
function whole(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function finite(value: unknown, min: number, max = Number.MAX_VALUE): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}
function readRoot(document: ReturnType<typeof parseDocument>, name: string, issues: ValidationIssue[]): Mapping | null {
  if (!isMap(document.contents)) return null;
  const matches = document.contents.items.filter(pair => isScalar(pair.key) && String(pair.key.value) === name);
  if (matches.length > 1) {
    issues.push(issue(name + "-duplicate-root", name + " appears more than once. Resolve duplicate roots manually before editing."));
    return null;
  }
  if (!matches.length) return null;
  const repeated: string[] = [];
  duplicates(matches[0]?.value, name, repeated);
  if (repeated.length) {
    issues.push(issue(name + "-duplicate-nested", "Duplicate YAML mapping key(s): " + [...new Set(repeated)].join(", ") + ". Resolve duplicates manually before editing."));
    return null;
  }
  if (!isMap(matches[0]?.value)) {
    issues.push(issue(name + "-root", name + " must be a mapping."));
    return null;
  }
  const raw = matches[0]!.value.toJSON();
  return mapping(raw) ? raw : null;
}
function validateStatusDefinitions(definitions: unknown, issues: ValidationIssue[]): void {
  if (!mapping(definitions)) { issues.push(issue("status-definitions-map", "status-effects.definitions must be a mapping.")); return; }
  for (const [id, raw] of Object.entries(definitions)) {
    if (!ID.test(id) || id === "stun") issues.push(issue("status-id", id + " is not a valid custom status-effect ID; 'stun' is reserved."));
    if (!mapping(raw)) { issues.push(issue("status-entry", "status-effects.definitions." + id + " must be a mapping.")); continue; }
    for (const key of Object.keys(raw)) if (!["category", "stacking-policy", "maximum-stacks"].includes(key))
      issues.push(issue("status-unknown-" + key, "Unknown status effect setting: " + id + "." + key + "."));
    if (typeof raw.category !== "string" || !CATEGORIES.includes(raw.category))
      issues.push(issue("status-category", id + ".category must be BENEFICIAL, HARMFUL, or CROWD_CONTROL."));
    if (typeof raw["stacking-policy"] !== "string" || !POLICIES.includes(raw["stacking-policy"]))
      issues.push(issue("status-policy", id + ".stacking-policy must be REFRESH_DURATION, REPLACE_IF_STRONGER, STACK_INTENSITY, or IGNORE."));
    const maximum = raw["maximum-stacks"];
    if (maximum !== undefined && !whole(maximum, 1))
      issues.push(issue("status-stacks", id + ".maximum-stacks must be a positive whole number."));
    if (raw["stacking-policy"] !== "STACK_INTENSITY" && maximum !== undefined && maximum !== 1)
      issues.push(issue("status-stack-policy", id + ".maximum-stacks may exceed 1 only with STACK_INTENSITY."));
  }
}
function validatePeriodic(periodic: unknown, definitions: unknown, issues: ValidationIssue[]): void {
  if (!mapping(periodic)) { issues.push(issue("periodic-map", "status-effects.periodic must be a mapping.")); return; }
  const known = mapping(definitions) ? new Set(Object.keys(definitions)) : new Set<string>();
  for (const [id, raw] of Object.entries(periodic)) {
    if (!ID.test(id)) issues.push(issue("periodic-id", id + " is not a valid periodic effect ID."));
    if (!known.has(id)) issues.push(issue("periodic-definition", "Periodic effect '" + id + "' must reference a configured status-effects.definitions entry."));
    if (!mapping(raw)) { issues.push(issue("periodic-entry", id + " must be a mapping.")); continue; }
    const allowed = ["action", "interval-ticks", "amount-per-pulse", "potency-scale", "stack-scale", "maximum-amount-per-pulse", "damage-type"];
    for (const key of Object.keys(raw)) if (!allowed.includes(key)) issues.push(issue("periodic-unknown-" + key, "Unknown periodic setting: " + id + "." + key + "."));
    if (!["DAMAGE", "HEAL"].includes(String(raw.action))) issues.push(issue("periodic-action", id + ".action must be DAMAGE or HEAL."));
    if (!whole(raw["interval-ticks"], 1)) issues.push(issue("periodic-interval", id + ".interval-ticks must be a positive whole number."));
    if (!finite(raw["amount-per-pulse"], Number.MIN_VALUE)) issues.push(issue("periodic-amount", id + ".amount-per-pulse must be a positive finite number."));
    for (const key of ["potency-scale", "stack-scale"]) if (raw[key] !== undefined && !finite(raw[key], 0))
      issues.push(issue("periodic-scale-" + key, id + "." + key + " must be a finite non-negative number."));
    const base = raw["amount-per-pulse"];
    const maximum = raw["maximum-amount-per-pulse"];
    if (maximum !== undefined && (!finite(maximum, Number.MIN_VALUE) || (finite(base, Number.MIN_VALUE) && maximum < base)))
      issues.push(issue("periodic-maximum", id + ".maximum-amount-per-pulse must be positive and at least amount-per-pulse."));
    if (raw.action === "DAMAGE" && !DAMAGE_TYPES.includes(String(raw["damage-type"] ?? "PHYSICAL")))
      issues.push(issue("periodic-damage-type", id + ".damage-type must be PHYSICAL, MAGICAL, or TRUE."));
  }
}
function validateTrees(trees: unknown, abilities: unknown, issues: ValidationIssue[]): void {
  if (!mapping(trees)) { issues.push(issue("skill-trees-map", "skill-trees must be a mapping.")); return; }
  const abilityIds = mapping(abilities) ? new Set(Object.keys(abilities)) : new Set<string>();
  for (const [treeId, rawTree] of Object.entries(trees)) {
    if (!ID.test(treeId)) issues.push(issue("tree-id", treeId + " is not a valid skill-tree ID."));
    if (!mapping(rawTree) || Object.keys(rawTree).length === 0) { issues.push(issue("tree-empty", "Skill tree '" + treeId + "' must be a non-empty mapping.")); continue; }
    const nodes = rawTree;
    const usedAbilities = new Set<string>();
    for (const [nodeId, rawNode] of Object.entries(nodes)) {
      if (!ID.test(nodeId)) issues.push(issue("node-id", treeId + "." + nodeId + " is not a valid node ID."));
      if (!mapping(rawNode)) { issues.push(issue("node-map", treeId + "." + nodeId + " must be a mapping.")); continue; }
      const keys = Object.keys(rawNode).sort();
      if (keys.join("|") !== ["ability", "prerequisites", "required-level"].sort().join("|"))
        issues.push(issue("node-keys", treeId + "." + nodeId + " must define exactly ability, required-level, and prerequisites."));
      if (typeof rawNode.ability !== "string" || !ID.test(rawNode.ability))
        issues.push(issue("node-ability", treeId + "." + nodeId + ".ability must be a valid ability ID."));
      else {
        if (!abilityIds.has(rawNode.ability)) issues.push(issue("node-ability-missing", treeId + "." + nodeId + " references ability '" + rawNode.ability + "', which is not configured under abilities."));
        if (usedAbilities.has(rawNode.ability)) issues.push(issue("node-ability-duplicate", "Ability '" + rawNode.ability + "' is assigned to more than one node in " + treeId + "."));
        usedAbilities.add(rawNode.ability);
      }
      if (!whole(rawNode["required-level"], 1, 100)) issues.push(issue("node-level", treeId + "." + nodeId + ".required-level must be a whole number from 1 to 100."));
      if (!Array.isArray(rawNode.prerequisites) || rawNode.prerequisites.some(value => typeof value !== "string" || !ID.test(value)))
        issues.push(issue("node-prerequisites", treeId + "." + nodeId + ".prerequisites must be a list of node IDs (use [] when there are none)."));
      else {
        const prereqs = rawNode.prerequisites as string[];
        if (new Set(prereqs).size !== prereqs.length) issues.push(issue("node-prerequisites-duplicate", treeId + "." + nodeId + " contains duplicate prerequisites."));
        for (const prereq of prereqs) if (!(prereq in nodes)) issues.push(issue("node-prerequisite-missing", treeId + "." + nodeId + " references missing prerequisite '" + prereq + "'."));
        if (prereqs.includes(nodeId)) issues.push(issue("node-self-prerequisite", treeId + "." + nodeId + " cannot depend on itself."));
      }
    }
    const state = new Map<string, number>();
    const visit = (id: string): boolean => {
      if (state.get(id) === 1) return false;
      if (state.get(id) === 2) return true;
      state.set(id, 1);
      const node = nodes[id];
      const prereqs = mapping(node) && Array.isArray(node.prerequisites) ? node.prerequisites : [];
      for (const prereq of prereqs) if (typeof prereq === "string" && prereq in nodes && !visit(prereq)) return false;
      state.set(id, 2);
      return true;
    };
    for (const id of Object.keys(nodes)) if (!visit(id)) { issues.push(issue("tree-cycle", "Skill tree '" + treeId + "' contains a prerequisite cycle.")); break; }
  }
}
export function validateCharacterDevelopmentConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];
  const issues: ValidationIssue[] = [];
  const progression = readRoot(document, "character-progression", issues);
  const specializations = readRoot(document, "specializations", issues);
  const trees = readRoot(document, "skill-trees", issues);
  const status = readRoot(document, "status-effects", issues);
  if (progression) {
    for (const key of Object.keys(progression)) if (key !== "skill-reset-fee")
      issues.push(issue("progression-unknown-" + key, "character-progression." + key + " is not a supported runtime setting."));
    if (progression["skill-reset-fee"] !== undefined && !whole(progression["skill-reset-fee"], 1))
      issues.push(issue("progression-reset-fee", "character-progression.skill-reset-fee must be a positive whole number."));
    if (progression["skill-reset-fee"] === undefined)
      issues.push(issue("progression-reset-fee-fixed", "The runtime requires a positive skill-reset fee; the default in config.yml is 100.", "info"));
  }
  if (specializations) {
    const defs = specializations.definitions;
    if (defs !== undefined && !mapping(defs)) issues.push(issue("specializations-definitions", "specializations.definitions must be a mapping."));
    if (mapping(defs)) for (const [id, raw] of Object.entries(defs)) {
      if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id)) issues.push(issue("specialization-id", id + " is not a valid specialization ID."));
      if (!mapping(raw)) { issues.push(issue("specialization-entry", id + " must be a mapping.")); continue; }
      for (const key of Object.keys(raw)) if (!["name", "description"].includes(key))
        issues.push(issue("specialization-unknown-" + key, "Unknown specialization setting: " + id + "." + key + "."));
      if (raw.name !== undefined && (typeof raw.name !== "string" || !raw.name.trim() || raw.name.length > 64))
        issues.push(issue("specialization-name", id + ".name must contain 1-64 characters."));
      if (raw.description !== undefined && (typeof raw.description !== "string" || raw.description.length > 240))
        issues.push(issue("specialization-description", id + ".description must be 0-240 characters."));
    }
  }
  if (trees) validateTrees(trees, readRoot(document, "abilities", issues), issues);
  if (status) {
    const definitions = status.definitions;
    const periodic = status.periodic;
    if (definitions !== undefined) validateStatusDefinitions(definitions, issues);
    if (periodic !== undefined) validatePeriodic(periodic, definitions, issues);
  }
  return issues;
}
