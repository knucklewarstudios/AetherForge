import { isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { ImportedConfigFile, ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const issue = (code: string, message: string, severity: ValidationIssue["severity"] = "warning"): ValidationIssue => ({
  severity, code, section: "deployment-recovery", message,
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

/** Checks the Aetheriam operator diagnostics command contract in plugin.yml. */
export function validateDeploymentRecoveryDescriptor(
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
      "deployment-descriptor-duplicate-keys",
      "Duplicate plugin.yml mapping key(s) make the deployment command contract ambiguous: " +
        [...new Set(duplicates)].join(", ") + ". Resolve them manually before relying on this review.",
      "error"
    )];
  }

  const findings: ValidationIssue[] = [];
  const commands = descriptor.commands !== null && typeof descriptor.commands === "object"
    ? descriptor.commands as Mapping : {};
  const command = commands.aetheriam !== null && typeof commands.aetheriam === "object"
    ? commands.aetheriam as Mapping : {};
  const permissions = descriptor.permissions !== null && typeof descriptor.permissions === "object"
    ? descriptor.permissions as Mapping : {};
  const admin = permissions["aetheriam.admin"] !== null && typeof permissions["aetheriam.admin"] === "object"
    ? permissions["aetheriam.admin"] as Mapping : {};

  if (commands.aetheriam === undefined) {
    findings.push(issue("deployment-command-missing", 'plugin.yml does not declare the "aetheriam" diagnostics command.'));
  } else {
    if (command.permission !== "aetheriam.admin") {
      findings.push(issue("deployment-command-permission", 'The "aetheriam" diagnostics command should require "aetheriam.admin".'));
    }
    const usage = typeof command.usage === "string" ? command.usage : "";
    for (const token of ["update", "status", "performance", "backup", "backup-inspect", "restore-stage", "restore-inspect"]) {
      if (!usage.includes(token)) {
        findings.push(issue("deployment-command-usage", `The "aetheriam" command usage does not document "${token}".`));
      }
    }
  }

  if (permissions["aetheriam.admin"] === undefined) {
    findings.push(issue("deployment-admin-permission-missing", 'plugin.yml does not declare "aetheriam.admin".'));
  } else {
    if (typeof admin.default !== "string" || admin.default.toLowerCase() !== "op") {
      findings.push(issue("deployment-admin-permission-default", '"aetheriam.admin" must default to "op" in the maintained Aetheriam descriptor.'));
    }
  }

  if (typeof descriptor.version !== "string" || !/^\\d+\\.\\d+\\.\\d+$/.test(descriptor.version)) {
    findings.push(issue("deployment-version-format", "Aetheriam release versions must use numeric major.minor.patch semantic versioning."));
  }

  return findings;
}
