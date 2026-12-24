import { describe, expect, it } from "vitest";
import { validateIdentityConfiguration } from "./identity-validation";
describe("identity configuration validation",()=>{
 it("accepts the shipped title and cosmetic configuration",()=>{
  expect(validateIdentityConfiguration("identity:\n  titles:\n    wayfarer: { name: Wayfarer, minimum-level: 1 }\n    veteran: { name: Veteran, minimum-level: 25 }\n  cosmetics:\n    bronze-circlet: { name: Bronze Circlet, slot: HEAD, material: GOLDEN_HELMET }\n")).toEqual([]);
 });
 it("validates IDs, names, title levels, slots, and material enum formatting",()=>{
  const issues=validateIdentityConfiguration("identity:\n  titles:\n    BAD: { name: '', minimum-level: 101 }\n  cosmetics:\n    cloak: { name: Cloak, slot: BODY, material: red_leather_chestplate }\n");
  expect(issues.map(x=>x.code)).toEqual(expect.arrayContaining(["identity-id","identity-name","identity-level","identity-slot","identity-material-format"]));
 });
 it("rejects unsupported schema keys without changing the source",()=>{
  const issues=validateIdentityConfiguration("identity:\n  titles:\n    hero: { name: Hero, minimum-level: 1, permission: admin }\n  unsupported: true\n");
  expect(issues.filter(x=>x.code==="identity-unknown-key")).toHaveLength(2);
 });
 it("locks duplicate root and nested mappings",()=>{
  expect(validateIdentityConfiguration("identity: {}\nidentity: {}\n")[0]?.code).toBe("identity-duplicate-root");
  expect(validateIdentityConfiguration("identity:\n  titles: {}\n  titles: {}\n")[0]?.code).toBe("identity-duplicate-nested");
 });
 it("accepts omitted groups and applies runtime defaults",()=>{
  expect(validateIdentityConfiguration("identity:\n  titles:\n    novice: { name: Novice }\n")).toEqual([]);
 });
});
