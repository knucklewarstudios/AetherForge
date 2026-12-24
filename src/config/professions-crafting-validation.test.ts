import { describe, expect, it } from "vitest";
import { validateProfessionsCraftingConfiguration } from "./professions-crafting-validation";
describe("professions and crafting validation", () => {
  it("accepts shipped profession definitions and omitted recipe definitions", () => {
    expect(validateProfessionsCraftingConfiguration("professions:\n  definitions:\n    mining:\n      name: Mining\n      type: GATHERING\n      experience-per-action: 10\n      mastery-experience-bonus-per-level: 0.01\n      currency-reward-id: gold\n      currency-reward-per-action: 1\n      gather-materials: [COAL_ORE]\n    smithing:\n      name: Smithing\n      type: CRAFTING\n      craft-materials: [IRON_INGOT]\ncrafting:\n  recipes: {}\n")).toEqual([]);
  });
  it("validates profession IDs, types, ranges and gathering requirements", () => {
    const issues = validateProfessionsCraftingConfiguration("professions:\n  definitions:\n    BAD: { name: '', type: UNKNOWN, experience-per-action: -1, mastery-experience-bonus-per-level: 0.5 }\n    gatherer: { name: Miner, type: GATHERING }\n");
    expect(issues.map(x => x.code)).toEqual(expect.arrayContaining(["profession-id", "profession-name", "profession-type", "profession-xp", "profession-mastery", "profession-gather-materials"]));
  });
  it("validates shaped recipes, discovery materials and profession references", () => {
    const issues = validateProfessionsCraftingConfiguration("professions:\n  definitions: {}\ncrafting:\n  recipes:\n    tool: { type: SHAPED, result: IRON_AXE, amount: 1, shape: [II, IS], ingredients: { I: IRON_INGOT }, discover-on-gather: [], profession: missing }\n");
    expect(issues.map(x => x.code)).toEqual(expect.arrayContaining(["recipe-discovery", "recipe-profession", "recipe-missing-symbol"]));
  });
  it("validates shapeless recipes and supported types", () => {
    const issues = validateProfessionsCraftingConfiguration("crafting:\n  recipes:\n    soup: { type: SHAPELESS, result: MUSHROOM_STEW, ingredients: [BROWN_MUSHROOM], discover-on-gather: [OAK_LOG] }\n");
    expect(issues).toEqual([]);
  });
  it("locks duplicate roots and nested mappings", () => {
    expect(validateProfessionsCraftingConfiguration("professions: {}\nprofessions: {}\n")[0]?.code).toBe("professions-crafting-duplicate-root");
    expect(validateProfessionsCraftingConfiguration("crafting:\n  recipes: {}\n  recipes: {}\n")[0]?.code).toBe("professions-crafting-duplicate-key");
  });
  it("rejects unsupported loader keys", () => {
    expect(validateProfessionsCraftingConfiguration("professions:\n  unsupported: true\n")[0]?.code).toBe("profession-root-key");
  });
});
