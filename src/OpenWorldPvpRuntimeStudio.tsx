import { Info, ShieldCheck, Swords, UserCheck } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile };

/**
 * Read-only review of Aetheriam's explicit open-world PvP consent system.
 * PvP preference is stored in player persistent data, not YAML.
 */
export default function OpenWorldPvpRuntimeStudio({ file }: Props) {
  const hasCombat = file.sections.some(section => section.key === "combat");
  if (!hasCombat) return null;

  return (
    <section className="ecology-editor">
      <div className="ecology-heading">
        <div className="ecology-heading-icon"><Swords size={22}/></div>
        <div>
          <div className="eyebrow">PLAYER SYSTEMS STUDIO</div>
          <h2>Open-world PvP & consent</h2>
          <p>Review the implemented player opt-in rules and damage enforcement.</p>
        </div>
      </div>

      <div className="ecology-source-note">
        <ShieldCheck size={15}/>
        <span>Read-only runtime review based on Aetheriam's OpenWorldPvpCommand, OpenWorldPvpService, and OpenWorldPvpPolicy. PvP consent is stored per player in Minecraft persistent data; the current runtime exposes no PvP YAML settings.</span>
      </div>

      <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Player consent controls</h3><p>Players control their own participation at any time.</p></div>
        </div>
        <div className="ecology-grid">
          <div className="ecology-field"><span>Enable consent<small>Explicit player opt-in</small></span><strong>/pvp on</strong></div>
          <div className="ecology-field"><span>Disable consent<small>Removes the stored opt-in flag</small></span><strong>/pvp off</strong></div>
          <div className="ecology-field"><span>Current preference<small>Does not change another player's choice</small></span><strong>/pvp status</strong></div>
          <div className="ecology-field"><span>Toggle preference<small>Switches the player's current state</small></span><strong>/pvp toggle</strong></div>
        </div>
      </section>

      <section className="ecology-panel">
        <div className="ecology-panel-heading">
          <div><h3>Damage enforcement</h3><p>Both participants must independently opt in.</p></div>
        </div>
        <div className="ecology-source-note"><UserCheck size={15}/><span>Missing, malformed, or disabled consent data fails closed. Player-versus-player damage is cancelled unless both attacker and target have explicitly enabled open-world PvP.</span></div>
        <div className="ecology-source-note"><Info size={15}/><span>Direct player attacks and player-fired projectile damage are checked. Projectile damage is attributed to its entity shooter. The listener only applies this consent rule when the damaged entity is a player and the resolved attacker is also a player.</span></div>
        <div className="ecology-source-note"><Info size={15}/><span>The listener runs at HIGHEST priority and ignores events already cancelled by another handler. Non-player combat is not changed by this PvP consent service.</span></div>
      </section>

      <div className="ecology-blocked">
        <Info size={19}/>
        <div>
          <strong>No editable PvP YAML settings are currently implemented</strong>
          <p>Consent is a per-player preference stored in the player's persistent data container, not a server-wide configuration value. AetherForge intentionally provides no global enable switch or unsupported world, arena, cooldown, or reward controls. This Studio documents the maintained runtime only and does not change player preferences or live combat.</p>
        </div>
      </div>
    </section>
  );
}
