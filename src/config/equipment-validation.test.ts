import { describe, expect, it } from "vitest";
import { validateEquipmentConfiguration } from "./equipment-validation";

describe("equipment configuration validation", () => {
  it("accepts valid item requirements and progression definitions", () => {
    const issues = validateEquipmentConfiguration(`equipment:
  items:
    DIAMOND_HELMET:
      slot: HEAD
      rarity: EPIC
      minimum-level: 12
      minimum-attributes:
        VITALITY: 5
      minimum-durability-percent: 20
  progression:
    maximum-upgrade-level: 10
    maximum-sockets-per-item: 3
    upgrade-modifiers-per-level:
      damage: 1.5
    prefixes:
      keen:
        weight: 2
        modifiers:
          critical_chance: 0.02
    enchantments:
      focus:
        maximum-level: 3
        modifiers-per-level:
          critical_multiplier: 0.1
    upgrade-costs:
      1:
        currency-units: 50
        materials:
          DIAMOND: 2
`);
    expect(issues).toEqual([]);
  });

  it("reports invalid slots, rarity, bounds, and modifier values", () => {
    const issues = validateEquipmentConfiguration(`equipment:
  items:
    DIAMOND_HELMET:
      slot: BODY
      rarity: MYTHIC
      minimum-level: 101
      minimum-durability-percent: 120
  progression:
    maximum-upgrade-level: 101
    maximum-sockets-per-item: 17
    upgrade-modifiers-per-level:
      Damage: NaN
`);
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining([
      "equipment-slot", "equipment-rarity", "equipment-level", "equipment-durability",
      "equipment-upgrade-limit", "equipment-socket-limit", "equipment-modifier",
    ]));
  });

  it("does not choose between duplicate equipment roots", () => {
    const issues = validateEquipmentConfiguration("equipment: {}\nequipment: {}\n");
    expect(issues).toHaveLength(1);
    expect(issues[0]?.code).toBe("equipment-duplicate-root");
  });
});
