import { describe, expect, it } from "vitest";
import { validateWorldEventConfiguration } from "./world-event-validation";

const valid = `exploration:
  regions:
    north-woods: {}
economy:
  currencies:
    gold: {}
    aether_shards: {}
world-events:
  definitions:
    north-woods-wolf-hunt:
      region: north-woods
      title: Wolf Hunt
      description: Drive the wolves away from the northern road.
      trigger: BOTH
      target-entity: WOLF
      trigger-count: 5
      schedule-interval-seconds: 21600
      duration-seconds: 900
      objective-count: 10
      experience-reward: 250
      currency-reward: 50
      currency-id: gold
      aftermath-seconds: 1800
      aftermath-message: The road is quiet again while the region recovers.
`;

describe("world event configuration validation", () => {
  it("accepts a source-shaped scheduled and dynamic event definition", () => {
    expect(validateWorldEventConfiguration(valid)).toEqual([]);
  });
  it("requires a configured exploration region", () => {
    const issues = validateWorldEventConfiguration(valid.replace("region: north-woods", "region: missing-woods"));
    expect(issues.some((issue) => issue.code === "world-event-region-reference")).toBe(true);
  });
  it("validates trigger enums and minimum scheduled intervals", () => {
    const invalidTrigger = validateWorldEventConfiguration(valid.replace("trigger: BOTH", "trigger: RANDOM"));
    expect(invalidTrigger.some((issue) => issue.code === "world-event-trigger")).toBe(true);
    const shortInterval = validateWorldEventConfiguration(valid.replace("schedule-interval-seconds: 21600", "schedule-interval-seconds: 10"));
    expect(shortInterval.some((issue) => issue.code === "world-event-interval-minimum")).toBe(true);
  });
  it("rejects invalid counts, timing, rewards, and player targets", () => {
    const invalid = valid.replace("target-entity: WOLF", "target-entity: PLAYER")
      .replace("trigger-count: 5", "trigger-count: 0")
      .replace("objective-count: 10", "objective-count: 10001")
      .replace("duration-seconds: 900", "duration-seconds: 0")
      .replace("experience-reward: 250", "experience-reward: -1")
      .replace("aftermath-seconds: 1800", "aftermath-seconds: 604801");
    const issues = validateWorldEventConfiguration(invalid);
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["world-event-target-player", "world-event-count", "world-event-duration", "world-event-reward", "world-event-aftermath"]));
  });
  it("requires a configured economy currency", () => {
    const invalid = valid.replace("currency-id: gold", "currency-id: silver");
    expect(validateWorldEventConfiguration(invalid).some((issue) => issue.code === "world-event-currency-reference")).toBe(true);
  });
  it("preserves but locks duplicate world-event roots and nested keys", () => {
    expect(validateWorldEventConfiguration(`world-events: { definitions: {} }
world-events: { definitions: {} }
`)[0]?.code).toBe("world-events-duplicate-root");
    expect(validateWorldEventConfiguration(`world-events:
  definitions:
    sample-event:
      title: First
      title: Second
`)[0]?.code).toBe("world-events-duplicate-nested");
  });
  it("accepts runtime-normalized dynamic definitions without a schedule interval", () => {
    const dynamic = valid.replace("north-woods-wolf-hunt:", "NORTH-WOODS-WOLF-HUNT:")
      .replace("trigger: BOTH", "trigger: dynamic")
      .replace("target-entity: WOLF", "target-entity: wolf")
      .replace("schedule-interval-seconds: 21600", "schedule-interval-seconds: 0")
      .replace("currency-id: gold", "currency-id: GOLD");
    expect(validateWorldEventConfiguration(dynamic)).toEqual([]);
  });
  it("flags unknown event fields because the runtime loader rejects them", () => {
    const invalid = valid.replace("      title: Wolf Hunt", "      title: Wolf Hunt\n      broadcast-radius: 100");
    expect(validateWorldEventConfiguration(invalid).some((issue) => issue.code === "world-event-unknown-setting")).toBe(true);
  });
});
