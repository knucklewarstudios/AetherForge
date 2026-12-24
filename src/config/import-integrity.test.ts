import { describe, expect, it } from "vitest";
import { assertUniqueConfigPaths, normalizeConfigPath } from "./import-integrity";

describe("configuration package path integrity", () => {
  it("preserves safe nested paths and normalizes Windows separators", () => {
    expect(normalizeConfigPath("plugins\\Aetheriam\\config.yml")).toBe("plugins/Aetheriam/config.yml");
    expect(normalizeConfigPath("plugins/Aetheriam/config.yml")).toBe("plugins/Aetheriam/config.yml");
  });

  it.each([
    "../config.yml",
    "plugins/../config.yml",
    "/etc/config.yml",
    "\\server\\share\\config.yml",
    "C:\\server\\config.yml",
    "plugins//config.yml",
    "plugins/./config.yml",
    "",
  ])("rejects unsafe path %s", (path) => {
    expect(() => normalizeConfigPath(path)).toThrow();
  });

  it("rejects case-insensitive path collisions that would overwrite on common filesystems", () => {
    expect(() => assertUniqueConfigPaths([
      "plugins/Aetheriam/config.yml",
      "plugins/aetheriam/CONFIG.yml",
    ])).toThrow(/Duplicate configuration path/);
  });

  it("accepts distinct paths", () => {
    expect(() => assertUniqueConfigPaths([
      "plugins/Aetheriam/config.yml",
      "plugins/Aetheriam/quests.yml",
      "worlds/Aetheriam/config.yml",
    ])).not.toThrow();
  });
});
