import { useMemo, useState } from "react";
import { Info, Plus, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validateEngineAdministrationConfiguration } from "./config/engine-administration-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};

export default function EngineAdministrationEditor({ file, onContentChange }: Props) {
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const roots = useMemo(() => {
    try { return readYamlMapEntries(content, []); } catch { return []; }
  }, [content]);
  const validation = useMemo(() => validateEngineAdministrationConfiguration(content), [content]);
  const present = file.sections.some(section => section.key === "engine");
  if (!present) return null;

  const rootEntries = roots.filter(([key]) => key === "engine");
  const engine = object(rootEntries[0]?.[1]);
  const categories = Array.isArray(engine["debug-categories"]) ? engine["debug-categories"] : [];
  const blocked = !file.parseable || validation.some(issue =>
    issue.code === "engine-admin-duplicate-root" ||
    issue.code === "engine-admin-duplicate-nested" ||
    issue.code === "engine-admin-root"
  );

  function update(path: Array<string | number>, value: unknown) {
    try {
      onContentChange(updateYamlValue(content, path, value));
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The engine setting could not be updated.");
    }
  }

  function addCategory() {
    const next = category.trim();
    if (!next) { setError("Enter a non-empty debug category."); return; }
    if (categories.some(value => typeof value === "string" && value.toLowerCase() === next.toLowerCase())) {
      setError("That debug category is already listed.");
      return;
    }
    update(["engine", "debug-categories"], [...categories, next]);
    setCategory("");
  }

  function removeCategory(index: number) {
    update(["engine", "debug-categories"], categories.filter((_, position) => position !== index));
  }

  return <div className="ecology-editor">
    <div className="ecology-heading">
      <div className="ecology-heading-icon"><Wrench size={22}/></div>
      <div>
        <div className="eyebrow">ENGINE SETTINGS STUDIO</div>
        <h2>Engine & administration studio</h2>
        <p>Configure operational debug output and in-game administrator alerts. Administration workflows and permissions are documented below.</p>
      </div>
    </div>
    <div className="ecology-source-note">
      <Info size={15}/>
      <span>Controls are based on Aetheriam's ConfigurationManager and ConsoleDiagnostics. Debug categories are matched case-insensitively by the runtime; an empty category list enables all categories. Administrator alerts forward plugin WARNING and SEVERE log records to online operators and players with Aetheriam administrator permissions, with a 30-second per-component/severity cooldown.</span>
    </div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Engine editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate engine roots or nested mappings and YAML syntax errors manually. AetherForge will not choose which value Aetheriam should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Operational controls</h3><p>These values are read by the running plugin during startup and while diagnostics are emitted.</p></div></div>
        <div className="ecology-grid">
          <label className="ecology-field"><span>Runtime debug logging<small>Enables opt-in diagnostic messages written by Aetheriam's debug logger.</small></span>
            <select value={String(engine.debug ?? false)} onChange={event => update(["engine","debug"], event.currentTarget.value === "true")}><option value="false">Disabled</option><option value="true">Enabled</option></select>
          </label>
          <label className="ecology-field"><span>Administrator alerts<small>Forwards plugin warnings and severe errors to eligible online staff.</small></span>
            <select value={String(engine["admin-alerts"] ?? true)} onChange={event => update(["engine","admin-alerts"], event.currentTarget.value === "true")}><option value="true">Enabled</option><option value="false">Disabled</option></select>
          </label>
        </div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Debug categories</h3><p>Category names are supplied by Aetheriam's diagnostic call sites. The runtime does not enforce a fixed allowlist.</p></div></div>
        <div className="ecology-source-note"><Info size={14}/><span>{categories.length === 0 ? "The list is empty, so all debug categories are enabled when debug logging is on." : "Only the categories listed below are emitted when debug logging is on. Matching is case-insensitive; the wildcard * enables all categories."}</span></div>
        <div className="ecology-create-row"><input value={category} onChange={event => setCategory(event.currentTarget.value)} placeholder="Enter an exact runtime category" aria-label="Debug category"/><button className="primary-button" onClick={addCategory}><Plus size={15}/> Add category</button></div>
        {categories.length > 0 ? <div className="ecology-card-list">{categories.map((value,index) => <article className="ecology-card" key={index}><div className="ecology-card-title"><strong>{String(value)}</strong><button className="ecology-remove" onClick={() => removeCategory(index)}><Trash2 size={14}/> Remove</button></div></article>)}</div> : <p className="empty-config">No category filters configured. All categories are enabled while debug logging is active.</p>}
        {categories.length > 0 && <button className="ecology-remove" onClick={() => update(["engine","debug-categories"], [])}><Trash2 size={14}/> Clear filters (enable all categories)</button>}
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Administration safeguards</h3><p>Read-only reference for the administrative operations already implemented by Aetheriam.</p></div></div>
        <div className="ecology-source-note"><ShieldCheck size={15}/><span><strong>/aadmin</strong> provides domains, get, set, delete, preview, discard, publish, rollback, and audit commands. Changes are staged per sender, validated before publication, backed up before replacement, and restored if publication validation fails. Published content requires a server restart before runtime services consume it.</span></div>
        <div className="ecology-grid">
          <div className="ecology-card"><strong>Operator-only permissions</strong><p>Content view, edit, preview, publish, rollback, audit, and each editable domain have separate permissions. The packaged defaults are operator-only.</p></div>
          <div className="ecology-card"><strong>Audit and recovery</strong><p>Configuration backups are stored under <code>admin-backups</code>; administration actions are appended to <code>admin-audit.log</code>. Rollback creates a safety backup first.</p></div>
        </div>
        {engine["strict-module-dependencies"] !== undefined && <div className="ecology-source-note"><Info size={14}/><span><code>engine.strict-module-dependencies</code> exists in the shipped YAML, but the current ModuleManager always validates required modules and dependency cycles. This key is not consumed as a runtime switch, so it remains preserved as read-only YAML rather than being exposed as an effective control.</span></div>}
      </section>
    </>}
  </div>;
}
