import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info, Link2, PackageCheck, ShieldCheck } from "lucide-react";
import { parseDocument } from "yaml";
import type { ImportedConfigFile } from "./config/engine";
import { validatePluginDescriptor } from "./config/integration-compatibility-validation";

type Props = { file: ImportedConfigFile };
type Mapping = Record<string, unknown>;

const object = (value: unknown): Mapping =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function Value({ label, value }: { label: string; value: unknown }) {
  return <div className="ecology-card"><span className="ecology-muted-label">{label}</span><strong>{value === undefined || value === null || value === "" ? "Not declared" : String(value)}</strong></div>;
}

function DependencyList({ label, values }: { label: string; values: string[] }) {
  return <div className="ecology-card">
    <strong>{label}</strong>
    {values.length ? <ul className="compatibility-dependency-list">{values.map(value => <li key={value}>{value}</li>)}</ul> : <p>No entries declared.</p>}
  </div>;
}

export default function IntegrationCompatibilityEditor({ file }: Props) {
  const isDescriptor = file.path.split(/[\\/]/).pop()?.toLowerCase() === "plugin.yml";
  const validation = useMemo(() => validatePluginDescriptor(file), [file]);
  const descriptor = useMemo(() => {
    if (!isDescriptor || !file.parseable) return {};
    try { return object(parseDocument(file.content, { uniqueKeys: false, prettyErrors: true, strict: false }).toJSON()); } catch { return {}; }
  }, [file.content, file.parseable, isDescriptor]);

  if (!isDescriptor) return null;

  const blocked = !file.parseable || validation.some(issue => issue.code === "plugin-yml-duplicate-keys" || issue.code === "plugin-yml-root");
  const hard = list(descriptor.depend);
  const soft = list(descriptor.softdepend);
  const loadBefore = list(descriptor.loadbefore);
  const provided = list(descriptor.provides);
  const libraries = list(descriptor.libraries);

  return <div className="ecology-editor">
    <div className="ecology-heading">
      <div className="ecology-heading-icon"><Link2 size={22}/></div>
      <div>
        <div className="eyebrow">INTEGRATION & COMPATIBILITY STUDIO</div>
        <h2>Integration & compatibility</h2>
        <p>Inspect the imported Paper/Bukkit plugin descriptor, declared plugin relationships, and the maintained Aetheriam deployment baseline.</p>
      </div>
    </div>
    <div className="ecology-source-note"><Info size={15}/><span>This Studio is intentionally read-only. A plugin descriptor can declare dependencies, but it cannot prove that an optional integration is implemented or that a compiled JAR contains the required classes. AetherForge does not invent integrations or rewrite plugin metadata.</span></div>

    {blocked ? <div className="ecology-blocked"><AlertTriangle size={19}/><div><strong>Descriptor inspection locked: duplicate or invalid YAML</strong><p>Resolve YAML syntax errors and duplicate mappings manually. AetherForge will not select a dependency declaration on your behalf.</p></div></div> : <>
      {validation.length > 0 && <div className="ecology-blocked"><AlertTriangle size={18}/><div><strong>Descriptor validation findings</strong>{validation.map((issue,index) => <p key={issue.code + index}>{issue.message}</p>)}</div></div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Plugin descriptor</h3><p>Values below are read from the selected plugin.yml file.</p></div></div>
        <div className="ecology-grid">
          <Value label="Plugin name" value={descriptor.name}/>
          <Value label="Plugin version" value={descriptor.version}/>
          <Value label="Main class" value={descriptor.main}/>
          <Value label="Declared API version" value={descriptor["api-version"]}/>
          <Value label="Load phase" value={descriptor.load}/>
          <Value label="Plugin prefix" value={descriptor.prefix}/>
        </div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Declared integration relationships</h3><p>These lists control plugin loading order and dependency handling. They are not proof of runtime feature support.</p></div></div>
        <div className="ecology-grid">
          <DependencyList label="Required plugins (depend)" values={hard}/>
          <DependencyList label="Optional plugins (softdepend)" values={soft}/>
          <DependencyList label="Load before (loadbefore)" values={loadBefore}/>
          <DependencyList label="Provided plugin APIs (provides)" values={provided}/>
          <DependencyList label="Paper-managed libraries" values={libraries}/>
        </div>
        {hard.length === 0 && soft.length === 0 && <div className="ecology-source-note"><CheckCircle2 size={15}/><span>This descriptor declares no required or optional plugin dependencies. That does not rule out integrations implemented without plugin dependency metadata.</span></div>}
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Maintained Aetheriam deployment baseline</h3><p>Verified against the current Aetheriam source repository, not inferred from the uploaded descriptor.</p></div></div>
        <div className="ecology-grid">
          <Value label="Target server API" value="Paper 1.21.11"/>
          <Value label="Java toolchain" value="Java 21"/>
          <Value label="Build API dependency" value="Paper API 1.21.11-R0.1-SNAPSHOT (compile-only)"/>
          <Value label="Persistence driver" value="SQLite JDBC 3.55.0.0 (bundled in the plugin JAR)"/>
          <Value label="Packaged descriptor" value="overlay/src/main/resources/plugin.yml"/>
          <Value label="External plugin dependencies declared by Aetheriam" value="None in plugin.yml"/>
        </div>
        <div className="ecology-source-note"><ShieldCheck size={15}/><span>The maintained descriptor declares API version 1.21.11. Paper rejects loading a plugin on server versions lower than its declared API version. The build shades runtime dependencies into the plugin JAR; SQLite JDBC is an implementation dependency, not a server plugin dependency.</span></div>
        <div className="ecology-source-note"><PackageCheck size={15}/><span>This workspace does not inspect JAR bytecode, server-installed plugins, client protocol bridges, or runtime service registrations. Verify those separately on the target server before release.</span></div>
      </section>
    </>}
    <p className="validation-footnote">Descriptor reference: <a href="https://docs.papermc.io/paper/dev/plugin-yml/" target="_blank" rel="noreferrer">PaperMC plugin.yml documentation</a>. Maintained source paths: Aetheriam plugin.yml and overlay/build.gradle.</p>
  </div>;
}
