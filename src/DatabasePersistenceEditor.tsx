import { useMemo, useState } from "react";
import { Database, Info } from "lucide-react";
import { readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateDatabasePersistenceConfiguration } from "./config/database-persistence-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };

export default function DatabasePersistenceEditor({ file, onContentChange }: Props) {
  const [error, setError] = useState("");
  const content = file.content;
  const roots = useMemo(() => {
    try { return readYamlMapEntries(content, []); } catch { return []; }
  }, [content]);
  const validation = useMemo(
    () => validateDatabasePersistenceConfiguration(content),
    [content],
  );
  const present = file.sections.some((section) => section.key === "database");
  if (!present) return null;

  const blocked = !file.parseable || validation.some((entry) => entry.code.includes("duplicate") || entry.code === "database-root");
  const database = roots.find(([key]) => key === "database")?.[1] as Record<string, unknown> | undefined;

  function update(key: string, value: string | number) {
    try {
      onContentChange(updateYamlValue(content, ["database", key], value));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The setting could not be updated.");
    }
  }

  return (
    <div className="ecology-editor">
      <div className="ecology-heading">
        <div className="ecology-heading-icon"><Database size={22} /></div>
        <div>
          <div className="eyebrow">ENGINE SETTINGS STUDIO</div>
          <h2>Database & persistence studio</h2>
          <p>Configure Aetheriam's SQLite database file and connection behavior.</p>
        </div>
      </div>
      <div className="ecology-source-note">
        <Info size={15} />
        <span>These controls match Aetheriam's DatabaseConfigurationValidator and ConfigurationManager. The editor does not connect to a database, migrate data, or change a running server.</span>
      </div>
      {blocked ? (
        <div className="ecology-blocked">
          <Info size={19} />
          <div>
            <strong>Database editor locked: duplicate or invalid YAML</strong>
            <p>Resolve duplicate database mappings and YAML syntax errors manually. AetherForge will not choose which value Aetheriam should load.</p>
          </div>
        </div>
      ) : (
        <>
          {error && <div className="ecology-error">{error}</div>}
          <section className="ecology-panel">
            <div className="ecology-panel-heading">
              <div><h3>SQLite configuration</h3><p>Changes are written to the imported YAML file only.</p></div>
            </div>
            <div className="ecology-grid">
              <label className="ecology-field">
                <span>Database filename<small>1–120 safe filename characters; no consecutive dots or directory paths.</small></span>
                <input
                  type="text"
                  defaultValue={String(database?.file ?? "aetheriam.db")}
                  maxLength={120}
                  onBlur={(event) => {
                    const value = event.currentTarget.value;
                    if (value.trim()) update("file", value);
                  }}
                />
              </label>
              <label className="ecology-field">
                <span>Busy timeout (milliseconds)<small>Allowed range: 100–60,000 ms. Runtime default: 5,000 ms.</small></span>
                <input
                  type="number"
                  min={100}
                  max={60000}
                  step={1}
                  defaultValue={Number(database?.["busy-timeout-ms"] ?? 5000)}
                  onBlur={(event) => {
                    const value = event.currentTarget.valueAsNumber;
                    if (Number.isSafeInteger(value) && value >= 100 && value <= 60000) update("busy-timeout-ms", value);
                  }}
                />
              </label>
              <label className="ecology-field">
                <span>SQLite synchronous mode<small>Controls SQLite's synchronization durability/performance trade-off.</small></span>
                <select
                  defaultValue={String(database?.synchronous ?? "NORMAL").toUpperCase()}
                  onChange={(event) => update("synchronous", event.currentTarget.value)}
                >
                  <option value="FULL">FULL</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="OFF">OFF</option>
                  <option value="EXTRA">EXTRA</option>
                </select>
              </label>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
