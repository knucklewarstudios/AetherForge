import { describe, expect, it } from "vitest";
import { validateMountConfiguration } from "./mount-validation";

describe("mount configuration validation", () => {
  it("accepts the shipped empty mount schema and a valid mount", () => {
    expect(validateMountConfiguration("mounts:\n  definitions: {}\n  cosmetics: {}\n  acquisition: { quest-rewards: {}, region-rewards: {}, recipe-rewards: {}, vendor-offers: {} }\n  restrictions: { combat-lockout-seconds: 10, block-in-dungeons: true, blocked-worlds: [], blocked-regions: [] }\n")).toEqual([]);
    expect(validateMountConfiguration("mounts:\n  definitions:\n    trail-horse: { name: Trail Horse, type: GROUND, entity-type: HORSE, speed: 0.35, storage-slots: 9 }\n")).toEqual([]);
  });
  it("validates mount type, entity compatibility, speed and storage", () => {
    const issues = validateMountConfiguration("mounts:\n  definitions:\n    sky-horse: { name: Sky Horse, type: FLYING, entity-type: HORSE, speed: 2, storage-slots: 10 }\n");
    expect(issues.map(value => value.code)).toEqual(expect.arrayContaining(["mounts-flying-entity", "mounts-speed", "mounts-storage"]));
  });
  it("validates cosmetics and mount references", () => {
    const issues = validateMountConfiguration("mounts:\n  definitions:\n    trail-horse: { name: Trail Horse }\n  cosmetics:\n    ember: { name: Ember, particle: 4, mounts: [missing], required-ride-ticks: -1 }\n");
    expect(issues.map(value => value.code)).toEqual(expect.arrayContaining(["mounts-particle", "mounts-cosmetic-reference", "mounts-cosmetic-ticks"]));
  });
  it("validates acquisition references and vendor prices", () => {
    const issues = validateMountConfiguration("mounts:\n  definitions:\n    trail-horse: { name: Trail Horse }\n  acquisition:\n    quest-rewards: { first-ride: missing }\n    vendor-offers:\n      stable-master: { trail-horse: 0, missing: 5 }\n");
    expect(issues.map(value => value.code)).toEqual(expect.arrayContaining(["mounts-reward-reference", "mounts-vendor-offer"]));
  });
  it("validates restrictions and rejects unsupported loader keys", () => {
    const issues = validateMountConfiguration("mounts:\n  unsupported: true\n  restrictions: { combat-lockout-seconds: 5000, block-in-dungeons: yes, blocked-worlds: nope }\n");
    expect(issues.map(value => value.code)).toEqual(expect.arrayContaining(["mounts-unknown-key", "mounts-lockout", "mounts-restriction-list"]));
  });
  it("locks duplicate roots and nested mappings", () => {
    expect(validateMountConfiguration("mounts: {}\nmounts: {}\n")[0]?.code).toBe("mounts-duplicate-root");
    expect(validateMountConfiguration("mounts:\n  definitions: {}\n  definitions: {}\n")[0]?.code).toBe("mounts-duplicate-nested");
  });
});
