import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const idPattern = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const currencyPattern = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const triggers = new Set(["SCHEDULED", "DYNAMIC", "BOTH"]);
const supportedEventKeys = new Set(["region", "title", "description", "trigger", "target-entity", "trigger-count", "schedule-interval-seconds", "duration-seconds", "objective-count", "experience-reward", "currency-reward", "currency-id", "aftermath-seconds", "aftermath-message"]);

function mapping(value: unknown): value is Mapping {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min: number, max: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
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
function sectionEntries(root: unknown, key: string): Array<[string, unknown]> {
  if (!mapping(root) || !mapping(root[key])) return [];
  return Object.entries(root[key] as Mapping);
}

export function validateWorldEventConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0 || !isMap(document.contents)) return [];
  const issues: ValidationIssue[] = [];
  const roots = document.contents.items.filter((pair) => isScalar(pair.key) && String(pair.key.value) === "world-events");
  if (roots.length > 1) {
    issues.push({ severity: "error", code: "world-events-duplicate-root", section: "world-events", message: "The top-level world-events mapping appears more than once. Both mappings are preserved; resolve the duplicate manually before editing." });
    return issues;
  }
  if (roots.length === 0) return issues;
  const rootNode = roots[0]?.value;
  const duplicatePaths: string[] = [];
  duplicates(rootNode, "world-events", duplicatePaths);
  if (duplicatePaths.length > 0) {
    issues.push({ severity: "error", code: "world-events-duplicate-nested", section: "world-events", message: "Duplicate YAML mapping key(s) inside world-events: " + [...new Set(duplicatePaths)].join(", ") + ". The editor is locked until these are resolved manually." });
    return issues;
  }
  if (!isMap(rootNode)) {
    issues.push({ severity: "error", code: "world-events-root", section: "world-events", message: "world-events must be a mapping." });
    return issues;
  }
  const root = rootNode.toJSON() as unknown;
  if (!mapping(root)) return issues;
  if (root.definitions === undefined) {
    if (Object.keys(root).length > 0) issues.push({ severity: "error", code: "world-events-definitions", section: "world-events", message: "world-events.definitions must be a mapping when world-events contains settings." });
    return issues;
  }
  if (!mapping(root.definitions)) {
    issues.push({ severity: "error", code: "world-events-definitions", section: "world-events", message: "world-events.definitions must be a mapping of event IDs to definitions." });
    return issues;
  }

  const fullConfig = document.toJSON() as unknown;
  const fullRoot = mapping(fullConfig) ? fullConfig : {};
  const exploration = mapping(fullRoot.exploration) ? fullRoot.exploration : {};
  const regionMap = mapping(exploration.regions) ? exploration.regions : {};
  const regionIds = new Set(Object.keys(regionMap).map((key) => key.toLowerCase()));
  const currencies = new Set(sectionEntries(fullConfig, "economy").flatMap(([key, value]) => key === "currencies" && mapping(value) ? Object.keys(value).map((id) => id.toLowerCase()) : []));
  currencies.add("gold"); // EconomyConfiguration always registers the compatibility gold currency.
  const normalizedIds = new Set<string>();
  for (const [id, raw] of Object.entries(root.definitions)) {
    const path = "world-events.definitions." + id;
    const normalizedId = id.toLowerCase();
    if (!idPattern.test(normalizedId)) issues.push({ severity: "error", code: "world-event-id", section: "world-events", message: path + " must use a 2–64 character ID containing letters, numbers, underscores, or hyphens." });
    if (normalizedIds.has(normalizedId)) issues.push({ severity: "error", code: "world-event-duplicate-id", section: "world-events", message: path + " duplicates another event ID after Aetheriam's lowercase normalization." });
    normalizedIds.add(normalizedId);
    if (!mapping(raw)) {
      issues.push({ severity: "error", code: "world-event-shape", section: "world-events", message: path + " must be a mapping." });
      continue;
    }
    for (const key of Object.keys(raw)) if (!supportedEventKeys.has(key)) issues.push({ severity: "error", code: "world-event-unknown-setting", section: "world-events", message: path + "." + key + " is not supported by the current Aetheriam WorldEventConfiguration loader." });
    const region = raw.region;
    if (!text(region)) issues.push({ severity: "error", code: "world-event-region", section: "world-events", message: path + ".region must reference a configured exploration region." });
    else if (!regionIds.has(region.toLowerCase())) issues.push({ severity: "error", code: "world-event-region-reference", section: "world-events", message: path + ".region references unknown exploration region " + region + "." });
    if (!text(raw.title ?? id)) issues.push({ severity: "error", code: "world-event-title", section: "world-events", message: path + ".title must be nonblank." });
    if (raw.description !== undefined && typeof raw.description !== "string") issues.push({ severity: "error", code: "world-event-description", section: "world-events", message: path + ".description must be text." });
    const trigger = raw.trigger ?? "SCHEDULED";
    const normalizedTrigger = typeof trigger === "string" ? trigger.toUpperCase() : "";
    if (!triggers.has(normalizedTrigger)) {
      issues.push({ severity: "error", code: "world-event-trigger", section: "world-events", message: path + ".trigger must be SCHEDULED, DYNAMIC, or BOTH." });
    }
    const validTrigger = triggers.has(normalizedTrigger);
    const target = raw["target-entity"] ?? "ZOMBIE";
    if (!text(target)) issues.push({ severity: "error", code: "world-event-target", section: "world-events", message: path + ".target-entity must be a Bukkit living non-player entity type." });
    else if (["PLAYER", "UNKNOWN"].includes(target.toUpperCase())) issues.push({ severity: "error", code: "world-event-target-player", section: "world-events", message: path + ".target-entity cannot be PLAYER or UNKNOWN." });
    for (const key of ["trigger-count", "objective-count"]) {
      const amount = raw[key] ?? (key === "trigger-count" ? 5 : 10);
      if (!integer(amount, 1, 10000)) issues.push({ severity: "error", code: "world-event-count", section: "world-events", message: path + "." + key + " must be an integer from 1 to 10,000." });
    }
    const interval = raw["schedule-interval-seconds"] ?? 0;
    if (!integer(interval, 0, 604800)) issues.push({ severity: "error", code: "world-event-interval", section: "world-events", message: path + ".schedule-interval-seconds must be an integer from 0 to 604,800." });
    else if (typeof interval === "number" && validTrigger && (normalizedTrigger === "SCHEDULED" || normalizedTrigger === "BOTH") && interval < 60) issues.push({ severity: "error", code: "world-event-interval-minimum", section: "world-events", message: path + ".schedule-interval-seconds must be at least 60 for SCHEDULED or BOTH triggers." });
    const duration = raw["duration-seconds"] ?? 900;
    if (!integer(duration, 1, 604800)) issues.push({ severity: "error", code: "world-event-duration", section: "world-events", message: path + ".duration-seconds must be an integer from 1 to 604,800." });
    const aftermath = raw["aftermath-seconds"] ?? 300;
    if (!integer(aftermath, 0, 604800)) issues.push({ severity: "error", code: "world-event-aftermath", section: "world-events", message: path + ".aftermath-seconds must be an integer from 0 to 604,800." });
    for (const key of ["experience-reward", "currency-reward"]) {
      const amount = raw[key] ?? 0;
      if (!integer(amount, 0, 1000000000)) issues.push({ severity: "error", code: "world-event-reward", section: "world-events", message: path + "." + key + " must be an integer from 0 to 1,000,000,000." });
    }
    const currencyId = raw["currency-id"] ?? "gold";
    if (typeof currencyId !== "string" || !currencyPattern.test(currencyId.toLowerCase())) issues.push({ severity: "error", code: "world-event-currency-id", section: "world-events", message: path + ".currency-id must be a 2–32 character currency ID." });
    else if (currencies.size > 0 && !currencies.has(currencyId.toLowerCase())) issues.push({ severity: "error", code: "world-event-currency-reference", section: "world-events", message: path + ".currency-id references an economy currency that is not configured." });
    if (raw["aftermath-message"] !== undefined && typeof raw["aftermath-message"] !== "string") issues.push({ severity: "error", code: "world-event-aftermath-message", section: "world-events", message: path + ".aftermath-message must be text." });
  }
  return issues;
}
