import { describe, expect, it } from "vitest";
import { validateEngineAdministrationConfiguration } from "./engine-administration-validation";

describe("engine and administration configuration validation", () => {
  it("accepts the shipped engine settings", () => {
    expect(validateEngineAdministrationConfiguration(`engine:
  debug: false
  admin-alerts: true
  debug-categories: [quest, npc, crafting, commerce, database]
  strict-module-dependencies: true
`)).toEqual([]);
  });
  it("accepts omitted optional values and an empty category list", () => {
    expect(validateEngineAdministrationConfiguration("engine: {}\n")).toEqual([]);
    expect(validateEngineAdministrationConfiguration("engine:\n  debug-categories: []\n")).toEqual([]);
  });
  it("requires boolean operational switches", () => {
    const issues = validateEngineAdministrationConfiguration("engine:\n  debug: yes-maybe\n  admin-alerts: 1\n");
    expect(issues.map(entry => entry.code)).toEqual(expect.arrayContaining(["engine-admin-boolean"]));
    expect(issues).toHaveLength(2);
  });
  it("requires a list of non-empty category strings", () => {
    expect(validateEngineAdministrationConfiguration("engine:\n  debug-categories: quest\n").map(entry => entry.code))
      .toContain("engine-admin-categories");
    expect(validateEngineAdministrationConfiguration("engine:\n  debug-categories: [quest, '', database]\n").map(entry => entry.code))
      .toContain("engine-admin-category-value");
  });
  it("locks duplicate roots and nested mappings", () => {
    expect(validateEngineAdministrationConfiguration("engine: {}\nengine: {}\n")[0]?.code).toBe("engine-admin-duplicate-root");
    expect(validateEngineAdministrationConfiguration("engine:\n  debug: false\n  debug: true\n")[0]?.code).toBe("engine-admin-duplicate-nested");
  });
  it("rejects a non-mapping engine root", () => {
    expect(validateEngineAdministrationConfiguration("engine: false\n")[0]?.code).toBe("engine-admin-root");
  });
  it("does not reject unrelated or preserved runtime keys", () => {
    expect(validateEngineAdministrationConfiguration("engine:\n  strict-module-dependencies: true\n  future-setting: untouched\n")).toEqual([]);
  });
  it("ignores malformed documents for validator reporting", () => {
    expect(validateEngineAdministrationConfiguration("engine: [\n")).toEqual([]);
  });
});
