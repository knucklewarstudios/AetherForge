import { describe, expect, it } from "vitest";
import { validateDeathRecoveryConfiguration } from "./death-recovery-validation";

describe("death recovery configuration validation", () => {
  it("accepts the shipped configuration and optional respawn/checkpoint definitions", () => {
    expect(validateDeathRecoveryConfiguration("death-recovery:\n  equipment-durability-loss-percent: 0.15\n  revive-range: 4\n  revive-health-fraction: 0.25\n  maximum-revives-per-encounter: 2\n  allow-during-boss-encounters: false\n  resurrection-ability-id: resurrection\n  default-respawn: { world: world, x: 0.5, y: 65, z: 0.5, yaw: 0, pitch: 0 }\n  checkpoints:\n    village-gate: { world: world, x: 100, y: 64, z: 100, radius: 5 }\n")).toEqual([]);
  });
  it("rejects values outside the runtime limits", () => {
    const issues = validateDeathRecoveryConfiguration("death-recovery:\n  equipment-durability-loss-percent: 1.5\n  revive-range: 0\n  revive-health-fraction: 2\n  maximum-revives-per-encounter: 1.5\n  allow-during-boss-encounters: yes\n  resurrection-ability-id: BAD ID\n");
    expect(issues.map((entry) => entry.code)).toEqual(expect.arrayContaining(["death-recovery-durability", "death-recovery-range", "death-recovery-health", "death-recovery-maximum", "death-recovery-boss", "death-recovery-ability"]));
  });
  it("rejects malformed points, checkpoint IDs, and checkpoint radii", () => {
    const issues = validateDeathRecoveryConfiguration("death-recovery:\n  default-respawn: { world: '', x: NaN, y: 1, z: 2, unknown: true }\n  checkpoints:\n    BAD: { world: world, x: 1, y: 2, z: 3, radius: 129 }\n");
    expect(issues.map((entry) => entry.code)).toEqual(expect.arrayContaining(["death-recovery-unknown-key", "death-recovery-world", "death-recovery-checkpoint-id", "death-recovery-radius"]));
  });
  it("rejects orientation values that overflow the runtime float representation", () => {\n    expect(validateDeathRecoveryConfiguration("death-recovery:\\n  default-respawn: { world: world, x: 0, y: 64, z: 0, yaw: 1e40 }\\n").some((entry) => entry.code === "death-recovery-orientation")).toBe(true);\n  });\n  it("locks duplicate roots and nested mapping keys", () => {
    expect(validateDeathRecoveryConfiguration("death-recovery: {}\ndeath-recovery: {}\n")[0]?.code).toBe("death-recovery-duplicate-root");
    expect(validateDeathRecoveryConfiguration("death-recovery: { revive-range: 4, revive-range: 5 }\n")[0]?.code).toBe("death-recovery-duplicate-nested");
  });
});
