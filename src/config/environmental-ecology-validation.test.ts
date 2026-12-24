import { describe, expect, it } from "vitest";
import { validateEnvironmentalEcologyConfiguration } from "./environmental-ecology-validation";

const valid = `exploration:
  regions:
    emerald-forest:
      world: world
      bounds: { min-x: 0, max-x: 500, min-y: 0, max-y: 180, min-z: 0, max-z: 500 }
environmental-ecology:
  resources:
    elder-oak:
      world: world
      x: 120
      y: 64
      z: -35
      material: OAK_LOG
      depleted-material: AIR
      drop-material: OAK_LOG
      drop-amount: 3
      recovery-seconds: 1800
      region: emerald-forest
  puzzles:
    forest-stones:
      steps: ["world,122,64,-35", "world,124,64,-35", "world,126,64,-35"]
      reward-material: EMERALD
      reward-amount: 1
  wildlife-reactions:
    forest-grazers:
      region: emerald-forest
      entity-types: [SHEEP]
      radius: 10
      impulse: 0.65
      cooldown-seconds: 30
  populations:
    forest-sheep:
      region: emerald-forest
      entity-type: SHEEP
      spawn-medium: LAND
      maximum-population: 18
      respawn-seconds: 300
      minimum-group: 1
      maximum-group: 3
      activation-radius: 64
      minimum-player-distance: 20
      biomes: [FOREST, OLD_GROWTH_BIRCH_FOREST]
      minimum-light: 7
      maximum-light: 15
      rare-spawn-chance: 0.01
      rare-minimum-pressure: 0.25
      rare-time-start: 13000
      rare-time-end: 23000
      rare-weather: ANY
      pressure-per-kill: 0.05
      pressure-recovery-per-spawn: 0.02
      maximum-respawn-delay-multiplier: 4.0
      harvest-drop: MUTTON
      harvest-drop-amount: 1
      rare-harvest-drop: RABBIT_FOOT
      rare-harvest-drop-amount: 1
`;

describe("environmental ecology validation", () => {
  it("accepts all four implemented ecology systems", () => {
    expect(validateEnvironmentalEcologyConfiguration(valid)).toEqual([]);
  });
  it("requires fixed resource coordinates, valid quantities, and known optional regions", () => {
    const invalid = valid.replace("x: 120", "x: 1.5").replace("drop-amount: 3", "drop-amount: 65").replace("region: emerald-forest\n  puzzles:", "region: missing-region\n  puzzles:");
    const codes = validateEnvironmentalEcologyConfiguration(invalid).map((issue) => issue.code);
    expect(codes).toEqual(expect.arrayContaining(["ecology-resource-coordinate","ecology-resource-drop-amount","ecology-resource-region"]));
  });
  it("validates puzzle step format, count, and unique block positions", () => {
    const malformed = valid.replace('"world,124,64,-35"', '"not-a-coordinate"');
    expect(validateEnvironmentalEcologyConfiguration(malformed).some((issue) => issue.code === "ecology-puzzle-step-format")).toBe(true);
    const duplicate = valid.replace('"world,124,64,-35"', '"world,122,64,-35"');
    expect(validateEnvironmentalEcologyConfiguration(duplicate).some((issue) => issue.code === "ecology-puzzle-position-duplicate")).toBe(true);
  });
  it("requires wildlife region references and rejects player entities", () => {
    const invalid = valid.replace("region: emerald-forest\n      entity-types: [SHEEP]", "region: nowhere\n      entity-types: [PLAYER]");
    const codes = validateEnvironmentalEcologyConfiguration(invalid).map((issue) => issue.code);
    expect(codes).toEqual(expect.arrayContaining(["ecology-wildlife-region","ecology-wildlife-entities"]));
  });
  it("enforces population bounds, habitat references, and cross-field constraints", () => {
    const invalid = valid.replace("maximum-population: 18", "maximum-population: 501")
      .replace("maximum-group: 3", "maximum-group: 0")
      .replace("minimum-player-distance: 20", "minimum-player-distance: 64")
      .replace("rare-weather: ANY", "rare-weather: SNOW");
    const codes = validateEnvironmentalEcologyConfiguration(invalid).map((issue) => issue.code);
    expect(codes).toEqual(expect.arrayContaining(["ecology-population-number","ecology-population-player-distance","ecology-population-weather"]));
  });
  it("locks duplicate roots and nested YAML mappings", () => {
    expect(validateEnvironmentalEcologyConfiguration("environmental-ecology: {}\nenvironmental-ecology: {}\n")[0]?.code).toBe("ecology-duplicate-root");
    expect(validateEnvironmentalEcologyConfiguration("environmental-ecology:\n  resources: {}\n  resources: {}\n")[0]?.code).toBe("ecology-duplicate-nested");
  });
  it("flags unsupported ecology keys rather than allowing the loader to reject the file", () => {
    const invalid = valid.replace("      x: 120", "      x: 120\n      regeneration-mode: FAST");
    expect(validateEnvironmentalEcologyConfiguration(invalid).some((issue) => issue.code === "ecology-unknown-key")).toBe(true);
  });
});
