import { useMemo, useState } from "react";
import { Accessibility, Bell, Info, Monitor } from "lucide-react";
import { readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";
import { validatePlayerExperienceConfiguration } from "./config/player-experience-validation";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

const LOCALES = [
  ["en-US", "English (United States)"],
  ["es-ES", "Español (España)"],
  ["fr-FR", "Français (France)"],
  ["de-DE", "Deutsch (Deutschland)"],
] as const;

export default function PlayerExperienceEditor({ file, onContentChange }: Props) {
  const [error, setError] = useState("");
  const content = file.content;
  const roots = useMemo(() => entries(content, []), [content]);
  const validation = useMemo(() => validatePlayerExperienceConfiguration(content), [content]);
  const relevant = ["accessibility", "hud", "notifications"];
  const hasSection = file.sections.some(section => relevant.includes(section.key));
  const blocked = !file.parseable || validation.some(value => value.code.includes("duplicate") || value.code.endsWith("-root"));
  const accessibility = object(roots.find(([key]) => key === "accessibility")?.[1]);
  const hud = object(roots.find(([key]) => key === "hud")?.[1]);
  const notifications = object(roots.find(([key]) => key === "notifications")?.[1]);

  function update(path: Array<string | number>, value: unknown) {
    try {
      onContentChange(updateYamlValue(content, path, value));
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The player experience setting could not be updated.");
    }
  }

  if (!hasSection) return null;

  return <div className="ecology-editor">
    <div className="ecology-heading">
      <div className="ecology-heading-icon"><Accessibility size={22}/></div>
      <div>
        <div className="eyebrow">PLAYER SYSTEMS STUDIO</div>
        <h2>Player experience studio</h2>
        <p>Configure accessibility defaults and the character HUD without overwriting individual player preferences.</p>
      </div>
    </div>
    <div className="ecology-source-note">
      <Info size={15}/>
      <span>Verified against Aetheriam's AccessibilitySettings, AccessibilityService, LocalizationCatalog, and CharacterHudService. Player-selected accessibility settings and HUD visibility are stored per player and are not modified by these server defaults. Input profiles provide hints only; the server cannot detect a physical controller or change client-side GUI scale.</span>
    </div>

    {blocked ? <div className="ecology-blocked">
      <Info size={19}/>
      <div>
        <strong>Player experience editor locked: duplicate or invalid YAML</strong>
        <p>Resolve duplicate accessibility, hud, or notifications mappings and YAML syntax errors manually. AetherForge preserves duplicate entries and will not guess which mapping Aetheriam should load.</p>
      </div>
    </div> : <>
      {error && <div className="ecology-error">{error}</div>}

      <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Accessibility & localization</h3><p>These values are defaults for new player preferences. Existing player choices remain stored in persistent player data.</p></div>
        </div>
        <div className="ecology-grid">
          <Field label="Default language" hint="Bundled locales supported by Aetheriam">
            <select value={String(accessibility["default-locale"] ?? "en-US")} onChange={event => update(["accessibility", "default-locale"], event.currentTarget.value)}>
              {LOCALES.map(([value, label]) => <option key={value} value={value}>{label} ({value})</option>)}
            </select>
          </Field>
          <Field label="Tutorial on first join" hint="Show the introductory guide to players who have not completed it">
            <select value={String(accessibility["tutorial-on-first-join"] ?? true)} onChange={event => update(["accessibility", "tutorial-on-first-join"], event.currentTarget.value === "true")}>
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </Field>
        </div>
        <div className="ecology-source-note"><Info size={15}/><span>Player-level high contrast, reduced motion, text density, and input-profile choices are saved individually and are not server-wide configuration keys. Aetheriam's bundled locales are en-US, es-ES, fr-FR, and de-DE.</span></div>
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Character HUD</h3><p>The sidebar displays character name, level, XP, unspent attribute points, and health.</p></div>
        </div>
        <div className="ecology-grid">
          <Field label="HUD enabled by default" hint="Players can still toggle their own HUD with /menu hud">
            <select value={String(hud.enabled ?? true)} onChange={event => update(["hud", "enabled"], event.currentTarget.value === "true")}>
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </Field>
          <Field label="Refresh interval (ticks)" hint="Minimum 20 ticks; 20 ticks = 1 second">
            <input type="number" min={20} step={1} defaultValue={Number(hud["update-interval-ticks"] ?? 40)}
              onBlur={event => {
                const value = event.currentTarget.valueAsNumber;
                if (Number.isSafeInteger(value) && value >= 20) update(["hud", "update-interval-ticks"], value);
              }}/>
          </Field>
        </div>
        <div className="ecology-source-note"><Monitor size={15}/><span>Aetheriam clamps the HUD refresh interval to at least 20 ticks. Disabling the server default does not erase each player's saved HUD preference.</span></div>
      </section>

      {file.sections.some(section => section.key === "notifications") && <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Persistent notifications</h3><p>Notification preferences and history are managed per player in Aetheriam.</p></div>
        </div>
        <div className="ecology-blocked">
          <Bell size={18}/>
          <div>
            <strong>Runtime values are currently fixed</strong>
            <p>The current Aetheriam runtime uses a history page size of 10 and shows up to 3 unread records in the offline summary. It does not read notifications.history-page-size or notifications.offline-summary-count from config.yml. These existing YAML values are preserved, but changing them here would have no effect, so AetherForge does not expose ineffective controls.</p>
          </div>
        </div>
        <div className="ecology-source-note"><Info size={15}/><span>{Object.keys(notifications).length} notification configuration value(s) found in the imported file. They remain unchanged during export.</span></div>
      </section>}
    </>}
  </div>;
}
