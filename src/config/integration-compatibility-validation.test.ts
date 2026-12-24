import { describe, expect, it } from "vitest";
import { validatePluginDescriptor } from "./integration-compatibility-validation";
import type { ImportedConfigFile } from "./engine";

function file(path: string, content: string, parseable = true): ImportedConfigFile {
  return { path, content, parseable, sections: [], issues: [] };
}

describe("validatePluginDescriptor", () => {
  it("ignores ordinary configuration files", () => {
    expect(validatePluginDescriptor(file("config.yml", "name: not-a-plugin"))).toEqual([]);
  });

  it("accepts a valid Paper plugin descriptor with optional dependency lists", () => {
    const content = [
      "name: Example",
      "version: 1.0.0",
      "main: example.Plugin",
      "api-version: '1.21.11'",
      "depend: [WorldEdit]",
      "softdepend: [PlaceholderAPI]",
      "loadbefore: [OtherPlugin]",
      "provides: [ExampleAPI]",
      "libraries: [org.example:library:1.0.0]",
    ].join("\n");
    expect(validatePluginDescriptor(file("plugin.yml", content))).toEqual([]);
  });

  it("reports missing required descriptor fields", () => {
    const issues = validatePluginDescriptor(file("plugin.yml", "name: Example\n"));
    expect(issues.map(issue => issue.code)).toEqual([
      "plugin-yml-required-field",
      "plugin-yml-required-field",
    ]);
    expect(issues.map(issue => issue.message)).toEqual([
      'plugin.yml requires a non-empty "version" string.',
      'plugin.yml requires a non-empty "main" string.',
    ]);
  });

  it("requires dependency metadata to use lists of non-empty strings", () => {
    const content = [
      "name: Example",
      "version: 1.0.0",
      "main: example.Plugin",
      "depend: WorldEdit",
      "softdepend: [PlaceholderAPI, '']",
    ].join("\n");
    expect(validatePluginDescriptor(file("plugin.yml", content)).map(issue => issue.code)).toEqual([
      "plugin-yml-list-field",
      "plugin-yml-list-field",
    ]);
  });

  it("locks ambiguous duplicate descriptor mappings", () => {
    const content = [
      "name: Example",
      "version: 1.0.0",
      "main: example.Plugin",
      "depend: [WorldEdit]",
      "depend: [Vault]",
    ].join("\n");
    const issues = validatePluginDescriptor(file("plugin.yml", content));
    expect(issues).toHaveLength(1);
    expect(issues[0].code).toBe("plugin-yml-duplicate-keys");
  });

  it("rejects an empty plugin descriptor", () => {\n    const issues = validatePluginDescriptor(file("plugin.yml", ""));\n    expect(issues.map(issue => issue.code)).toEqual(["plugin-yml-root"]);\n  });\n\n  it("does not attempt descriptor validation after YAML parsing fails", () => {
    expect(validatePluginDescriptor(file("plugin.yml", "name: [", false))).toEqual([]);
  });

  it("recognizes plugin.yml nested in an imported archive path", () => {
    expect(validatePluginDescriptor(file("plugins/Aetheriam/plugin.yml", [
      "name: Aetheriam",
      "version: 0.2.305",
      "main: studios.knucklewar.aetheriam.Aetheriam",
    ].join("\n")))).toEqual([]);
  });
});
