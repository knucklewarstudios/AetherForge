import { describe, expect, it } from "vitest";
import { validatePlayerExperienceConfiguration } from "./player-experience-validation";

describe("player experience configuration validation", () => {
  it("accepts the shipped accessibility and HUD defaults", () => {
    expect(validatePlayerExperienceConfiguration(
      "accessibility:\n  default-locale: en-US\n  tutorial-on-first-join: true\nhud:\n  enabled: true\n  update-interval-ticks: 40\n"
    )).toEqual([]);
  });

  it("accepts all bundled locale choices", () => {
    for (const locale of ["en-US", "es-ES", "fr-FR", "de-DE"]) {
      expect(validatePlayerExperienceConfiguration("accessibility:\n  default-locale: " + locale + "\n")).toEqual([]);
    }
  });

  it("rejects unsupported locales and non-boolean tutorial settings", () => {
    const issues = validatePlayerExperienceConfiguration(
      "accessibility:\n  default-locale: it-IT\n  tutorial-on-first-join: yes\n"
    );
    expect(issues.map(value => value.code)).toEqual(expect.arrayContaining([
      "accessibility-default-locale",
      "accessibility-tutorial-on-first-join",
    ]));
  });

  it("validates HUD enablement and the runtime minimum update interval", () => {
    const issues = validatePlayerExperienceConfiguration("hud:\n  enabled: yes\n  update-interval-ticks: 19\n");
    expect(issues.map(value => value.code)).toEqual(expect.arrayContaining(["hud-enabled", "hud-update-interval"]));
  });

  it("rejects non-mapping player experience sections", () => {\n    expect(validatePlayerExperienceConfiguration("hud: false\\n")[0]?.code).toBe("hud-root");\n  });\n\n  it("locks duplicate roots and nested mappings", () => {
    expect(validatePlayerExperienceConfiguration("hud: {}\nhud: {}\n")[0]?.code).toBe("hud-duplicate-root");
    expect(validatePlayerExperienceConfiguration("accessibility:\n  default-locale: en-US\n  default-locale: fr-FR\n")[0]?.code)
      .toBe("accessibility-duplicate-nested");
  });

  it("reports notification settings as informational because the runtime currently hard-codes them", () => {
    const issues = validatePlayerExperienceConfiguration(
      "notifications:\n  history-page-size: 25\n  offline-summary-count: 5\n"
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe("info");
    expect(issues[0]?.code).toBe("notifications-runtime-fixed");
  });

  it("preserves empty notification sections without adding findings", () => {
    expect(validatePlayerExperienceConfiguration("notifications: {}\n")).toEqual([]);
  });
});
