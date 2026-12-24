import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);
const issue = (code: string, message: string): ValidationIssue => ({ severity: "error", code, section: "professions/crafting", message });
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const materialPattern = /^[A-Z][A-Z0-9_]*$/;
const integer = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
function duplicatePaths(node: unknown, path: string, out: string[]) {
  if (isMap(node)) {
    const seen = new Set<string>();
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : "";
      if (key && seen.has(key)) out.push(path ? path + "." + key : key);
      if (key) seen.add(key);
      duplicatePaths(pair.value, path && key ? path + "." + key : key || path, out);
    }
  } else if (isSeq(node)) node.items.forEach((v, i) => duplicatePaths(v, path + "[" + i + "]", out));
}
function rootEntries(doc: ReturnType<typeof parseDocument>, key: string) {
  return isMap(doc.contents) ? doc.contents.items.filter(p => isScalar(p.key) && String(p.key.value) === key) : [];
}
export function validateProfessionsCraftingConfiguration(content: string): ValidationIssue[] {
  const doc = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (doc.errors.length || !isMap(doc.contents)) return [];
  const professionRoots = rootEntries(doc, "professions");
  const craftingRoots = rootEntries(doc, "crafting");
  if (professionRoots.length > 1 || craftingRoots.length > 1) return [{
    severity: "warning", code: "professions-crafting-duplicate-root", section: "professions/crafting",
    message: "The professions or crafting root is duplicated. Both mappings are preserved and this Studio is locked until the duplicate is resolved manually."
  }];
  const duplicate: string[] = [];
  for (const [key, roots] of [["professions", professionRoots], ["crafting", craftingRoots]] as const) if (roots[0]) duplicatePaths(roots[0].value, key, duplicate);
  if (duplicate.length) return [issue("professions-crafting-duplicate-key", "Duplicate YAML mapping key(s): " + [...new Set(duplicate)].join(", ") + ". Resolve duplicates manually before editing.")];
  const data = doc.toJS() as Obj | null;
  if (!obj(data)) return [];
  const out: ValidationIssue[] = [];
  const professionsRoot = data.professions;
  let definitions: Obj = {};
  if (professionsRoot !== undefined) {
    if (!obj(professionsRoot)) out.push(issue("profession-root", "professions must be a mapping."));
    else {
      for (const key of Object.keys(professionsRoot)) if (key !== "definitions") out.push(issue("profession-root-key", "professions." + key + " is not a supported configuration key."));
      const raw = professionsRoot.definitions ?? {};
      if (!obj(raw)) out.push(issue("profession-definitions", "professions.definitions must be a mapping."));
      else definitions = raw;
    }
  }
  for (const [id, raw] of Object.entries(definitions)) {
    const path = "professions.definitions." + id;
    if (!idPattern.test(id)) out.push(issue("profession-id", path + " must use a 2–64 character lowercase ID."));
    if (!obj(raw)) { out.push(issue("profession-definition", path + " must be a mapping.")); continue; }
    for (const key of Object.keys(raw)) if (!["name", "type", "experience-per-action", "mastery-experience-bonus-per-level", "currency-reward-id", "currency-reward-per-action", "gather-materials", "craft-materials"].includes(key)) out.push(issue("profession-key", path + "." + key + " is not read by Aetheriam's profession loader."));
    if (typeof raw.name !== "string" || !raw.name.trim()) out.push(issue("profession-name", path + ".name must be a non-empty string."));
    const type = String(raw.type ?? "GATHERING").toUpperCase();
    if (!["GATHERING", "CRAFTING"].includes(type)) out.push(issue("profession-type", path + ".type must be GATHERING or CRAFTING."));
    if (raw["experience-per-action"] !== undefined && !integer(raw["experience-per-action"], 0, 1_000_000)) out.push(issue("profession-xp", path + ".experience-per-action must be an integer from 0 to 1,000,000."));
    const bonus = raw["mastery-experience-bonus-per-level"] ?? 0.01;
    if (typeof bonus !== "number" || !Number.isFinite(bonus) || bonus < 0 || bonus > 0.25) out.push(issue("profession-mastery", path + ".mastery-experience-bonus-per-level must be between 0 and 0.25."));
    const currency = raw["currency-reward-id"] ?? "gold";
    if (typeof currency !== "string" || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(currency)) out.push(issue("profession-currency", path + ".currency-reward-id must be a valid lowercase currency ID."));
    if (raw["currency-reward-per-action"] !== undefined && !integer(raw["currency-reward-per-action"], 0, 1_000_000)) out.push(issue("profession-currency-reward", path + ".currency-reward-per-action must be an integer from 0 to 1,000,000."));
    for (const field of ["gather-materials", "craft-materials"] as const) {
      const values = raw[field];
      if (values !== undefined && (!Array.isArray(values) || values.some(v => typeof v !== "string" || !materialPattern.test(v)))) out.push(issue("profession-materials", path + "." + field + " must be a list of uppercase Bukkit material names."));
    }
    const gathering = raw["gather-materials"] ?? [];
    const crafting = raw["craft-materials"] ?? [];
    if (type === "GATHERING" && (!Array.isArray(gathering) || gathering.length === 0)) out.push(issue("profession-gather-materials", path + " is GATHERING and must define at least one gather-material."));
    if (type === "CRAFTING" && Array.isArray(gathering) && gathering.length > 0) out.push(issue("profession-crafting-gather", path + " is CRAFTING and cannot define gather-materials."));
    if (type === "GATHERING" && Array.isArray(crafting) && crafting.length > 0) out.push(issue("profession-gather-craft", path + " is GATHERING; craft-materials are only used by CRAFTING professions."));
  }
  const craftingRoot = data.crafting;
  if (craftingRoot !== undefined) {
    if (!obj(craftingRoot)) out.push(issue("crafting-root", "crafting must be a mapping."));
    else {
      for (const key of Object.keys(craftingRoot)) if (key !== "recipes") out.push(issue("crafting-root-key", "crafting." + key + " is not supported."));
      const recipes = craftingRoot.recipes ?? {};
      if (!obj(recipes)) out.push(issue("crafting-recipes", "crafting.recipes must be a mapping."));
      else for (const [id, raw] of Object.entries(recipes)) {
        const path = "crafting.recipes." + id;
        if (!idPattern.test(id)) out.push(issue("recipe-id", path + " must use a 2–64 character lowercase ID."));
        if (!obj(raw)) { out.push(issue("recipe-definition", path + " must be a mapping.")); continue; }
        for (const key of Object.keys(raw)) if (!["type", "result", "amount", "shape", "ingredients", "discover-on-gather", "profession", "experience-reward"].includes(key)) out.push(issue("recipe-key", path + "." + key + " is not read by Aetheriam's recipe loader."));
        const type = String(raw.type ?? "SHAPED").toUpperCase();
        if (!["SHAPED", "SHAPELESS"].includes(type)) out.push(issue("recipe-type", path + ".type must be SHAPED or SHAPELESS."));
        if (typeof raw.result !== "string" || !materialPattern.test(raw.result)) out.push(issue("recipe-result", path + ".result must be an uppercase Bukkit material name."));
        if (raw.amount !== undefined && !integer(raw.amount, 1, 64)) out.push(issue("recipe-amount", path + ".amount must be a positive integer. Bukkit also checks the selected result's actual stack limit."));
        const discoveries = raw["discover-on-gather"];
        if (!Array.isArray(discoveries) || discoveries.length === 0 || discoveries.some(v => typeof v !== "string" || !materialPattern.test(v))) out.push(issue("recipe-discovery", path + ".discover-on-gather must contain at least one uppercase block material name."));
        if (raw.profession !== undefined && (typeof raw.profession !== "string" || (raw.profession !== "" && !Object.prototype.hasOwnProperty.call(definitions, raw.profession)))) out.push(issue("recipe-profession", path + ".profession must reference a configured profession ID."));
        if (raw["experience-reward"] !== undefined && !integer(raw["experience-reward"], 0, 1_000_000)) out.push(issue("recipe-xp", path + ".experience-reward must be an integer from 0 to 1,000,000."));
        if (type === "SHAPED") {
          const shape = raw.shape;
          if (!Array.isArray(shape) || shape.length < 1 || shape.length > 3 || shape.some(v => typeof v !== "string" || v.length < 1 || v.length > 3) || new Set((shape as string[]).map(v => v.length)).size > 1) out.push(issue("recipe-shape", path + ".shape must contain 1–3 equal-width rows, each 1–3 characters."));
          if (!obj(raw.ingredients)) out.push(issue("recipe-ingredients", path + ".ingredients must map each non-space shape symbol to a material."));
          else {
            for (const [symbol, material] of Object.entries(raw.ingredients)) if (symbol.length !== 1 || typeof material !== "string" || !materialPattern.test(material)) out.push(issue("recipe-ingredient", path + ".ingredients entries require one-character symbols and uppercase Bukkit material names."));
            if (Array.isArray(shape)) for (const line of shape) if (typeof line === "string") for (const symbol of line) if (symbol !== " " && !Object.prototype.hasOwnProperty.call(raw.ingredients, symbol)) out.push(issue("recipe-missing-symbol", path + ".ingredients is missing a mapping for shape symbol " + symbol + "."));
          }
        } else {
          const ingredients = raw.ingredients;
          if (!Array.isArray(ingredients) || ingredients.length < 1 || ingredients.length > 9 || ingredients.some(v => typeof v !== "string" || !materialPattern.test(v))) out.push(issue("recipe-shapeless-ingredients", path + ".ingredients must contain 1–9 uppercase Bukkit material names for SHAPELESS recipes."));
        }
      }
    }
  }
  return out;
}
