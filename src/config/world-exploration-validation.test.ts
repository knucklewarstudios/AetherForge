import { describe, expect, it } from "vitest";
import { validateWorldExplorationConfiguration } from "./world-exploration-validation";

describe("world exploration configuration validation", () => {
  it("accepts source-shaped regions with bounds, discovery rewards, and disabled scaling", () => {
    expect(validateWorldExplorationConfiguration("exploration:\n  regions:\n    emerald-forest:\n      name: Emerald Forest\n      description: Woodland\n      world: world\n      bounds: { min-x: -500, max-x: -100, min-y: 0, max-y: 180, min-z: 200, max-z: 600 }\n      recommended-level: 12\n      discovery-xp: 100\n      discovery-currency: 25\n      discovery-currency-id: gold\n      enemy-scaling: { enabled: false, damage-per-level-difference: 0.02, minimum-damage-multiplier: 0.5, maximum-damage-multiplier: 2.0 }\n")).toEqual([]);
  });
  it("rejects invalid IDs, missing bounds, reversed coordinates, and invalid rewards", () => {
    const issues = validateWorldExplorationConfiguration("exploration:\n  regions:\n    BAD: { name: Bad, bounds: { min-x: 10, max-x: 0, min-z: 0, max-z: 0 }, recommended-level: 101, discovery-xp: -1 }\n");
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["exploration-region-id", "exploration-region-bound-order", "exploration-region-level", "exploration-region-reward"]));
  });
  it("validates enemy scaling constraints", () => {
    const issues = validateWorldExplorationConfiguration("exploration:\n  regions:\n    sample-region:\n      bounds: { min-x: 0, max-x: 1, min-z: 0, max-z: 1 }\n      enemy-scaling: { enabled: yes, damage-per-level-difference: 2, minimum-damage-multiplier: 3, maximum-damage-multiplier: 2 }\n");
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["exploration-scaling-enabled", "exploration-scaling-rate", "exploration-scaling-bounds"]));
  });
  it("does not choose between duplicate exploration roots or nested keys", () => {
    expect(validateWorldExplorationConfiguration("exploration: { regions: {} }\nexploration: { regions: {} }\n")[0]?.code).toBe("exploration-duplicate-root");
    expect(validateWorldExplorationConfiguration("exploration:\n  regions:\n    sample-region:\n      bounds: { min-x: 0, min-x: 1, max-x: 2, min-z: 0, max-z: 2 }\n")[0]?.code).toBe("exploration-duplicate-nested");
  });
  it("treats event-schedule as optional informational text", () => {
    expect(validateWorldExplorationConfiguration("exploration:\n  regions:\n    sample-region: { bounds: { min-x: 0, max-x: 1, min-z: 0, max-z: 1 }, event-schedule: 123 }\n").some((issue) => issue.code === "exploration-region-schedule")).toBe(true);
  });
});
