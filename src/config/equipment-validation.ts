import { isMap, isScalar, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

const slots = new Set(["HEAD", "CHEST", "LEGS", "FEET", "HAND", "OFF_HAND"]);
const rarities = new Set(["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY"]);
const attributes = new Set(["STRENGTH", "DEXTERITY", "VITALITY", "INTELLIGENCE"]);
const idPattern = /^[a-z][a-z0-9_-]{0,47}$/;
const modifierPattern = /^[a-z][a-z0-9_.-]{0,63}$/;

function map(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}
function section(value: unknown, path: string, issues: ValidationIssue[]): Record<string, unknown> | undefined {
  if (value === undefined) return undefined;
  if (!map(value)) {
    issues.push({ severity: "error", code: "equipment-section", section: "equipment", message: `${path} must be a mapping.` });
    return undefined;
  }
  return value;
}
function validateModifiers(value: unknown, path: string, issues: ValidationIssue[]) {
  const modifiers = section(value, path, issues);
  if (!modifiers) return;
  for (const [key, amount] of Object.entries(modifiers)) {
    if (!modifierPattern.test(key) || typeof amount !== "number" || !Number.isFinite(amount)) {
      issues.push({ severity: "error", code: "equipment-modifier", section: "equipment", message: `${path}.${key} must use a normalized modifier ID and a finite number.` });
    }
  }
}
function validateDefinitions(value: unknown, path: string, issues: ValidationIssue[]) {
  const definitions = section(value, path, issues);
  if (!definitions) return;
  for (const [id, raw] of Object.entries(definitions)) {
    if (!idPattern.test(id) || !map(raw)) {
      issues.push({ severity: "error", code: "equipment-definition", section: "equipment", message: `${path}.${id} must use a valid ID and contain a definition mapping.` });
      continue;
    }
    if (raw.weight !== undefined && !integer(raw.weight, 1, 1_000_000)) {
      issues.push({ severity: "error", code: "equipment-weight", section: "equipment", message: `${path}.${id}.weight must be an integer from 1 to 1,000,000.` });
    }
    validateModifiers(raw.modifiers, `${path}.${id}.modifiers`, issues);
  }
}

export function validateEquipmentConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];
  const roots = document.contents.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === "equipment");
  if (roots.length > 1) return [{
    severity: "warning", code: "equipment-duplicate-root", section: "equipment",
    message: "The equipment section is duplicated. Both mappings are preserved, and the visual editor is locked to avoid editing an ambiguous configuration.",
  }];
  if (roots.length === 0) return [];
  const root = (document.toJS() as Record<string, unknown> | null)?.equipment;
  const issues: ValidationIssue[] = [];
  const equipment = section(root, "equipment", issues);
  if (!equipment) return issues;

  const items = section(equipment.items, "equipment.items", issues);
  if (items) for (const [material, raw] of Object.entries(items)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(material) || !map(raw)) {
      issues.push({ severity: "error", code: "equipment-item", section: "equipment", message: `equipment.items.${material} must be a material ID and a mapping.` });
      continue;
    }
    if (typeof raw.slot !== "string" || !slots.has(raw.slot)) issues.push({ severity: "error", code: "equipment-slot", section: "equipment", message: `equipment.items.${material}.slot must be one of ${[...slots].join(", ")}.` });
    if (raw.rarity !== undefined && (typeof raw.rarity !== "string" || !rarities.has(raw.rarity))) issues.push({ severity: "error", code: "equipment-rarity", section: "equipment", message: `equipment.items.${material}.rarity is not a supported rarity.` });
    if (raw["minimum-level"] !== undefined && !integer(raw["minimum-level"], 1, 100)) issues.push({ severity: "error", code: "equipment-level", section: "equipment", message: `equipment.items.${material}.minimum-level must be an integer from 1 to 100.` });
    if (raw["minimum-durability-percent"] !== undefined && !integer(raw["minimum-durability-percent"], 0, 100)) issues.push({ severity: "error", code: "equipment-durability", section: "equipment", message: `equipment.items.${material}.minimum-durability-percent must be an integer from 0 to 100.` });
    const required = section(raw["minimum-attributes"], `equipment.items.${material}.minimum-attributes`, issues);
    if (required) for (const [attribute, amount] of Object.entries(required)) if (!attributes.has(attribute) || !integer(amount, 0, Number.MAX_SAFE_INTEGER)) {
      issues.push({ severity: "error", code: "equipment-attribute", section: "equipment", message: `equipment.items.${material}.minimum-attributes.${attribute} must use a supported attribute and a nonnegative integer.` });
    }
  }

  const progression = section(equipment.progression, "equipment.progression", issues);
  if (!progression) return issues;
  if (progression["maximum-upgrade-level"] !== undefined && !integer(progression["maximum-upgrade-level"], 0, 100)) issues.push({ severity: "error", code: "equipment-upgrade-limit", section: "equipment", message: "equipment.progression.maximum-upgrade-level must be an integer from 0 to 100." });
  if (progression["maximum-sockets-per-item"] !== undefined && !integer(progression["maximum-sockets-per-item"], 0, 16)) issues.push({ severity: "error", code: "equipment-socket-limit", section: "equipment", message: "equipment.progression.maximum-sockets-per-item must be an integer from 0 to 16." });
  validateModifiers(progression["upgrade-modifiers-per-level"], "equipment.progression.upgrade-modifiers-per-level", issues);
  for (const key of ["prefixes", "suffixes", "gems"]) validateDefinitions(progression[key], `equipment.progression.${key}`, issues);
  const enchantments = section(progression.enchantments, "equipment.progression.enchantments", issues);
  if (enchantments) for (const [id, raw] of Object.entries(enchantments)) {
    if (!idPattern.test(id) || !map(raw)) {
      issues.push({ severity: "error", code: "equipment-enchantment", section: "equipment", message: `equipment.progression.enchantments.${id} must use a valid ID and mapping.` });
      continue;
    }
    if (raw["maximum-level"] !== undefined && !integer(raw["maximum-level"], 1, 100)) issues.push({ severity: "error", code: "equipment-enchantment-level", section: "equipment", message: `Enchantment ${id} maximum-level must be an integer from 1 to 100.` });
    validateModifiers(raw["modifiers-per-level"], `equipment.progression.enchantments.${id}.modifiers-per-level`, issues);
  }
  const costs = section(progression["upgrade-costs"], "equipment.progression.upgrade-costs", issues);
  if (costs) for (const [level, raw] of Object.entries(costs)) {
    if (!/^[1-9][0-9]*$/.test(level) || !integer(Number(level), 1, Number(progression["maximum-upgrade-level"] ?? 10)) || !map(raw)) {
      issues.push({ severity: "error", code: "equipment-upgrade-cost", section: "equipment", message: `Upgrade cost ${level} must target a valid configured upgrade level and contain a mapping.` });
      continue;
    }
    if (raw["currency-units"] !== undefined && !integer(raw["currency-units"], 0, Number.MAX_SAFE_INTEGER)) issues.push({ severity: "error", code: "equipment-currency-cost", section: "equipment", message: `Upgrade cost ${level} currency-units must be a nonnegative integer.` });
    const materials = section(raw.materials, `equipment.progression.upgrade-costs.${level}.materials`, issues);
    if (materials) for (const [material, amount] of Object.entries(materials)) if (!/^[A-Z][A-Z0-9_]*$/.test(material) || !integer(amount, 1, 1_000_000)) {
      issues.push({ severity: "error", code: "equipment-material-cost", section: "equipment", message: `Upgrade cost ${level} material ${material} must have a valid material ID and amount from 1 to 1,000,000.` });
    }
  }
  return issues;
}
