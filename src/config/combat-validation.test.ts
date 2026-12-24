import { describe, expect, it } from "vitest";
import { validateCombatConfiguration } from "./combat-validation";

describe("validateCombatConfiguration skill trees and status effects", () => {
  it("accepts a skill tree that references configured abilities", () => {
    const issues = validateCombatConfiguration(`
abilities:
  arc-bolt:
    maximum-range: 18
    allow-friendly-fire: false
    require-line-of-sight: true
    cooldown-ticks: 40
    resource-type: MANA
    resource-cost: 12
skill-trees:
  mage:
    first:
      ability: arc-bolt
      required-level: 1
      prerequisites: []
`);
    expect(issues).toEqual([]);
  });

  it("reports unknown abilities, missing prerequisites, and prerequisite cycles", () => {
    const issues = validateCombatConfiguration(`
abilities: {}
skill-trees:
  fighter:
    first:
      ability: missing-ability
      required-level: 1
      prerequisites: [second]
    second:
      ability: another-missing-ability
      required-level: 2
      prerequisites: [first]
`);
    expect(issues.some(issue => issue.message.includes("references unknown ability"))).toBe(true);
    expect(issues.some(issue => issue.message.includes("contains a prerequisite cycle"))).toBe(true);
  });

  it("validates status-effect categories, stacking, and periodic actions", () => {
    const valid = validateCombatConfiguration(`
status-effects:
  definitions:
    poison:
      category: HARMFUL
      stacking-policy: STACK_INTENSITY
      maximum-stacks: 4
  periodic:
    poison:
      action: DAMAGE
      interval-ticks: 20
      amount-per-pulse: 2
      potency-scale: 0.5
      stack-scale: 0.25
      maximum-amount-per-pulse: 8
      damage-type: PHYSICAL
`);
    expect(valid).toEqual([]);

    const invalid = validateCombatConfiguration(`
status-effects:
  definitions:
    stun:
      category: HARMFUL
      stacking-policy: REFRESH_DURATION
      maximum-stacks: 3
    poison:
      category: UNKNOWN
      stacking-policy: STACK_INTENSITY
  periodic:
    poison:
      action: DAMAGE
      interval-ticks: 0
      amount-per-pulse: -1
      maximum-amount-per-pulse: 0
      damage-type: FIRE
`);
    expect(invalid.some(issue => issue.message.includes("built-in"))).toBe(true);
    expect(invalid.some(issue => issue.message.includes("category"))).toBe(true);
    expect(invalid.some(issue => issue.message.includes("interval-ticks"))).toBe(true);
    expect(invalid.some(issue => issue.message.includes("amount-per-pulse"))).toBe(true);
    expect(invalid.some(issue => issue.message.includes("damage-type"))).toBe(true);
  });

  it("locks duplicate top-level skill-tree and status-effect mappings", () => {
    const issues = validateCombatConfiguration(`
skill-trees: {}
skill-trees: {}
status-effects: {}
status-effects: {}
`);
    expect(issues.some(issue => issue.message.includes("skill-trees: top-level section is duplicated"))).toBe(true);
    expect(issues.some(issue => issue.message.includes("status-effects: top-level section is duplicated"))).toBe(true);
  });
});
