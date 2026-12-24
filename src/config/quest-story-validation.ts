import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const categories = new Set(["MAIN", "SIDE", "DAILY", "WORLD"]);
const objectives = new Set(["KILL", "BREAK", "COLLECT"]);

function mapping(value: unknown): value is Mapping {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function collectDuplicatePaths(node: unknown, path: string, duplicates: string[]): void {
  if (isMap(node)) {
    const seen = new Set<string>();
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key) : "";
      if (key && seen.has(key)) duplicates.push(path ? `${path}.${key}` : key);
      if (key) seen.add(key);
      collectDuplicatePaths(pair.value, path && key ? `${path}.${key}` : key || path, duplicates);
    }
  } else if (isSeq(node)) {
    node.items.forEach((item, index) => collectDuplicatePaths(item, `${path}[${index}]`, duplicates));
  }
}
function validateQuestDefinitions(quests: unknown, issues: ValidationIssue[]): Map<string, string> {
  const categoriesById = new Map<string, string>();
  if (!mapping(quests)) {
    issues.push({ severity: "error", code: "quest-definitions", section: "quests", message: "quests.definitions must be a mapping of quest IDs to definitions." });
    return categoriesById;
  }
  for (const [id, value] of Object.entries(quests)) {
    const path = `quests.definitions.${id}`;
    if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(id) || !mapping(value)) {
      issues.push({ severity: "error", code: "quest-id", section: "quests", message: `${path} must use a 2–64 character lowercase ID and a mapping.` });
      continue;
    }
    const category = value.category ?? "SIDE";
    const objective = value.objective ?? "KILL";
    const target = value.target ?? "*";
    const required = value["required-progress"] ?? 1;
    const xp = value["experience-reward"] ?? 0;
    const currency = value["currency-reward"] ?? 0;
    const currencyId = value["currency-id"] ?? "gold";
    if (!text(value.title ?? id) || !text(value.description ?? "")) issues.push({ severity: "error", code: "quest-text", section: "quests", message: `${path} requires nonblank title and description.` });
    if (typeof category !== "string" || !categories.has(category)) issues.push({ severity: "error", code: "quest-category", section: "quests", message: `${path}.category must be MAIN, SIDE, DAILY, or WORLD.` });
    else categoriesById.set(id, category);
    if (typeof objective !== "string" || !objectives.has(objective)) issues.push({ severity: "error", code: "quest-objective", section: "quests", message: `${path}.objective must be KILL, BREAK, or COLLECT.` });
    if (!text(target)) issues.push({ severity: "error", code: "quest-target", section: "quests", message: `${path}.target cannot be blank.` });
    if (!integer(required, 1, 1_000_000)) issues.push({ severity: "error", code: "quest-progress", section: "quests", message: `${path}.required-progress must be an integer from 1 to 1,000,000.` });
    if (!integer(xp, 0, Number.MAX_SAFE_INTEGER) || !integer(currency, 0, Number.MAX_SAFE_INTEGER)) issues.push({ severity: "error", code: "quest-reward", section: "quests", message: `${path} experience-reward and currency-reward must be nonnegative safe integers.` });
    if (typeof currencyId !== "string" || !/^[a-z0-9][a-z0-9_-]{1,31}$/.test(currencyId)) issues.push({ severity: "error", code: "quest-currency", section: "quests", message: `${path}.currency-id must be a 2–32 character lowercase currency ID.` });
    if (typeof value.repeatable !== "undefined" && typeof value.repeatable !== "boolean") issues.push({ severity: "error", code: "quest-repeatable", section: "quests", message: `${path}.repeatable must be true or false.` });
    if (objective === "COLLECT") issues.push({ severity: "warning", code: "quest-collect-runtime", section: "quests", message: `${path} uses COLLECT, which exists in the quest objective enum, but the current QuestListener does not dispatch collection progress events. AetherForge cannot make that objective progress at runtime.` });
  }
  return categoriesById;
}
function validateStory(story: unknown, categoriesById: Map<string, string>, issues: ValidationIssue[]): void {
  if (story === undefined) return;
  if (!mapping(story)) {
    issues.push({ severity: "error", code: "story-root", section: "story", message: "story must be a mapping." });
    return;
  }
  const orders = new Set<number>();
  const addOrder = (entry: Mapping, path: string) => {
    const value = entry["chronology-order"];
    if (typeof value !== "number" || !integer(value, 0, 1_000_000_000) || orders.has(value)) issues.push({ severity: "error", code: "story-order", section: "story", message: `${path}.chronology-order must be a unique integer from 0 to 1,000,000,000 across chapters, side stories, and lore.` });
    else orders.add(value);
  };
  const chapters = mapping(story.chapters) ? story.chapters : {};
  const chapterQuestIds = new Set<string>();
  for (const [id, raw] of Object.entries(chapters)) {
    const path = `story.chapters.${id}`;
    if (!mapping(raw)) { issues.push({ severity: "error", code: "story-chapter", section: "story", message: `${path} must be a mapping.` }); continue; }
    const questId = raw["quest-id"] ?? id;
    if (typeof questId !== "string" || categoriesById.get(questId) !== "MAIN") issues.push({ severity: "error", code: "story-chapter-quest", section: "story", message: `${path} must reference an existing MAIN quest.` });
    else if (chapterQuestIds.has(questId)) issues.push({ severity: "error", code: "story-chapter-duplicate", section: "story", message: `Main quest ${questId} is assigned to more than one chapter.` });
    else chapterQuestIds.add(questId);
    addOrder(raw, path);
    for (const key of ["title", "summary"]) if (typeof raw[key] === "string" && raw[key].length > (key === "title" ? 80 : 1000)) issues.push({ severity: "error", code: "story-text-length", section: "story", message: `${path}.${key} exceeds the Aetheriam limit.` });
  }
  for (const [id, category] of categoriesById) if (category === "MAIN" && !chapterQuestIds.has(id)) issues.push({ severity: "error", code: "story-missing-chapter", section: "story", message: `MAIN quest ${id} must be included in story.chapters.` });

  const sides = mapping(story["side-stories"]) ? story["side-stories"] : {};
  const sideGraph = new Map<string, string[]>();
  const sideQuestIds = new Set<string>();
  for (const [id, raw] of Object.entries(sides)) {
    const path = `story.side-stories.${id}`;
    if (!mapping(raw)) { issues.push({ severity: "error", code: "story-side", section: "story", message: `${path} must be a mapping.` }); continue; }
    const questId = raw["quest-id"] ?? id;
    if (typeof questId !== "string" || categoriesById.get(questId) !== "SIDE") issues.push({ severity: "error", code: "story-side-quest", section: "story", message: `${path} must reference an existing SIDE quest.` });
    else if (sideQuestIds.has(questId)) issues.push({ severity: "error", code: "story-side-duplicate", section: "story", message: `SIDE quest ${questId} is assigned to more than one side story.` });
    else sideQuestIds.add(questId);
    const prerequisites = raw["requires-quests"] ?? [];
    if (!Array.isArray(prerequisites) || prerequisites.some((value) => typeof value !== "string")) {
      issues.push({ severity: "error", code: "story-prerequisite", section: "story", message: `${path}.requires-quests must be a list of quest IDs.` });
      sideGraph.set(typeof questId === "string" ? questId : id, []);
    } else {
      sideGraph.set(typeof questId === "string" ? questId : id, prerequisites as string[]);
      for (const prerequisite of prerequisites) if (!categoriesById.has(prerequisite) || prerequisite === questId) issues.push({ severity: "error", code: "story-prerequisite", section: "story", message: `${path} references an unknown or self-referencing prerequisite: ${prerequisite}.` });
    }
    addOrder(raw, path);
    for (const key of ["title", "summary"]) if (typeof raw[key] === "string" && raw[key].length > (key === "title" ? 80 : 1000)) issues.push({ severity: "error", code: "story-text-length", section: "story", message: `${path}.${key} exceeds the Aetheriam limit.` });
  }
  const visiting = new Set<string>(), visited = new Set<string>();
  const visit = (id: string) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) { issues.push({ severity: "error", code: "story-cycle", section: "story", message: `Side-story prerequisite cycle detected at ${id}.` }); return; }
    visiting.add(id);
    for (const dependency of sideGraph.get(id) ?? []) if (sideGraph.has(dependency)) visit(dependency);
    visiting.delete(id); visited.add(id);
  };
  for (const id of sideGraph.keys()) visit(id);

  const lore = mapping(story.lore) ? story.lore : {};
  const locations = new Set<string>();
  for (const [id, raw] of Object.entries(lore)) {
    const path = `story.lore.${id}`;
    if (!mapping(raw)) { issues.push({ severity: "error", code: "story-lore", section: "story", message: `${path} must be a mapping.` }); continue; }
    addOrder(raw, path);
    if (!text(raw.world) || !integer(raw.x, -2_147_483_647, 2_147_483_647) || !integer(raw.y, -2_147_483_647, 2_147_483_647) || !integer(raw.z, -2_147_483_647, 2_147_483_647)) issues.push({ severity: "error", code: "story-lore-location", section: "story", message: `${path} requires a world and integer x/y/z coordinates.` });
    else {
      const location = `${raw.world}:${raw.x}:${raw.y}:${raw.z}`;
      if (locations.has(location)) issues.push({ severity: "error", code: "story-lore-duplicate-location", section: "story", message: `Lore entries cannot share the same block location: ${location}.` });
      locations.add(location);
    }
    if (typeof raw.title === "string" && raw.title.length > 80) issues.push({ severity: "error", code: "story-text-length", section: "story", message: `${path}.title exceeds 80 characters.` });
    if (typeof raw.text === "string" && raw.text.length > 2000) issues.push({ severity: "error", code: "story-text-length", section: "story", message: `${path}.text exceeds 2,000 characters.` });
  }
}
export function validateQuestStoryConfiguration(content: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0) return issues;
  const root = document.toJS() as Mapping | null;
  if (!mapping(root)) return issues;
  const rootEntries = isMap(document.contents) ? document.contents.items.filter((pair) => isScalar(pair.key)).map((pair) => String(pair.key.value)) : [];
  for (const key of ["quests", "story"]) if (rootEntries.filter((entry) => entry === key).length > 1) {
    issues.push({ severity: "error", code: "quest-story-duplicate-root", section: key, message: `Duplicate top-level ${key}: mappings are preserved, but the Quests & Story editor and validation are locked until the duplicate is resolved manually.` });
    return issues;
  }
  const duplicates: string[] = [];
  if (isMap(document.contents)) {
    for (const pair of document.contents.items) {
      if (!isScalar(pair.key)) continue;
      const key = String(pair.key.value);
      if (key === "quests" || key === "story") collectDuplicatePaths(pair.value, key, duplicates);
    }
  }
  if (duplicates.length) {
    issues.push({ severity: "error", code: "quest-story-duplicate-nested", section: "quests/story", message: `Duplicate mapping keys detected in the quest/story schema (${duplicates.slice(0, 5).join(", ")}). Resolve them manually before using these editors.` });
    return issues;
  }
  const questsRoot = root.quests;
  let categoriesById = new Map<string, string>();
  if (questsRoot !== undefined) {
    if (!mapping(questsRoot) || !mapping(questsRoot.definitions)) issues.push({ severity: "error", code: "quest-root", section: "quests", message: "quests.definitions must be a mapping." });
    else categoriesById = validateQuestDefinitions(questsRoot.definitions, issues);
  }
  validateStory(root.story, categoriesById, issues);
  return issues;
}
