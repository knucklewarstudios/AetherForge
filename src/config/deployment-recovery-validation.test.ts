import { describe, expect, it } from "vitest";
import { validateDeploymentRecoveryDescriptor } from "./deployment-recovery-validation";
import type { ImportedConfigFile } from "./engine";

function file(path: string, content: string, parseable = true): ImportedConfigFile {
  return { path, content, parseable, sections: [], issues: [] };
}

const valid = `name: Aetheriam
version: '0.2.305'
main: studios.knucklewar.aetheriam.Aetheriam
api-version: '1.21.11'
commands:
  aetheriam:
    description: Aetheriam engine diagnostics.
    usage: /aetheriam [update|status|performance|backup|backup-inspect|restore-stage|restore-inspect]
    permission: aetheriam.admin
permissions:
  aetheriam.admin:
    description: Allows access to Aetheriam administrative diagnostics.
    default: op
`;

describe("validateDeploymentRecoveryDescriptor", () => {
  it("ignores non-plugin configuration files", () => {
    expect(validateDeploymentRecoveryDescriptor(file("config.yml", valid))).toEqual([]);
  });

  it("ignores plugin descriptors for other plugins", () => {
    expect(validateDeploymentRecoveryDescriptor(file("plugin.yml", valid.replace("name: Aetheriam", "name: OtherPlugin")))).toEqual([]);
  });

  it("accepts the maintained Aetheriam diagnostics command contract", () => {
    expect(validateDeploymentRecoveryDescriptor(file("plugin.yml", valid))).toEqual([]);
  });

  it("reports a missing diagnostics command and admin permission", () => {
    const content = `name: Aetheriam
version: '0.2.305'
main: example.Main
commands: {}
permissions: {}
`;
    const codes = validateDeploymentRecoveryDescriptor(file("plugin.yml", content)).map(item => item.code);
    expect(codes).toEqual(["deployment-command-missing", "deployment-admin-permission-missing"]);
  });

  it("requires the diagnostics command to be operator protected", () => {
    const content = valid.replace("permission: aetheriam.admin", "permission: aetheriam.user")
      .replace("default: op", "default: true");
    expect(validateDeploymentRecoveryDescriptor(file("plugin.yml", content)).map(item => item.code)).toEqual([
      "deployment-command-permission", "deployment-admin-permission-default",
    ]);
  });

  it("flags missing documented maintenance and recovery command usage", () => {
    const content = valid.replace("[update|status|performance|backup|backup-inspect|restore-stage|restore-inspect]", "[status]");
    expect(validateDeploymentRecoveryDescriptor(file("plugin.yml", content)).filter(item => item.code === "deployment-command-usage")).toHaveLength(6);
  });

  it("requires numeric semantic release versions", () => {
    expect(validateDeploymentRecoveryDescriptor(file("plugin.yml", valid.replace("0.2.305", "v0.2.305"))).map(item => item.code)).toEqual([
      "deployment-version-format",
    ]);
  });

  it("locks duplicate plugin descriptor mappings", () => {
    const issues = validateDeploymentRecoveryDescriptor(file("plugin.yml", valid + "commands:\n  aetheriam: {}\n"));
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("error");
    expect(issues[0].code).toBe("deployment-descriptor-duplicate-keys");
  });

  it("does not inspect invalid YAML", () => {
    expect(validateDeploymentRecoveryDescriptor(file("plugin.yml", "name: [", false))).toEqual([]);
  });
});
