import { describe, expect, it } from "vitest";
import { validateCharacterDevelopmentConfiguration } from "./character-development-validation";

describe("character development configuration validation", () => {
  it("accepts a source-backed progression, specialization, skill tree, and status effect configuration", () => {
    const yaml = `character-progression:
  skill-reset-fee: 100
specializations:
  definitions:
    spellblade:
      name: Spellblade
      description: A flexible combat path.
abilities:
  arc-bolt:
    maximum-range: 10
skill-trees:
  arcane:
    first-cast:
      ability: arc-bolt
      required-level: 1
      prerequisites: []
status-effects:
  definitions:
    battle-focus:
      category: BENEFICIAL
      stacking-policy: STACK_INTENSITY
      maximum-stacks: 3
  periodic:
    battle-focus:
      action: HEAL
      interval-ticks: 20
      amount-per-pulse: 1.5
      potency-scale: 0.5
      stack-scale: 0.25
      maximum-amount-per-pulse: 5
`;
    expect(validateCharacterDevelopmentConfiguration(yaml).filter(value => value.severity === "error")).toEqual([]);
  });

  it("rejects invalid progression fees and unsupported progression keys", () => {
    const issues = validateCharacterDevelopmentConfiguration("character-progression:\n  skill-reset-fee: 0\n  level-cap: 200\n");
    expect(issues.some(value => value.code === "progression-reset-fee")).toBe(true);
    expect(issues.some(value => value.code === "progression-unknown-level-cap")).toBe(true);
  });

  it("rejects invalid specialization IDs and field lengths", () => {
    const issues = validateCharacterDevelopmentConfiguration("specializations:\n  definitions:\n    Bad_ID:\n      name: ''\n      description: ok\n");
    expect(issues.some(value => value.code === "specialization-id")).toBe(true);
    expect(issues.some(value => value.code === "specialization-name")).toBe(true);
  });

  it("validates skill-tree ability references, prerequisite references, and cycles", () => {
    const yaml = `abilities:
  strike: {}
skill-trees:
  combat:
    first:
      ability: strike
      required-level: 1
      prerequisites: [second]
    second:
      ability: missing
      required-level: 2
      prerequisites: [first]
`;
    const issues = validateCharacterDevelopmentConfiguration(yaml);
    expect(issues.some(value => value.code === "node-ability-missing")).toBe(true);
    expect(issues.some(value => value.code === "tree-cycle")).toBe(true);
  });

  it("rejects unsupported status stacking and invalid periodic actions", () => {
    const yaml = `status-effects:
  definitions:
    stun:
      category: HARMFUL
      stacking-policy: IGNORE
    burn:
      category: HARMFUL
      stacking-policy: STACK_INTENSITY
      maximum-stacks: 0
  periodic:
    burn:
      action: DRAIN
      interval-ticks: 0
      amount-per-pulse: -1
`;
    const issues = validateCharacterDevelopmentConfiguration(yaml);
    expect(issues.some(value => value.code === "status-id")).toBe(true);
    expect(issues.some(value => value.code === "status-stacks")).toBe(true);
    expect(issues.some(value => value.code === "periodic-action")).toBe(true);
    expect(issues.some(value => value.code === "periodic-interval")).toBe(true);
  });

  it("validates an explicitly supplied damage type even for periodic healing", () => {\n    const yaml = `status-effects:\n  definitions:\n    regen: { category: BENEFICIAL, stacking-policy: REFRESH_DURATION }\n  periodic:\n    regen: { action: HEAL, interval-ticks: 20, amount-per-pulse: 1, damage-type: VOID }\n`;\n    expect(validateCharacterDevelopmentConfiguration(yaml).some(value => value.code === "periodic-damage-type")).toBe(true);\n  });\n\n  it("locks duplicate mappings instead of selecting a duplicate value", () => {
    const issues = validateCharacterDevelopmentConfiguration("specializations:\n  definitions: {}\n  definitions: {}\n");
    expect(issues.some(value => value.code === "specializations-duplicate-nested")).toBe(true);
  });
});
