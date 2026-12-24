import JSZip from "jszip";
import { isMap, isScalar, parseDocument } from "yaml";
import { CONFIG_SECTIONS, getConfigSection } from "./registry";
import { normalizeConfigPath, assertUniqueConfigPaths } from "./import-integrity";
import { validateCombatConfiguration } from "./combat-validation";
import { validateEquipmentConfiguration } from "./equipment-validation";
import { validateQuestStoryConfiguration } from "./quest-story-validation";
import { validateWorldExplorationConfiguration } from "./world-exploration-validation";
import { validateWorldEventConfiguration } from "./world-event-validation";
import { validateEnvironmentalEcologyConfiguration } from "./environmental-ecology-validation";
import { validateDeathRecoveryConfiguration } from "./death-recovery-validation";
import { validateCompanionConfiguration } from "./companion-validation";
import { validateIdentityConfiguration } from "./identity-validation";
import { validateWorldEnvironmentConfiguration } from "./world-environment-validation";
import { validateSocialCommunityConfiguration } from "./social-community-validation";
import { validateDatabasePersistenceConfiguration } from "./database-persistence-validation";
import { validateProfessionsCraftingConfiguration } from "./professions-crafting-validation";
import { validateMountConfiguration } from "./mount-validation";
import { validateNpcConfiguration } from "./npc-validation";
import { validateDungeonConfiguration } from "./dungeon-validation";
import { validatePlayerExperienceConfiguration } from "./player-experience-validation";
import { validateCharacterDevelopmentConfiguration } from "./character-development-validation";
import { validatePresentationConfiguration } from "./presentation-validation";
import { validateEngineAdministrationConfiguration } from "./engine-administration-validation";
import { validatePluginDescriptor } from "./integration-compatibility-validation";
import { validateModerationSecurityDescriptor } from "./security-moderation-validation";
import { validateDeploymentRecoveryDescriptor } from "./deployment-recovery-validation";

export type IssueSeverity = "error" | "warning" | "info";
export type ValidationIssue = {
  severity: IssueSeverity;
  code: string;
  message: string;
  section?: string;
};

export type ConfigSectionSummary = {
  key: string;
  label: string;
  category: string;
  known: boolean;
};

export type ImportedConfigFile = {
  path: string;
  content: string;
  sections: ConfigSectionSummary[];
  issues: ValidationIssue[];
  parseable: boolean;
};

const YAML_EXTENSIONS = /\.(yaml|yml)$/i;

function inspectYaml(path: string, content: string): ImportedConfigFile {
  const document = parseDocument(content, {
    uniqueKeys: false,
    prettyErrors: true,
    strict: false,
  });
  const issues: ValidationIssue[] = document.errors.map((error) => ({
    severity: "error",
    code: "yaml-parse",
    message: error.message,
  }));

  const sections: ConfigSectionSummary[] = [];
  if (isMap(document.contents)) {
    const seen = new Set<string>();
    for (const pair of document.contents.items) {
      const key = isScalar(pair.key) ? String(pair.key.value).trim() : "";
      if (!key) continue;
      const definition = getConfigSection(key);
      sections.push({
        key,
        label: definition?.label ?? key,
        category: definition?.category ?? "Unrecognized settings",
        known: Boolean(definition),
      });
      if (seen.has(key)) {
        issues.push({
          severity: "warning",
          code: "duplicate-key",
          section: key,
          message: `The top-level "${key}" section appears more than once. Both entries are retained in the imported YAML.`,
        });
      }
      seen.add(key);
      if (!definition) {
        issues.push({
          severity: "info",
          code: "unknown-section",
          section: key,
          message: `"${key}" is not in the current AetherForge section registry. It will be preserved unchanged.`,
        });
      }
    }
  } else if (document.contents !== null) {
    issues.push({
      severity: "error",
      code: "root-not-map",
      message: "The YAML document root must be a mapping of configuration sections.",
    });
  }

  return { path, content, sections, issues, parseable: document.errors.length === 0 && (document.contents === null || isMap(document.contents)) };
}

export async function importConfigurationFiles(files: File[]): Promise<ImportedConfigFile[]> {
  const imported: ImportedConfigFile[] = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      const archive = await JSZip.loadAsync(file);
      const entries = Object.values(archive.files)
        .filter((entry) => !entry.dir && YAML_EXTENSIONS.test(entry.name))
        .sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const path = normalizeConfigPath(entry.name);
        imported.push(inspectYaml(path, await entry.async("string")));
      }
    } else if (YAML_EXTENSIONS.test(file.name)) {
      const path = normalizeConfigPath(file.name);
      imported.push(inspectYaml(path, await file.text()));
    }
  }
  if (imported.length === 0) {
    throw new Error("No .yml or .yaml configuration files were found in the selected files.");
  }
  assertUniqueConfigPaths(imported.map((file) => file.path));
  return imported;
}

export function validateImportedFiles(files: ImportedConfigFile[]): ValidationIssue[] {
  return files.flatMap((file) => {
    const findings = [
      ...file.issues,
      ...(file.parseable ? [
        ...validateCombatConfiguration(file.content),
        ...validateEquipmentConfiguration(file.content),
        ...validateQuestStoryConfiguration(file.content),
        ...validateWorldExplorationConfiguration(file.content),
        ...validateWorldEventConfiguration(file.content),
        ...validateEnvironmentalEcologyConfiguration(file.content),
        ...validateDeathRecoveryConfiguration(file.content),
        ...validateCompanionConfiguration(file.content),
        ...validateIdentityConfiguration(file.content),
        ...validateWorldEnvironmentConfiguration(file.content),
        ...validateSocialCommunityConfiguration(file.content),
        ...validateDatabasePersistenceConfiguration(file.content),
        ...validateProfessionsCraftingConfiguration(file.content),
        ...validateMountConfiguration(file.content),
        ...validateNpcConfiguration(file.content),
        ...validateDungeonConfiguration(file.content),
        ...validatePlayerExperienceConfiguration(file.content),
        ...validateCharacterDevelopmentConfiguration(file.content),
        ...validatePresentationConfiguration(file.content),
        ...validateEngineAdministrationConfiguration(file.content),
        ...validatePluginDescriptor(file),
        ...validateModerationSecurityDescriptor(file),
        ...validateDeploymentRecoveryDescriptor(file),
      ] : []),
    ];
    return findings.map((issue) => ({
      ...issue,
      message: `${file.path}: ${issue.message}`,
    }));
  });
}

export async function createConfigurationArchive(files: ImportedConfigFile[]): Promise<Blob> {
  assertUniqueConfigPaths(files.map((file) => file.path));
  const archive = new JSZip();
  for (const file of files) archive.file(normalizeConfigPath(file.path), file.content);
  return archive.generateAsync({ type: "blob", compression: "DEFLATE" });
}

export function getKnownSectionCount(files: ImportedConfigFile[]): number {
  return files.reduce((count, file) => count + file.sections.filter((section) => section.known).length, 0);
}

export function getUnknownSectionCount(files: ImportedConfigFile[]): number {
  return files.reduce((count, file) => count + file.sections.filter((section) => !section.known).length, 0);
}

export function getRegistrySectionCount(): number {
  return CONFIG_SECTIONS.length;
}
