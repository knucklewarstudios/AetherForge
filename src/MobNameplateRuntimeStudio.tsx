import { Info, ShieldCheck, Tag } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile };

/**
 * Read-only review of the maintained mob-nameplate runtime.
 * Aetheriam currently exposes no mob-nameplate YAML settings, so this Studio
 * intentionally documents effective behavior instead of creating inert controls.
 */
export default function MobNameplateRuntimeStudio({ file }: Props) {
  const hasExploration = file.sections.some(section => section.key === "exploration");
  if (!hasExploration) return null;

  return (
    <section className="ecology-editor">
      <div className="ecology-heading">
        <div className="ecology-heading-icon"><Tag size={22}/></div>
        <div>
          <div className="eyebrow">WORLD SYSTEMS STUDIO</div>
          <h2>Mob nameplates & display</h2>
          <p>Review the live nameplate behavior that uses your configured exploration regions.</p>
        </div>
      </div>

      <div className="ecology-source-note">
        <ShieldCheck size={15}/>
        <span>Read-only runtime review based on Aetheriam's MobNameplateService, MobNameplateRules, and ExplorationService. The current runtime has no mob-nameplate configuration keys. AetherForge does not expose settings that would have no effect.</span>
      </div>

      <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Effective nameplate behavior</h3><p>These are implemented runtime rules, not editable YAML settings.</p></div>
        </div>
        <div className="ecology-grid">
          <div className="ecology-field"><span>Displayed information<small>Native entity custom name</small></span><strong>Level · name · current/max health</strong></div>
          <div className="ecology-field"><span>Refresh interval<small>Scheduled server ticks</small></span><strong>10 ticks (0.5 seconds)</strong></div>
          <div className="ecology-field"><span>Regional level<small>Uses the containing exploration region</small></span><strong>Recommended level (1–100)</strong></div>
          <div className="ecology-field"><span>Outside configured regions<small>Neutral fallback</small></span><strong>Level 1</strong></div>
        </div>
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Entity handling & preservation</h3><p>The service avoids spawning additional entities and restores pre-existing display state.</p></div>
        </div>
        <div className="ecology-source-note"><Info size={15}/><span>Loaded living mobs are tracked. Players and armor stands are excluded. An existing custom name is retained as the nameplate label; otherwise, the entity type is converted into a readable name. Current health is clamped to maximum health for display.</span></div>
        <div className="ecology-source-note"><Info size={15}/><span>The original custom name and visibility are restored when an entity dies, is removed, its chunk unloads, or the plugin shuts down. The Studio does not alter entities or apply changes to a running server.</span></div>
      </section>

      <div className="ecology-blocked">
        <Info size={19}/>
        <div>
          <strong>No editable nameplate settings are currently implemented</strong>
          <p>Display format, refresh cadence, entity exclusions, and regional-level fallback are fixed in the maintained runtime. The imported exploration region levels can be edited in World Exploration Studio; this review reflects how Aetheriam consumes them.</p>
        </div>
      </div>
    </section>
  );
}
