import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info, LockKeyhole, PackageCheck, ShieldCheck } from "lucide-react";
import { parseDocument } from "yaml";
import type { ImportedConfigFile } from "./config/engine";
import { validateDeploymentRecoveryDescriptor } from "./config/deployment-recovery-validation";

type Props = { file: ImportedConfigFile };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};

function Value({ label, value }: { label: string; value: unknown }) {
  return <div className="ecology-card"><span className="ecology-muted-label">{label}</span><strong>{value === undefined || value === null || value === "" ? "Not declared" : String(value)}</strong></div>;
}
function Policy({ title, description, detail }: { title: string; description: string; detail: string }) {
  return <div className="ecology-card"><strong>{title}</strong><p>{description}</p><span className="ecology-muted-label">{detail}</span></div>;
}

export default function DeploymentRecoveryEditor({ file }: Props) {
  const isDescriptor = file.path.split(/[\\/]/).pop()?.toLowerCase() === "plugin.yml";
  const descriptor = useMemo(() => {
    if (!isDescriptor || !file.parseable) return {};
    try { return object(parseDocument(file.content, { uniqueKeys: false, prettyErrors: true, strict: false }).toJSON()); } catch { return {}; }
  }, [file.content, file.parseable, isDescriptor]);
  const validation = useMemo(() => validateDeploymentRecoveryDescriptor(file), [file]);
  if (!isDescriptor || String(descriptor.name ?? "").toLowerCase() !== "aetheriam") return null;

  const blocked = !file.parseable || validation.some(item => item.severity === "error");
  const commands = object(descriptor.commands);
  const adminCommand = object(commands.aetheriam);
  const permissions = object(descriptor.permissions);
  const adminPermission = object(permissions["aetheriam.admin"]);

  return <div className="ecology-editor">
    <div className="ecology-heading">
      <div className="ecology-heading-icon"><PackageCheck size={22}/></div>
      <div>
        <div className="eyebrow">DEPLOYMENT & RECOVERY STUDIO</div>
        <h2>Deployment & recovery</h2>
        <p>Review release compatibility, planned maintenance, verified backups, and safe rollback procedures.</p>
      </div>
    </div>
    <div className="ecology-source-note"><Info size={15}/><span>This Studio is a read-only operational review. Aetheriam does not download or replace its own JAR, apply a live database rollback, or restart the process supervisor. Deployments and offline data replacement remain operator-controlled.</span></div>
    {blocked ? <div className="ecology-blocked"><AlertTriangle size={19}/><div><strong>Deployment descriptor review locked</strong><p>Resolve YAML parsing errors or duplicate mappings manually. AetherForge will not choose between conflicting command or permission declarations.</p></div></div> : <>
      {validation.length > 0 && <div className="ecology-blocked"><AlertTriangle size={18}/><div><strong>Deployment contract findings</strong>{validation.map((item,index)=><p key={item.code + index}>{item.message}</p>)}</div></div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Release identity & compatibility</h3><p>Release identity is read from the selected Aetheriam plugin.yml descriptor.</p></div></div>
        <div className="ecology-grid">
          <Value label="Plugin version" value={descriptor.version}/>
          <Value label="Declared Paper API" value={descriptor["api-version"]}/>
          <Value label="Java runtime minimum" value="21"/>
          <Value label="Validated server line" value="Paper 1.21.11 and later 1.21.x patches"/>
          <Value label="Version format" value="Numeric major.minor.patch"/>
          <Value label="JAR replacement" value="Operator / hosting panel only"/>
        </div>
        <div className="ecology-source-note"><ShieldCheck size={15}/><span>Startup compatibility validation rejects non-semantic plugin versions, Paper versions below 1.21.11 or outside the validated 1.21.x line, and Java runtimes below 21. A different Minecraft minor line must be validated before it is treated as compatible.</span></div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Operator diagnostics command</h3><p>Descriptor metadata and permission policy from the imported plugin.yml.</p></div></div>
        <div className="ecology-grid">
          <Value label="Command permission" value={adminCommand.permission}/>
          <Value label="Permission default" value={adminPermission.default}/>
          <Value label="Declared command usage" value={adminCommand.usage}/>
          <Value label="Permission node" value="aetheriam.admin"/>
        </div>
        <div className="ecology-source-note"><LockKeyhole size={15}/><span>The /aetheriam diagnostics command is operator-only through aetheriam.admin. Its implemented subcommands include deployment status, maintenance announcements, restart scheduling/cancellation, performance reporting, backup inspection, and staged restore inspection.</span></div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Planned maintenance lifecycle</h3><p>Verified behavior in UpdateDeploymentService and DiagnosticsCommand.</p></div></div>
        <div className="ecology-grid">
          <Policy title="Restart delay" description="60 seconds to 24 hours." detail="The service rejects values outside 60–86,400 seconds."/>
          <Policy title="Announcements" description="Sanitized, non-empty maintenance text." detail="Control characters are normalized; maximum 200 characters."/>
          <Policy title="Countdown" description="Players receive scheduled countdown notices." detail="Notices are sent at 10, 5, 2, 1 minutes and 30, 10, 5, 4, 3, 2, 1 seconds."/>
          <Policy title="Cancellation" description="An active countdown can be cancelled before backup begins." detail="The service moves through IDLE, COUNTDOWN, BACKUP, and SHUTTING_DOWN states."/>
        </div>
        <div className="ecology-source-note"><CheckCircle2 size={15}/><span>At countdown completion, the service creates and verifies a SQLite backup. Shutdown proceeds only if backup creation succeeds; failure resets the service to IDLE, logs the cause, and broadcasts that restart was cancelled.</span></div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Backup, restore & rollback safeguards</h3><p>Verified against the deployment runbook and SQLite persistence implementation.</p></div></div>
        <div className="ecology-grid">
          <Policy title="Backup verification" description="SQLite integrity and schema are checked before a backup is accepted." detail="A manifest records schema version, size, SHA-256, creation time, and WAL checkpoint diagnostics."/>
          <Policy title="Restore staging" description="A backup is inspected, copied into staging, and independently verified." detail="Staged candidates are marked STAGED_NOT_APPLIED; staging never replaces the live database."/>
          <Policy title="Offline application" description="Database rollback is an operator action after the server has stopped." detail="Preserve the current database and WAL/SHM companions before replacing it with a verified candidate."/>
          <Policy title="JAR rollback" description="Keep the previous known-good JAR and checksum outside the live plugins directory." detail="Stop the server before replacing the plugin JAR; verify the release checksum before startup."/>
        </div>
        <div className="ecology-source-note"><ShieldCheck size={15}/><span>Aetheriam never overwrites the live database from an online rollback command. A process supervisor, hosting panel, or service manager is responsible for starting the server process again after shutdown.</span></div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Deployment checklist</h3><p>Operator workflow from docs/deployment.md.</p></div></div>
        <ol className="compatibility-dependency-list">
          <li>Announce maintenance and schedule the verified-backup restart.</li>
          <li>Confirm the backup filename in the console log.</li>
          <li>Stop the server fully before replacing the plugin JAR.</li>
          <li>Verify release version and SHA-256 checksum.</li>
          <li>Start with Java 21+ on the validated Paper line.</li>
          <li>Review startup compatibility, database migration, and enable logs.</li>
          <li>Check /aetheriam status and /aetheriam update status.</li>
        </ol>
      </section>
    </>}
    <p className="validation-footnote">Maintained source: Aetheriam DeploymentCompatibility, UpdateDeploymentService, DiagnosticsCommand, DatabaseBackup, DatabaseRestore, and docs/deployment.md. This Studio does not execute maintenance, create backups, or change deployment files.</p>
  </div>;
}
