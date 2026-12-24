import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";
import { parseDocument } from "yaml";
import type { ImportedConfigFile } from "./config/engine";
import { validateModerationSecurityDescriptor } from "./config/security-moderation-validation";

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

export default function SecurityModerationEditor({ file }: Props) {
  const isDescriptor = file.path.split(/[\\/]/).pop()?.toLowerCase() === "plugin.yml";
  const descriptor = useMemo(() => {
    if (!isDescriptor || !file.parseable) return {};
    try { return object(parseDocument(file.content, { uniqueKeys: false, prettyErrors: true, strict: false }).toJSON()); } catch { return {}; }
  }, [file.content, file.parseable, isDescriptor]);
  const validation = useMemo(() => validateModerationSecurityDescriptor(file), [file]);
  if (!isDescriptor || String(descriptor.name ?? "").toLowerCase() !== "aetheriam") return null;

  const blocked = !file.parseable || validation.some(issue => issue.severity === "error");
  const permissions = object(descriptor.permissions);
  const commands = object(descriptor.commands);
  const manage = object(permissions["aetheriam.moderation.manage"]);
  const alerts = object(permissions["aetheriam.moderation.alerts"]);
  const moderation = object(commands.moderation);
  const report = object(commands.report);

  return <div className="ecology-editor">
    <div className="ecology-heading">
      <div className="ecology-heading-icon"><LockKeyhole size={22}/></div>
      <div>
        <div className="eyebrow">SECURITY & MODERATION STUDIO</div>
        <h2>Security & moderation</h2>
        <p>Review Aetheriam's moderation permission contract and implemented player-safety safeguards.</p>
      </div>
    </div>
    <div className="ecology-source-note"><Info size={15}/><span>This Studio is a read-only security review. The maintained Aetheriam implementation does not expose these moderation thresholds as configuration controls. It will not add permissions, change punishment behavior, or rewrite plugin.yml.</span></div>
    {blocked ? <div className="ecology-blocked"><AlertTriangle size={19}/><div><strong>Security descriptor review locked</strong><p>Resolve YAML parsing errors or duplicate mappings manually. AetherForge will not choose between conflicting permission declarations.</p></div></div> : <>
      {validation.length > 0 && <div className="ecology-blocked"><AlertTriangle size={18}/><div><strong>Permission contract findings</strong>{validation.map((item,index)=><p key={item.code + index}>{item.message}</p>)}</div></div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Moderation permissions</h3><p>Values are read from this imported plugin.yml descriptor.</p></div></div>
        <div className="ecology-grid">
          <Value label="aetheriam.moderation.manage · default" value={manage.default}/>
          <Value label="aetheriam.moderation.alerts · default" value={alerts.default}/>
          <Value label="/moderation · descriptor permission" value={moderation.permission}/>
          <Value label="/report · descriptor permission" value={report.permission}/>
        </div>
        <div className="ecology-source-note"><ShieldCheck size={15}/><span>The maintained descriptor sets both moderation permission nodes to default: op. The moderation command has no blanket descriptor permission because the command handler checks aetheriam.moderation.manage. Player reports are available without a staff permission.</span></div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Player reporting & moderation</h3><p>Verified behavior in SecurityModerationService.</p></div></div>
        <div className="ecology-grid">
          <Policy title="Player reports" description="Players can report an online target with a required reason." detail="Reason is sanitized and capped at 300 characters; report and audit records are persisted."/>
          <Policy title="Staff actions" description="WARN, MUTE, BAN, KICK, UNMUTE, and UNBAN are implemented." detail="The target must be online; MUTE and BAN accept 1–525,600 minutes."/>
          <Policy title="Punishment persistence" description="Active MUTE and BAN state is loaded when players join and expires through a scheduled database task." detail="Punishment and audit records are stored through the SQLite database service."/>
          <Policy title="Report review" description="Staff can list up to 20 open reports and inspect recent moderation history." detail="The /moderation command requires aetheriam.moderation.manage."/>
        </div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Chat safeguards</h3><p>Current constants and checks in the maintained runtime; not editable here.</p></div></div>
        <div className="ecology-grid">
          <Value label="Duplicate-message window" value="10 seconds"/>
          <Value label="Rate threshold" value="More than 5 messages in 5 seconds"/>
          <Value label="Chat cooldown" value="1 second"/>
          <Value label="Blocked phrase lookup" value="security.chat.blocked-phrases"/>
        </div>
        <div className="ecology-source-note"><Info size={15}/><span>The shipped config.yml does not define a security.chat.blocked-phrases list. The service reads that path if present, but this Studio does not treat it as a supported configurable setting.</span></div>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Movement detection</h3><p>Detection-only anti-cheat signal; it does not automatically punish players.</p></div></div>
        <div className="ecology-grid">
          <Value label="Movement alert threshold" value="12 blocks per tick"/>
          <Value label="Alert cooldown per player" value="1.5 seconds"/>
          <Value label="Staff alert permission" value="aetheriam.moderation.alerts"/>
          <Value label="Automatic punishment" value="None"/>
        </div>
        <div className="ecology-source-note"><ShieldAlert size={15}/><span>Movement checks ignore teleports, cross-world movement, vehicles, gliding, and flight. Alerts are logged, sent to staff with the alert permission, and written to the moderation audit store.</span></div>
      </section>
    </>}
    <p className="validation-footnote">Maintained source: KnuckleWarStudios/Aetheriam, SecurityModerationService, Aetheriam startup registration, and packaged plugin.yml. Runtime behavior is source-backed; AetherForge does not connect to a live server.</p>
  </div>;
}
