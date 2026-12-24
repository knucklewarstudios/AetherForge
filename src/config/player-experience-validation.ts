import { isMap, isScalar, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const mapping = (value: unknown): value is Mapping =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const issue = (code: string, message: string, severity: ValidationIssue["severity"] = "error"): ValidationIssue =>
  ({ severity, code, section: "player-experience", message });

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

function integer(value: unknown, minimum: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

const LOCALES = ["en-US", "es-ES", "fr-FR", "de-DE"] as const;
const SECTION_KEYS: Record<string, string[]> = {
  accessibility: ["default-locale", "tutorial-on-first-join"],
  hud: ["enabled", "update-interval-ticks"],
};

export function validatePlayerExperienceConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];

  const sections = ["accessibility", "hud", "notifications"];
  const roots = new Map<string, Mapping>();
  const issues: ValidationIssue[] = [];

  for (const name of sections) {
    const matches = document.contents.items.filter(
      pair => isScalar(pair.key) && String(pair.key.value) === name,
    );
    if (matches.length > 1) {
      issues.push(issue(name + "-duplicate-root", name + " appears more than once. Resolve duplicate roots manually before editing."));
      continue;
    }
    if (!matches.length) continue;

    const duplicateKeys: string[] = [];
    duplicates(matches[0]?.value, name, duplicateKeys);
    if (duplicateKeys.length) {
      issues.push(issue(name + "-duplicate-nested",
        "Duplicate YAML mapping key(s): " + [...new Set(duplicateKeys)].join(", ") + ". Resolve duplicates manually before editing."));
      continue;
    }
    if (!isMap(matches[0]?.value)) {
      issues.push(issue(name + "-root", name + " must be a mapping."));
      continue;
    }
    const raw = matches[0]!.value.toJSON();
    if (mapping(raw)) roots.set(name, raw);
  }

  for (const [section, raw] of roots) {
    if (section === "notifications") continue;
    const allowed = SECTION_KEYS[section] ?? [];
    for (const key of Object.keys(raw)) {
      if (!allowed.includes(key)) issues.push(issue(section + "-unknown-key", section + "." + key + " is not supported by Aetheriam."));
    }
  }

  const accessibility = roots.get("accessibility");
  if (accessibility) {
    if (accessibility["default-locale"] !== undefined) {
      const locale = accessibility["default-locale"];
      const canonical = typeof locale === "string"
        ? locale.trim().replace("_", "-").toLowerCase()
        : "";
      if (!LOCALES.some(value => value.toLowerCase() === canonical)) {
        issues.push(issue("accessibility-default-locale",
          "accessibility.default-locale must be one of the bundled locales: " + LOCALES.join(", ") + "."));
      }
    }
    if (accessibility["tutorial-on-first-join"] !== undefined
      && typeof accessibility["tutorial-on-first-join"] !== "boolean") {
      issues.push(issue("accessibility-tutorial-on-first-join",
        "accessibility.tutorial-on-first-join must be true or false."));
    }
  }

  const hud = roots.get("hud");
  if (hud) {
    if (hud.enabled !== undefined && typeof hud.enabled !== "boolean") {
      issues.push(issue("hud-enabled", "hud.enabled must be true or false."));
    }
    if (hud["update-interval-ticks"] !== undefined && !integer(hud["update-interval-ticks"], 20)) {
      issues.push(issue("hud-update-interval",
        "hud.update-interval-ticks must be a whole number of at least 20 ticks."));
    }
  }

  const notifications = roots.get("notifications");
  if (notifications && Object.keys(notifications).length > 0) {
    issues.push(issue("notifications-runtime-fixed",
      "Aetheriam currently does not read notifications configuration values. Notification history uses a fixed page size of 10 and the offline summary shows up to 3 records; these YAML values are preserved but do not change runtime behavior.",
      "info"));
  }

  return issues;
}
