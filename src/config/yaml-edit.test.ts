import { describe, expect, it } from "vitest";
import { parseDocument } from "yaml";
import { deleteYamlValue, readYamlMapEntries, readYamlValue, updateYamlValue } from "./yaml-edit";
import { validateCombatConfiguration } from "./combat-validation";

describe("visual YAML editing", () => {
  it("updates a nested combat setting while retaining comments and unsupported sections", () => {
    const source = [
      "# keep the file header",
      "combat:",
      "  # preserve this note",
      "  critical-chance: 0.0",
      "  resources:",
      "    mana-maximum: 100.0",
      "custom-extension:",
      "  plugin-setting: untouched",
      "",
    ].join("\n");
    const updated = updateYamlValue(source, ["combat", "critical-chance"], 0.15);
    expect(readYamlValue(updated, ["combat", "critical-chance"])).toBe(0.15);
    expect(updated).toContain("# keep the file header");
    expect(updated).toContain("# preserve this note");
    expect(readYamlValue(updated, ["custom-extension", "plugin-setting"])).toBe("untouched");
  });

  it("refuses to edit a duplicated mapping key rather than choosing one silently", () => {
    const source = "combat:\n  critical-chance: 0.1\n  critical-chance: 0.2\n";
    expect(() => updateYamlValue(source, ["combat", "critical-chance"], 0.3)).toThrow(/duplicated/);
  });

  it("deletes only the selected mapping entry", () => {
    const source = "abilities:\n  arc-bolt:\n    maximum-range: 18\n    area-radius: 4\n    targeting-mode: AREA\n  frost-bolt:\n    maximum-range: 12\n";
    const updated = deleteYamlValue(source, ["abilities", "arc-bolt", "area-radius"]);
    expect(readYamlValue(updated, ["abilities", "arc-bolt", "area-radius"])).toBeUndefined();
    expect(readYamlValue(updated, ["abilities", "arc-bolt", "maximum-range"])).toBe(18);
    expect(readYamlValue(updated, ["abilities", "frost-bolt", "maximum-range"])).toBe(12);
  });

  it("lists ability IDs and values from YAML mappings", () => {
    const source = "abilities:\n  arc-bolt:\n    maximum-range: 18\n";
    expect(readYamlMapEntries(source, ["abilities"])).toEqual([["arc-bolt", { "maximum-range": 18 }]]);
  });
});

describe("Aetheriam combat schema validation", () => {
  it("accepts the maintained combat defaults and a valid ability definition", () => {
    const source = [
      "combat:",
      "  enabled: true",
      "  critical-chance: 0",
      "  critical-multiplier: 2",
      "  maximum-resistance: 0.85",
      "  global-cooldown-ticks: 0",
      "  resources:",
      "    mana-maximum: 100",
      "    stamina-maximum: 100",
      "    mana-regeneration-per-second: 2",
      "    stamina-regeneration-per-second: 5",
      "    death-policy: KEEP",
      "  attributes:",
      "    strength-physical-damage-per-point: 0.01",
      "abilities:",
      "  arc-bolt:",
      "    maximum-range: 18",
      "    allow-friendly-fire: false",
      "    require-line-of-sight: true",
      "    cooldown-ticks: 40",
      "    resource-type: MANA",
      "    resource-cost: 12",
      "    targeting-mode: AUTO",
    ].join("\n");
    expect(validateCombatConfiguration(source)).toEqual([]);
  });

  it("flags values outside Aetheriam's combat ranges", () => {
    const issues = validateCombatConfiguration("combat:\n  critical-chance: 1.0\n  maximum-resistance: 1.0\n  global-cooldown-ticks: -1\n");
    expect(issues.map((issue) => issue.message)).toEqual(expect.arrayContaining([
      expect.stringContaining("critical-chance"),
      expect.stringContaining("maximum-resistance"),
      expect.stringContaining("global-cooldown-ticks"),
    ]));
  });

  it("enforces ability requirements and AREA radius rules", () => {
    const issues = validateCombatConfiguration("abilities:\n  area-burst:\n    maximum-range: 12\n    allow-friendly-fire: false\n    require-line-of-sight: true\n    cooldown-ticks: 10\n    resource-type: NONE\n    resource-cost: 2\n    targeting-mode: AREA\n");
    expect(issues.some((issue) => issue.message.includes("resource-cost"))).toBe(true);
    expect(issues.some((issue) => issue.message.includes("area-radius"))).toBe(true);
  });

  it("reports unsupported combat settings instead of silently accepting them", () => {
    const issues = validateCombatConfiguration("combat:\n  invented-option: true\n");
    expect(issues.some((issue) => issue.message.includes("invented-option"))).toBe(true);
  });
});
