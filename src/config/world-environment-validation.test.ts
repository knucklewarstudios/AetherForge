import { describe, expect, it } from "vitest";
import { validateWorldEnvironmentConfiguration } from "./world-environment-validation";
describe("world environment configuration validation", () => {
  it("accepts the shipped defaults, per-world rules, season length and hazard schema", () => {
    const source = `world-environment:
  defaults: { persistent-building: true, day-night-cycle: true, weather-cycle: false }
  worlds:
    resource_world: { day-night-cycle: false }
  season-length-days: 7
  hazards:
    ashlands:
      world: world
      bounds: { min-x: 100, max-x: 140, min-y: 50, max-y: 100, min-z: -40, max-z: 20 }
      damage: 2.0
      interval-ticks: 40
`;
    expect(validateWorldEnvironmentConfiguration(source)).toEqual([]);
  });
  it("validates booleans, world names, and season bounds", () => {
    const issues = validateWorldEnvironmentConfiguration("world-environment:\n  defaults: { day-night-cycle: yes }\n  worlds: { '': {} }\n  season-length-days: 366\n");
    expect(issues.map(x => x.code)).toEqual(expect.arrayContaining(["world-environment-boolean", "world-environment-world-name", "world-environment-season-length"]));
  });
  it("validates hazard IDs, required world, bounds, damage and interval", () => {
    const issues = validateWorldEnvironmentConfiguration(`world-environment:
  hazards:
    BAD:
      world: ""
      bounds: { min-x: 10, max-x: 1, min-y: 0, max-y: 5, min-z: 0, max-z: 5 }
      damage: 0
      interval-ticks: 1
`);
    expect(issues.map(x => x.code)).toEqual(expect.arrayContaining(["world-environment-hazard-id", "world-environment-hazard-world", "world-environment-hazard-order", "world-environment-hazard-damage", "world-environment-hazard-interval"]));
  });
  it("rejects unsupported settings and duplicate root or nested mappings", () => {
    expect(validateWorldEnvironmentConfiguration("world-environment: {}\nworld-environment: {}\n")[0]?.code).toBe("world-environment-duplicate-root");
    expect(validateWorldEnvironmentConfiguration("world-environment:\n  defaults: {}\n  defaults: {}\n")[0]?.code).toBe("world-environment-duplicate-nested");
    expect(validateWorldEnvironmentConfiguration("world-environment:\n  invented: true\n")[0]?.code).toBe("world-environment-unknown-key");
  });
  it("accepts omitted optional sections and defaults", () => {
    expect(validateWorldEnvironmentConfiguration("world-environment: {}\n")).toEqual([]);
  });
});
