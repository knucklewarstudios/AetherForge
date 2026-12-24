import { describe, expect, it } from "vitest";
import { validateNpcConfiguration } from "./npc-validation";

const valid = `npcs:
  reputation-tracks:
    harbor-watch: { minimum: -100, maximum: 100 }
  definitions:
    harbor-warden:
      name: Harbor Warden
      entity-type: VILLAGER
      spawn: { world: world, x: 1.5, y: 64, z: 2.5 }
      schedule:
        - { start-tick: 6000, world: world, x: 3.5, y: 64, z: 2.5 }
      dialogue:
        start: greeting
        nodes:
          greeting:
            text: Welcome.
            choices:
              ask-duty:
                text: Tell me about the watch.
                next: duty
                reputation: { track: harbor-watch, change: 2 }
                remember: { key: asked-duty, value: "true" }
          duty:
            text: We keep the docks safe.
            choices: {}
`;

describe("NPC configuration validation", () => {
  it("accepts a valid NPC, schedule, dialogue graph, reputation and memory", () => expect(validateNpcConfiguration(valid)).toEqual([]));
  it("locks duplicate NPC roots", () => expect(validateNpcConfiguration(valid + "\nnpcs: {}\n").some(x => x.code === "npcs-duplicate-root")).toBe(true));
  it("detects unresolved dialogue destinations", () => expect(validateNpcConfiguration(valid.replace("next: duty", "next: missing")).some(x => x.code === "npcs-choice-next")).toBe(true));
  it("detects missing reputation tracks", () => expect(validateNpcConfiguration(valid.replace("track: harbor-watch", "track: unknown")).some(x => x.code === "npcs-choice-reputation-track")).toBe(true));
  it("rejects invalid world-time schedule ticks", () => expect(validateNpcConfiguration(valid.replace("start-tick: 6000", "start-tick: 24000")).some(x => x.code === "npcs-schedule-tick")).toBe(true));
  it("rejects incomplete remembered facts", () => expect(validateNpcConfiguration(valid.replace('value: "true" }', "value: null }")).some(x => x.code === "npcs-choice-remember-values")).toBe(true));
  it("preserves unknown top-level NPC settings by reporting rather than rewriting", () => expect(validateNpcConfiguration(valid.replace("  definitions:", "  experimental: true\n  definitions:")).some(x => x.code === "npcs-unknown-key")).toBe(true));
});
