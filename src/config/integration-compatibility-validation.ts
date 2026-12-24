import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ImportedConfigFile, ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const issue = (code: string, message: string): ValidationIssue => ({
  severity: "error",
  code,
  section: "integration-compatibility",
  message,
});

function isPluginDescriptor(path: string): boolean {
  return path.split(/[\\/]/).pop()?.toLowerCase() === "plugin.yml";
}

function findDuplicateKeys(node: unknown, path: string, found: string[]): void {
  if (isMap(node)) {
    const seen = new Set<string>();
    for (const pair of node.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : "";
      if (key && seen.has(key)) found.push(path ? path + "." + key : key);
      if (key) seen.add(key);
      findDuplicateKeys(pair.value, path && key ? path + "." + key : key || path, found);
    }
  } else if (isSeq(node)) {
    node.items.forEach((item, index) => findDuplicateKeys(item, path + "[" + index + "]", found));
  }
}

/**
 * Validates only Paper/Bukkit plugin.yml descriptors. It does not infer runtime
 * integrations from a descriptor or claim that a plugin JAR was inspected.
 */
export function validatePluginDescriptor(file: Pick<ImportedConfigFile, "path" | "content" | "parseable">): ValidationIssue[] {
  if (!isPluginDescriptor(file.path) || !file.parseable) return [];

  const document = parseDocument(file.content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length) return [];
  if (!isMap(document.contents)) return [issue("plugin-yml-root", "plugin.yml must contain a YAML mapping.")];

  const duplicates: string[] = [];
  findDuplicateKeys(document.contents, "", duplicates);
  if (duplicates.length) {
    return [issue(
      "plugin-yml-duplicate-keys",
      "Duplicate plugin.yml mapping key(s): " + [...new Set(duplicates)].join(", ") + ". Resolve them manually before relying on this descriptor."
    )];
  }

  const raw = document.toJSON() as unknown;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return [issue("plugin-yml-root", "plugin.yml must contain a YAML mapping.")];
  }

  const descriptor = raw as Mapping;
  const issues: ValidationIssue[] = [];
  for (const key of ["name", "version", "main"]) {
    if (typeof descriptor[key] !== "string" || !descriptor[key].trim()) {
      issues.push(issue("plugin-yml-required-field", `plugin.yml requires a non-empty "${key}" string.`));
    }
  }

  for (const key of ["depend", "softdepend", "loadbefore", "provides", "libraries"]) {
    const value = descriptor[key];
    if (value !== undefined && (!Array.isArray(value) || value.some(entry => typeof entry !== "string" || !entry.trim()))) {
      issues.push(issue("plugin-yml-list-field", `plugin.yml "${key}" must be a YAML list of non-empty strings.`));
    }
  }

  if (descriptor["api-version"] !== undefined &&
      typeof descriptor["api-version"] !== "string" &&
      typeof descriptor["api-version"] !== "number") {
    issues.push(issue("plugin-yml-api-version", 'plugin.yml "api-version" must be a scalar version value.'));
  }

  return issues;
}
