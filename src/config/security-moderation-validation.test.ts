import { describe, expect, it } from "vitest";
import { validateModerationSecurityDescriptor } from "./security-moderation-validation";
import type { ImportedConfigFile } from "./engine";

function file(path: string, content: string, parseable = true): ImportedConfigFile {
  return { path, content, parseable, sections: [], issues: [] };
}

const valid = `name: Aetheriam
version: '0.2.305'
main: studios.knucklewar.aetheriam.Aetheriam
commands:
  report:
    description: Player reports
  moderation:
    description: Staff moderation
permissions:
  aetheriam.moderation.manage:
    description: Manage moderation
    default: op
  aetheriam.moderation.alerts:
    description: Receive movement alerts
    default: op
`;

describe("validateModerationSecurityDescriptor", () => {
  it("ignores non-descriptor files", () => {
    expect(validateModerationSecurityDescriptor(file("config.yml", valid))).toEqual([]);
  });

  it("ignores plugin descriptors for other plugins", () => {
    expect(validateModerationSecurityDescriptor(file("plugin.yml", valid.replace("name: Aetheriam", "name: OtherPlugin")))).toEqual([]);
  });

  it("accepts the maintained Aetheriam moderation permission contract", () => {
    expect(validateModerationSecurityDescriptor(file("plugin.yml", valid))).toEqual([]);
  });

  it("reports missing moderation permissions and commands", () => {
    const content = `name: Aetheriam
version: '0.2.305'
main: example.Main
commands: {}
permissions: {}
`;
    const codes = validateModerationSecurityDescriptor(file("plugin.yml", content)).map(item => item.code);
    expect(codes).toEqual([
      "moderation-permission-missing",
      "moderation-permission-missing",
      "moderation-command-missing",
      "report-command-missing",
    ]);
  });

  it("requires both moderation permissions to default to operators", () => {
    const content = valid.replace("default: op", "default: true").replace("default: op", "default: false");
    expect(validateModerationSecurityDescriptor(file("plugin.yml", content)).map(item => item.code)).toEqual([
      "moderation-permission-default",
      "moderation-permission-default",
    ]);
  });

  it("flags blanket command permissions that bypass intended subcommand/report behavior", () => {
    const content = valid.replace("  moderation:\n    description: Staff moderation", "  moderation:\n    permission: aetheriam.moderation.manage\n    description: Staff moderation")
      .replace("  report:\n    description: Player reports", "  report:\n    permission: aetheriam.moderation.manage\n    description: Player reports");
    expect(validateModerationSecurityDescriptor(file("plugin.yml", content)).map(item => item.code)).toEqual([
      "moderation-command-blanket-permission",
      "report-command-permission",
    ]);
  });

  it("locks duplicate descriptor mappings", () => {
    const content = valid + "permissions:\n  aetheriam.moderation.manage:\n    default: false\n";
    const issues = validateModerationSecurityDescriptor(file("plugin.yml", content));
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("error");
    expect(issues[0].code).toBe("moderation-descriptor-duplicate-keys");
  });

  it("does not inspect invalid YAML", () => {
    expect(validateModerationSecurityDescriptor(file("plugin.yml", "name: [", false))).toEqual([]);
  });
});
