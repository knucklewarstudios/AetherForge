import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  createConfigurationArchive,
  importConfigurationFiles,
  validateImportedFiles,
} from "./engine";

function yamlFile(content: string, name = "config.yml"): File {
  return new File([content], name, { type: "text/yaml" });
}

describe("configuration import engine", () => {
  it("recognizes source-backed sections and preserves unknown sections", async () => {
    const source = "# keep this comment\ncombat:\n  enabled: true\nfuture-feature:\n  custom-value: 42\n";
    const [file] = await importConfigurationFiles([yamlFile(source)]);
    expect(file.sections.map((section) => section.key)).toEqual(["combat", "future-feature"]);
    expect(file.sections[0]?.known).toBe(true);
    expect(file.sections[1]?.known).toBe(false);
    expect(file.content).toBe(source);
    expect(file.issues.some((issue) => issue.code === "unknown-section")).toBe(true);
  });

  it("accepts duplicate top-level keys without dropping either entry", async () => {
    const source = "equipment:\n  first: true\nequipment:\n  second: true\n";
    const [file] = await importConfigurationFiles([yamlFile(source)]);
    expect(file.parseable).toBe(true);
    expect(file.sections.map((section) => section.key)).toEqual(["equipment", "equipment"]);
    expect(file.issues.filter((issue) => issue.code === "duplicate-key")).toHaveLength(1);
    expect(file.content).toBe(source);
  });

  it("rejects two imported files that would overwrite the same package path", async () => {
    await expect(importConfigurationFiles([
      yamlFile("combat: {}\n", "config.yml"),
      yamlFile("quests: {}\n", "CONFIG.yml"),
    ])).rejects.toThrow(/Duplicate configuration path/);
  });

  it("reports malformed YAML while retaining the original text", async () => {
    const source = "combat:\n  enabled: [true, false\n";
    const [file] = await importConfigurationFiles([yamlFile(source)]);
    expect(file.parseable).toBe(false);
    expect(file.issues.some((issue) => issue.severity === "error")).toBe(true);
    expect(file.content).toBe(source);
  });

  it("imports YAML files from ZIP archives and exports their original content", async () => {
    const source = "# preserve exactly\ncombat:\n  enabled: true\n";
    const zip = new JSZip();
    zip.file("plugins/Aetheriam/config.yml", source);
    const archiveBytes = await zip.generateAsync({ type: "uint8array" });
    const [file] = await importConfigurationFiles([
      new File([archiveBytes], "server-config.zip", { type: "application/zip" }),
    ]);
    expect(file.path).toBe("plugins/Aetheriam/config.yml");
    expect(file.content).toBe(source);

    const exported = await createConfigurationArchive([file]);
    const reopened = await JSZip.loadAsync(await exported.arrayBuffer());
    expect(await reopened.file(file.path)?.async("string")).toBe(source);
  });

  it("rejects an unsafe path when exporting a manually constructed workspace", async () => {
    await expect(createConfigurationArchive([{
      path: "../config.yml",
      content: "combat: {}\n",
      sections: [],
      issues: [],
      parseable: true,
    }])).rejects.toThrow(/Unsafe configuration path/);
  });

  it("aggregates validation findings with the originating file path", async () => {
    const [file] = await importConfigurationFiles([yamlFile("custom-root: {}\n")]);
    const issues = validateImportedFiles([file]);
    expect(issues[0]?.message).toContain("config.yml:");
  });

  it("includes source-backed quest and story findings in import validation", async () => {
    const source = [
      "quests:",
      "  definitions:",
      "    gather:",
      "      title: Gather",
      "      description: Gather logs",
      "      category: SIDE",
      "      objective: COLLECT",
      "      target: OAK_LOG",
      "      required-progress: 2",
    ].join("\n");
    const [file] = await importConfigurationFiles([yamlFile(source)]);
    const issues = validateImportedFiles([file]);
    expect(issues.some((issue) => issue.code === "quest-collect-runtime" && issue.severity === "warning")).toBe(true);
  });
});
