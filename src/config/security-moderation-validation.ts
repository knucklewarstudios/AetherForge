import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ImportedConfigFile, ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const issue = (code: string, message: string, severity: ValidationIssue["severity"] = "warning"): ValidationIssue => ({
  severity,
  code,
  section: "security-moderation",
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

/** Reviews only Aetheriam's moderation-related descriptor contract. */
export function validateModerationSecurityDescriptor(
  file: Pick<ImportedConfigFile, "path" | "content" | "parseable">
): ValidationIssue[] {
  if (!isPluginDescriptor(file.path) || !file.parseable) return [];
  const document = parseDocument(file.content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];

  const raw = document.toJSON() as unknown;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return [];
  const descriptor = raw as Mapping;
  if (typeof descriptor.name !== "string" || descriptor.name.toLowerCase() !== "aetheriam") return [];

  const duplicates: string[] = [];
  findDuplicateKeys(document.contents, "", duplicates);
  if (duplicates.length) {
    return [issue(
      "moderation-descriptor-duplicate-keys",
      "Duplicate plugin.yml mapping key(s) make the moderation permission contract ambiguous: " +
        [...new Set(duplicates)].join(", ") + ". Resolve them manually before relying on this review.",
      "error"
    )];
  }

  const permissions = descriptor.permissions !== null && typeof descriptor.permissions === "object"
    ? descriptor.permissions as Mapping : {};
  const moderationManage = permissions["aetheriam.moderation.manage"];
  const moderationAlerts = permissions["aetheriam.moderation.alerts"];
  const commands = descriptor.commands !== null && typeof descriptor.commands === "object"
    ? descriptor.commands as Mapping : {};
  const moderationCommand = commands.moderation !== null && typeof commands.moderation === "object"
    ? commands.moderation as Mapping : {};
  const reportCommand = commands.report !== null && typeof commands.report === "object"
    ? commands.report as Mapping : {};
  const findings: ValidationIssue[] = [];

  for (const [name, entry] of [
    ["aetheriam.moderation.manage", moderationManage],
    ["aetheriam.moderation.alerts", moderationAlerts],
  ] as const) {
    if (entry === undefined) {
      findings.push(issue("moderation-permission-missing", `plugin.yml does not declare "${name}". The current Aetheriam runtime checks this permission node.`));
      continue;
    }
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      findings.push(issue("moderation-permission-shape", `Permission "${name}" must be a YAML mapping.`));
      continue;
    }
    if ((entry as Mapping).default !== "op") {
      findings.push(issue("moderation-permission-default", `Permission "${name}" is operator-only in the maintained Aetheriam descriptor; expected default: op.`));
    }
  }

  if (commands.moderation === undefined) {
    findings.push(issue("moderation-command-missing", 'plugin.yml does not declare the "moderation" command.'));
  } else if (moderationCommand.permission !== undefined) {
    findings.push(issue(
      "moderation-command-blanket-permission",
      'The "moderation" command should not have a descriptor-level permission. Aetheriam checks "aetheriam.moderation.manage" inside its command handler.'
    ));
  }

  if (commands.report === undefined) {
    findings.push(issue("report-command-missing", 'plugin.yml does not declare the "report" command.'));
  } else if (reportCommand.permission !== undefined) {
    findings.push(issue(
      "report-command-permission",
      'The "report" command is player-accessible in the maintained Aetheriam implementation and should not have a descriptor-level permission.'
    ));
  }

  return findings;
}
