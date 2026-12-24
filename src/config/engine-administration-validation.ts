import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const mapping = (value: unknown): value is Mapping => value !== null && typeof value === "object" && !Array.isArray(value);
const issue = (code: string, message: string): ValidationIssue => ({ severity: "error", code, section: "engine", message });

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
    node.items.forEach((item,index) => duplicates(item,path + "[" + index + "]",found));
  }
}

export function validateEngineAdministrationConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];
  const roots = document.contents.items.filter(pair => isScalar(pair.key) && String(pair.key.value) === "engine");
  if (roots.length > 1) return [issue("engine-admin-duplicate-root","The engine mapping appears more than once. Resolve duplicate roots manually before editing.")];
  if (!roots.length) return [];
  const duplicateKeys: string[] = [];
  duplicates(roots[0]?.value,"engine",duplicateKeys);
  if (duplicateKeys.length) return [issue("engine-admin-duplicate-nested","Duplicate YAML mapping key(s): " + [...new Set(duplicateKeys)].join(", ") + ". Resolve duplicates manually before editing.")];
  if (!isMap(roots[0]?.value)) return [issue("engine-admin-root","engine must be a mapping.")];
  const raw = roots[0]?.value?.toJSON?.() as unknown;
  if (!mapping(raw)) return [];
  const issues: ValidationIssue[] = [];
  for (const key of ["debug","admin-alerts"]) {
    if (raw[key] !== undefined && typeof raw[key] !== "boolean") issues.push(issue("engine-admin-boolean","engine." + key + " must be true or false."));
  }
  if (raw["debug-categories"] !== undefined) {
    if (!Array.isArray(raw["debug-categories"])) issues.push(issue("engine-admin-categories","engine.debug-categories must be a YAML list of category strings."));
    else if (raw["debug-categories"].some(value => typeof value !== "string" || !value.trim()))
      issues.push(issue("engine-admin-category-value","Every engine.debug-categories entry must be a non-empty string."));
  }
  return issues;
}
