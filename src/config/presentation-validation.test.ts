import { describe, expect, it } from "vitest";
import { validatePresentationConfiguration } from "./presentation-validation";

describe("presentation configuration validation", () => {
  it("accepts the shipped presentation configuration", () => {
    expect(validatePresentationConfiguration(`presentation:
  enabled: true
  combat-duration-seconds: 10
  music:
    ambient: {}
    combat: { sound: "aetheriam:music.combat", volume: 1, pitch: 1 }
    events: {}
    locations: {}
  effects: {}
`)).toEqual([]);
  });
  it("validates music sound keys, volume, pitch, and combat duration", () => {
    const issues = validatePresentationConfiguration(`presentation:
  combat-duration-seconds: 3601
  music:
    combat: { sound: "not-namespaced", volume: 17, pitch: 0.2 }
`);
    expect(issues.map(issue => issue.code)).toEqual(expect.arrayContaining([
      "presentation-combat-duration", "presentation-track-sound", "presentation-volume", "presentation-pitch"
    ]));
  });
  it("validates regional world names and ordered integer bounds", () => {
    const issues = validatePresentationConfiguration(`presentation:
  music:
    locations:
      forest:
        world: ""
        min-x: 10
        max-x: 1
        sound: "aetheriam:music.forest"
`);
    expect(issues.map(issue => issue.code)).toEqual(expect.arrayContaining([
      "presentation-location-world", "presentation-location-order"
    ]));
  });
  it("validates effect timing and particle runtime checks", () => {
    const issues = validatePresentationConfiguration(`presentation:
  effects:
    spark:
      particle: HAPPY_VILLAGER
      count: 10001
      duration-ticks: 1201
      interval-ticks: 0
      offset-x: .5
`);
    expect(issues.map(issue => issue.code)).toEqual(expect.arrayContaining([
      "presentation-effect-count", "presentation-effect-duration", "presentation-effect-interval", "presentation-particle-runtime-check"
    ]));
  });
  it("locks duplicate roots and nested mappings", () => {
    expect(validatePresentationConfiguration("presentation: {}\\npresentation: {}\\n")[0]?.code).toBe("presentation-duplicate-root");
    expect(validatePresentationConfiguration("presentation:\\n  music: {}\\n  music: {}\\n")[0]?.code).toBe("presentation-duplicate-nested");
  });
  it("allows an omitted presentation section", () => {
    expect(validatePresentationConfiguration("party: {}\\n")).toEqual([]);
  });
});
