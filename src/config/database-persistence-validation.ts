import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const mapping = (value: unknown): value is Mapping =>
  value !== null && typeof value === "object" && !Array.isArray(value);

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

function issue(code: string, message: string): ValidationIssue {
  return { severity: "error", code, section: "database", message };
}

const filePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const synchronousModes = new Set(["FULL", "NORMAL", "OFF", "EXTRA"]);

export function validateDatabasePersistenceConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length > 0 || !isMap(document.contents)) return [];

  const roots = document.contents.items.filter(
    (pair) => isScalar(pair.key) && String(pair.key.value) === "database",
  );
  if (roots.length > 1) {
    return [issue("database-duplicate-root", "The database mapping appears more than once. Resolve duplicate roots manually before editing.")];
  }
  if (roots.length === 0) return [];

  const root = roots[0]?.value;
  const duplicateKeys: string[] = [];
  duplicates(root, "database", duplicateKeys);
  if (duplicateKeys.length > 0) {
    return [issue("database-duplicate-nested", "Duplicate YAML mapping key(s): " + [...new Set(duplicateKeys)].join(", ") + ". Resolve duplicates manually before editing.")];
  }
  if (!isMap(root)) return [issue("database-root", "database must be a mapping.")];

  const raw = root.toJSON() as unknown;
  if (!mapping(raw)) return [];

  const issues: ValidationIssue[] = [];
  for (const key of Object.keys(raw)) {
    if (!["file", "busy-timeout-ms", "synchronous"].includes(key)) {
      issues.push(issue("database-unknown-key", "database." + key + " is not supported by Aetheriam."));
    }
  }

  if (raw.file !== undefined) {
    if (typeof raw.file !== "string" || raw.file.trim().length === 0) {
      issues.push(issue("database-file", "database.file must be a non-empty filename."));
    } else if (!filePattern.test(raw.file) || raw.file.includes("..")) {
      issues.push(issue("database-file-format", "database.file must use 1–120 letters, digits, dots, underscores, or hyphens; consecutive dots are not allowed."));
    }
  }

  if (raw["busy-timeout-ms"] !== undefined) {
    const timeout = raw["busy-timeout-ms"];
    if (typeof timeout !== "number" || !Number.isSafeInteger(timeout) || timeout < 100 || timeout > 60_000) {
      issues.push(issue("database-busy-timeout", "database.busy-timeout-ms must be a whole number from 100 to 60000."));
    }
  }

  if (raw.synchronous !== undefined) {
    if (typeof raw.synchronous !== "string" || !synchronousModes.has(raw.synchronous.toUpperCase())) {
      issues.push(issue("database-synchronous", "database.synchronous must be FULL, NORMAL, OFF, or EXTRA."));
    }
  }

  return issues;
}
