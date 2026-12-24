import { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, ArrowDownToLine, CheckCircle2, FileArchive, FileCode2, FileUp, Info, Layers3, ShieldCheck } from "lucide-react";
import {
  createConfigurationArchive,
  getKnownSectionCount,
  getUnknownSectionCount,
  importConfigurationFiles,
  validateImportedFiles,
  type ImportedConfigFile,
  type ValidationIssue,
} from "./config/engine";
import { AETHERIAM_CONFIG_SOURCE } from "./config/registry";
import CombatEditor from "./CombatEditor";
import EquipmentEditor from "./EquipmentEditor";
import QuestStoryEditor from "./QuestStoryEditor";
import WorldExplorationEditor from "./WorldExplorationEditor";
import MobNameplateRuntimeStudio from "./MobNameplateRuntimeStudio";
import OpenWorldPvpRuntimeStudio from "./OpenWorldPvpRuntimeStudio";
import WorldEventsEditor from "./WorldEventsEditor";
import EnvironmentalEcologyEditor from "./EnvironmentalEcologyEditor";
import EconomyEditor from "./EconomyEditor";
import AchievementEditor from "./AchievementEditor";
import DeathRecoveryEditor from "./DeathRecoveryEditor";
import CompanionEditor from "./CompanionEditor";
import IdentityEditor from "./IdentityEditor";
import WorldEnvironmentEditor from "./WorldEnvironmentEditor";
import SocialCommunityEditor from "./SocialCommunityEditor";
import DatabasePersistenceEditor from "./DatabasePersistenceEditor";
import ProfessionsCraftingEditor from "./ProfessionsCraftingEditor";
import MountEditor from "./MountEditor";
import NpcEditor from "./NpcEditor";
import DungeonsEditor from "./DungeonsEditor";
import PlayerExperienceEditor from "./PlayerExperienceEditor";
import CharacterDevelopmentEditor from "./CharacterDevelopmentEditor";
import PresentationEditor from "./PresentationEditor";
import EngineAdministrationEditor from "./EngineAdministrationEditor";
import IntegrationCompatibilityEditor from "./IntegrationCompatibilityEditor";
import SecurityModerationEditor from "./SecurityModerationEditor";
import DeploymentRecoveryEditor from "./DeploymentRecoveryEditor";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function IssueIcon({ severity }: { severity: ValidationIssue["severity"] }) {
  if (severity === "error") return <AlertCircle size={15} />;
  if (severity === "warning") return <AlertTriangle size={15} />;
  return <Info size={15} />;
}

export default function ConfigurationWorkbench({ mode }: { mode: "import" | "export" }) {
  const [files, setFiles] = useState<ImportedConfigFile[]>([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const issues = useMemo(() => validateImportedFiles(files), [files]);
  const selectedFile = files.find((file) => file.path === selectedPath) ?? files[0];
  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const warningCount = issues.filter((issue) => issue.severity === "warning").length;

  async function handleImport(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0) return;
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      const imported = await importConfigurationFiles(selected);
      setFiles(imported);
      setSelectedPath(imported[0]?.path ?? "");
      setMessage(`Imported ${imported.length} configuration file${imported.length === 1 ? "" : "s"}. Original YAML content is retained for export.`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The selected files could not be imported.");
    } finally {
      setBusy(false);
    }
  }

  async function exportArchive() {
    setBusy(true);
    setFailure("");
    try {
      const archive = await createConfigurationArchive(files);
      downloadBlob(archive, "aetherforge-configurations.zip");
      setMessage("Configuration archive generated. Files are exported exactly as imported.");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The archive could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  function updateFileContent(path: string, content: string) {
    setFiles((current) => current.map((file) => file.path === path ? { ...file, content } : file));
  }

  function exportSingle(file: ImportedConfigFile) {
    downloadBlob(new Blob([file.content], { type: "application/yaml;charset=utf-8" }), file.path.split("/").pop() || "config.yml");
    setMessage(`Exported ${file.path} unchanged.`);
  }

  return (
    <div className="config-workbench">
      <div className="page-heading">
        <div className="eyebrow">{mode === "import" ? "CONFIGURATION INTAKE" : "PACKAGE GENERATOR"}</div>
        <h1>{mode === "import" ? <>Import <span>Center.</span></> : <>Export <span>Center.</span></>}</h1>
        <p className="page-subtitle">
          {mode === "import"
            ? "Bring your existing Aetheriam YAML files or configuration ZIP into AetherForge. Your original settings and unrecognized sections stay intact."
            : "Review your imported files, check validation findings, and generate a portable configuration package."}
        </p>
      </div>

      <div className="config-source-note">
        <ShieldCheck size={17} />
        <div><strong>Source-backed registry</strong><span>Section inventory and all available Studios are checked against the maintained Aetheriam source at revision {AETHERIAM_CONFIG_SOURCE.revision.slice(0, 7)}. Current editors cover Combat & Abilities, Equipment, Quests & Story, World Systems, Economy, Achievements, Death & Recovery, Companions, Identity, Social & Community, Database & Persistence, Professions & Crafting, Mounts, NPCs & Dialogue, Dungeons & Instances, Player Experience, Character Development, Presentation, Engine & Administration, Integration & Compatibility, and Security & Moderation.</span>
        </div>
      </div>

      {mode === "import" && <section className="config-upload-panel">
        <div className="upload-symbol"><FileUp size={23}/></div>
        <h2>Bring your configuration into the workspace</h2>
        <p>Select one or more YAML files, or import a ZIP containing them. Folder paths inside ZIP files are retained.</p>
        <label className="primary-button upload-button">
          <FileUp size={16}/>{busy ? "Processing files…" : "Choose configuration files"}
          <input type="file" accept=".yml,.yaml,.zip" multiple disabled={busy} onChange={handleImport}/>
        </label>
        <span className="upload-hint">Supported formats: .yml, .yaml, .zip</span>
        <div className="config-source-note"><ShieldCheck size={17}/><div><strong>Package integrity checks</strong><span>Imports and exports reject absolute paths, directory traversal, malformed relative paths, and case-insensitive filename collisions. Original YAML content is retained; duplicate YAML keys are reported separately and are never collapsed.</span></div></div>
      </section>}

      {failure && <div className="workbench-message error"><AlertCircle size={16}/>{failure}</div>}
      {message && <div className="workbench-message success"><CheckCircle2 size={16}/>{message}</div>}

      {files.length > 0 ? <>
        <div className="config-metrics">
          <div><span>Files imported</span><strong>{files.length}</strong></div>
          <div><span>Recognized sections</span><strong>{getKnownSectionCount(files)}</strong></div>
          <div><span>Unrecognized sections</span><strong>{getUnknownSectionCount(files)}</strong></div>
          <div><span>Validation errors</span><strong className={errorCount ? "metric-error" : ""}>{errorCount}</strong></div>
        </div>

        <section className="config-browser-panel">
          <div className="config-browser-heading">
            <div><div className="eyebrow">WORKSPACE FILES</div><h2>Imported configurations</h2></div>
            <button className="primary-button" onClick={exportArchive} disabled={busy}><FileArchive size={15}/>{busy ? "Preparing…" : "Export ZIP"}</button>
          </div>
          <div className="config-browser">
            <div className="config-file-list">
              {files.map((file) => (
                <button key={file.path} className={selectedFile?.path === file.path ? "config-file active" : "config-file"} onClick={() => setSelectedPath(file.path)}>
                  <FileCode2 size={16}/><span>{file.path}</span><small>{file.sections.length}</small>
                </button>
              ))}
            </div>
            <div className="config-file-detail">
              {selectedFile && <>
                <div className="file-detail-title"><div><strong>{selectedFile.path}</strong><span>{selectedFile.sections.length} top-level sections · {selectedFile.parseable ? "YAML parsed" : "Parsing errors found"}</span></div><button className="secondary-button" onClick={() => exportSingle(selectedFile)}><ArrowDownToLine size={14}/> Export file</button></div>
                <div className="section-list">
                  {selectedFile.sections.map((section, index) => (
                    <div className="section-list-row" key={section.key + "-" + index}>
                      <Layers3 size={15}/><span>{section.label}</span><small>{section.category}</small>{section.known ? <span className="known-tag">Recognized</span> : <span className="unknown-tag">Preserved</span>}
                    </div>
                  ))}
                  {selectedFile.sections.length === 0 && <p className="empty-config">No top-level sections could be identified.</p>}
                </div>
              </>}
            </div>
          </div>
        </section>

        {selectedFile && <><CombatEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><EquipmentEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><QuestStoryEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><WorldExplorationEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><MobNameplateRuntimeStudio file={selectedFile} /><OpenWorldPvpRuntimeStudio file={selectedFile} /><WorldEventsEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><EnvironmentalEcologyEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><EconomyEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><AchievementEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><DeathRecoveryEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><CompanionEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><IdentityEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><WorldEnvironmentEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><SocialCommunityEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><DatabasePersistenceEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><ProfessionsCraftingEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><MountEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><NpcEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><DungeonsEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><PlayerExperienceEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><CharacterDevelopmentEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><PresentationEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><EngineAdministrationEditor file={selectedFile} onContentChange={(content) => updateFileContent(selectedFile.path, content)} /><IntegrationCompatibilityEditor file={selectedFile} /><SecurityModerationEditor file={selectedFile} /><DeploymentRecoveryEditor file={selectedFile} /></>}

        <section className="validation-panel">
          <div className="config-browser-heading"><div><div className="eyebrow">PRE-EXPORT CHECKS</div><h2>Validation report</h2></div><div className="validation-totals"><span>{errorCount} errors</span><span>{warningCount} warnings</span></div></div>
          {issues.length === 0 ? <div className="validation-clear"><CheckCircle2 size={18}/> No syntax errors, duplicate top-level keys, or unrecognized sections were detected.</div> :
            <div className="issue-list">{issues.map((issue, index) => <div className={`issue-row issue-${issue.severity}`} key={issue.code + "-" + index}><IssueIcon severity={issue.severity}/><div><strong>{issue.severity === "error" ? "Error" : issue.severity === "warning" ? "Warning" : "Preserved setting"}</strong><p>{issue.message}</p></div></div>)}</div>}
          <p className="validation-footnote">Warnings and informational findings do not block export. YAML syntax errors are reported for review; source files are never silently rewritten or discarded.</p>
        </section>
      </> : <div className="empty-import-state"><FileArchive size={24}/><strong>No configuration files in this workspace yet</strong><span>Import a YAML file or ZIP to inspect its sections and generate an unchanged export package.</span></div>}
      <footer className="workbench-footer">AetherForge works with configuration files only. It does not connect to, modify, or apply changes to a running Minecraft server.</footer>
    </div>
  );
}
