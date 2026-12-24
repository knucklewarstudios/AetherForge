import { describe, expect, it } from "vitest";
import { validateCompanionConfiguration } from "./companion-validation";
const wrap=(body:string)=>"companions:\n"+body;
describe("companion configuration validation",()=>{
 it("accepts a valid cosmetic and functional companion",()=>{
  const yaml=wrap("  definitions:\n    woodland-cat:\n      name: Woodland Cat\n      type: COSMETIC\n      entity-type: CAT\n    guardian-wolf:\n      name: Guardian Wolf\n      type: FUNCTIONAL\n      entity-type: WOLF\n      abilities:\n        bite:\n          damage: 5\n          range: 3\n          cooldown-ticks: 40\n  cosmetics: {}\n  acquisition:\n    quest-rewards: {}\n    region-rewards: {}\n    recipe-rewards: {}\n    vendor-offers: {}\n    drop-rewards: {}\n  restrictions:\n    combat-lockout-seconds: 10\n");
  expect(validateCompanionConfiguration(yaml)).toEqual([]);
 });
 it("rejects unsupported entity types and invalid storage sizes",()=>{
  const issues=validateCompanionConfiguration(wrap("  definitions:\n    bad-pet:\n      name: Bad Pet\n      type: COSMETIC\n      entity-type: ENDER_DRAGON\n      storage-slots: 10\n"));
  expect(issues.some(x=>x.code==="companions-entity")).toBe(true);
  expect(issues.some(x=>x.code==="companions-storage")).toBe(true);
 });
 it("enforces functional ability requirements and cosmetic restrictions",()=>{
  const issues=validateCompanionConfiguration(wrap("  definitions:\n    fighter-pet:\n      name: Fighter\n      type: FUNCTIONAL\n      entity-type: WOLF\n      abilities: {}\n    pretty-pet:\n      name: Pretty\n      type: COSMETIC\n      entity-type: CAT\n      abilities:\n        slash:\n          damage: 2\n"));
  expect(issues.some(x=>x.code==="companions-functional-abilities")).toBe(true);
  expect(issues.some(x=>x.code==="companions-cosmetic-abilities")).toBe(true);
 });
 it("validates species references in cosmetics and acquisition rewards",()=>{
  const issues=validateCompanionConfiguration(wrap("  definitions:\n    fox-pet:\n      name: Fox\n      type: COSMETIC\n      entity-type: FOX\n  cosmetics:\n    glow:\n      name: Glow\n      species: [missing-pet]\n  acquisition:\n    quest-rewards:\n      first-quest: missing-pet\n"));
  expect(issues.some(x=>x.code==="companions-cosmetic-species-ref")).toBe(true);
  expect(issues.some(x=>x.code==="companions-reward-ref")).toBe(true);
 });
 it("locks editing when nested mappings are duplicated",()=>{
  const issues=validateCompanionConfiguration("companions:\n  definitions: {}\n  definitions: {}\n");
  expect(issues.some(x=>x.code==="companions-duplicate-nested")).toBe(true);
 });
 it("rejects unknown keys because the runtime loader is strict",()=>{
  const issues=validateCompanionConfiguration(wrap("  definitions:\n    pet-one:\n      name: Pet\n      type: COSMETIC\n      entity-type: WOLF\n      unknown-setting: true\n"));
  expect(issues.some(x=>x.code==="companions-unknown-key")).toBe(true);
 });
});
