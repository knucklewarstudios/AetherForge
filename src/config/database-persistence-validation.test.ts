import { describe, expect, it } from "vitest";
import { validateDatabasePersistenceConfiguration } from "./database-persistence-validation";

describe("database and persistence configuration validation", () => {
  it("accepts the shipped SQLite configuration", () => {
    expect(validateDatabasePersistenceConfiguration(
      "database:\n  file: aetheriam.db\n  busy-timeout-ms: 5000\n  synchronous: NORMAL\n",
    )).toEqual([]);
  });

  it("accepts omitted settings and runtime defaults", () => {
    expect(validateDatabasePersistenceConfiguration("database: {}\n")).toEqual([]);
    expect(validateDatabasePersistenceConfiguration("engine:\n  debug: false\n")).toEqual([]);
  });

  it("validates filename safety and format", () => {
    const issues = validateDatabasePersistenceConfiguration(
      "database:\n  file: ../outside.db\n",
    );
    expect(issues.map((entry) => entry.code)).toContain("database-file-format");
    expect(validateDatabasePersistenceConfiguration("database:\n  file: ''\n").map((entry) => entry.code))
      .toContain("database-file");
  });

  it("enforces an exact integer busy timeout in the supported range", () => {
    for (const value of ["99", "60001", "1.5", '"5000"', "-1"]) {
      expect(validateDatabasePersistenceConfiguration(
        "database:\n  busy-timeout-ms: " + value + "\n",
      ).map((entry) => entry.code)).toContain("database-busy-timeout");
    }
    expect(validateDatabasePersistenceConfiguration("database:\n  busy-timeout-ms: 100\n").length).toBe(0);
    expect(validateDatabasePersistenceConfiguration("database:\n  busy-timeout-ms: 60000\n").length).toBe(0);
  });

  it("accepts only SQLite synchronous modes", () => {
    for (const mode of ["FULL", "NORMAL", "OFF", "EXTRA", "normal"]) {
      expect(validateDatabasePersistenceConfiguration(
        "database:\n  synchronous: " + mode + "\n",
      )).toEqual([]);
    }
    expect(validateDatabasePersistenceConfiguration("database:\n  synchronous: FAST\n").map((entry) => entry.code))
      .toContain("database-synchronous");
  });

  it("rejects unsupported settings without rewriting the source", () => {
    const source = "database:\n  file: aetheriam.db\n  journal-mode: WAL\n";
    expect(validateDatabasePersistenceConfiguration(source).map((entry) => entry.code))
      .toContain("database-unknown-key");
    expect(source).toContain("journal-mode: WAL");
  });

  it("locks duplicate root and nested mappings", () => {
    expect(validateDatabasePersistenceConfiguration("database: {}\ndatabase: {}\n")[0]?.code)
      .toBe("database-duplicate-root");
    expect(validateDatabasePersistenceConfiguration("database:\n  file: a.db\n  file: b.db\n")[0]?.code)
      .toBe("database-duplicate-nested");
  });

  it("rejects a non-mapping database root", () => {
    expect(validateDatabasePersistenceConfiguration("database: false\n")[0]?.code)
      .toBe("database-root");
  });
});
