import { useMemo, useState } from "react";
import { AlertCircle, Check, Info, Plus, Shield, Swords, Zap } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, readYamlValue, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };

type NumericSetting = {
  path: string[];
  label: string;
  description: string;
  fallback: number;
  min: number;
  max?: number;
  step: number;
  suffix?: string;
};

const numericSettings: NumericSetting[] = [
  { path: ["combat", "critical-chance"], label: "Base critical chance", description: "Chance before equipment and ability bonuses. Must remain below 100%.", fallback: 0, min: 0, max: 0.999999, step: 0.01, suffix: "%" },
  { path: ["combat", "critical-multiplier"], label: "Critical damage multiplier", description: "A value of 2.0 applies double damage on a critical hit.", fallback: 2, min: 1, step: 0.05, suffix: "×" },
  { path: ["combat", "maximum-resistance"], label: "Resistance ceiling", description: "Maximum combined resistance from all sources. Full immunity is configured separately.", fallback: 0.85, min: 0, max: 0.999999, step: 0.01, suffix: "%" },
  { path: ["combat", "global-cooldown-ticks"], label: "Global cooldown", description: "Shared player-wide cooldown after a successful ability cast. Set to zero to disable.", fallback: 0, min: 0, step: 1, suffix: "ticks" },
  { path: ["combat", "resources", "mana-maximum"], label: "Maximum mana", description: "Maximum persistent mana pool.", fallback: 100, min: 0.000001, step: 1 },
  { path: ["combat", "resources", "stamina-maximum"], label: "Maximum stamina", description: "Maximum persistent stamina pool.", fallback: 100, min: 0.000001, step: 1 },
  { path: ["combat", "resources", "mana-regeneration-per-second"], label: "Mana regeneration", description: "Mana restored each second.", fallback: 2, min: 0, step: 0.25 },
  { path: ["combat", "resources", "stamina-regeneration-per-second"], label: "Stamina regeneration", description: "Stamina restored each second.", fallback: 5, min: 0, step: 0.25 },
  { path: ["combat", "attributes", "strength-physical-damage-per-point"], label: "Strength → physical damage", description: "Physical damage bonus per effective Strength point.", fallback: 0.01, min: 0, step: 0.001 },
  { path: ["combat", "attributes", "dexterity-attack-speed-per-point"], label: "Dexterity → attack speed", description: "Attack speed bonus per effective Dexterity point. Dexterity does not change critical chance.", fallback: 0.005, min: 0, step: 0.001 },
  { path: ["combat", "attributes", "vitality-maximum-health-per-point"], label: "Vitality → maximum health", description: "Maximum health bonus per effective Vitality point.", fallback: 1, min: 0, step: 0.1 },
  { path: ["combat", "attributes", "intelligence-maximum-mana-per-point"], label: "Intelligence → maximum mana", description: "Maximum mana bonus per effective Intelligence point.", fallback: 5, min: 0, step: 0.25 },
];

function getValue(content: string, path: string[], fallback: number): number {
  try {
    const value = readYamlValue(content, path);
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  } catch { return fallback; }
}

function getBoolean(content: string, path: string[], fallback: boolean): boolean {
  try {
    const value = readYamlValue(content, path);
    return typeof value === "boolean" ? value : fallback;
  } catch { return fallback; }
}

function getString(content: string, path: string[], fallback: string): string {
  try {
    const value = readYamlValue(content, path);
    return typeof value === "string" ? value : fallback;
  } catch { return fallback; }
}

function NumericField({ setting, content, onChange }: { setting: NumericSetting; content: string; onChange: (path: string[], value: number) => void }) {
  const value = getValue(content, setting.path, setting.fallback);
  const displayValue = setting.suffix === "%" ? value * 100 : value;
  return <label className="combat-field">
    <span className="combat-field-copy"><strong>{setting.label}</strong><small>{setting.description}</small></span>
    <span className="combat-input-wrap"><input type="number" min={setting.min * (setting.suffix === "%" ? 100 : 1)} max={setting.max === undefined ? undefined : setting.max * (setting.suffix === "%" ? 100 : 1)} step={setting.step * (setting.suffix === "%" ? 100 : 1)} value={Number(displayValue.toFixed(6))} onChange={(event) => {
      const next = event.currentTarget.valueAsNumber;
      if (!Number.isFinite(next)) return;
      const normalized = setting.suffix === "%" ? next / 100 : next;
      if (normalized < setting.min || (setting.max !== undefined && normalized > setting.max)) return;
      onChange(setting.path, normalized);
    }} /><em>{setting.suffix === "%" ? "%" : setting.suffix ?? ""}</em></span>
  </label>;
}

function ToggleField({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="combat-toggle"><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.currentTarget.checked)}/><i/></label>;
}

export default function CombatEditor({ file, onContentChange }: Props) {
  const content = file.content;
  const [saveError, setSaveError] = useState("");
  const [abilityId, setAbilityId] = useState("");
  const combatSections = useMemo(() => {
    try { return readYamlMapEntries(content, []); } catch { return []; }
  }, [content]);
  const combatCount = combatSections.filter(([key]) => key === "combat").length;
  const combatEntries = useMemo(() => {
    try { return readYamlMapEntries(content, ["combat"]); } catch { return []; }
  }, [content]);
  const abilityEntries = useMemo(() => {
    try { return readYamlMapEntries(content, ["abilities"]); } catch { return []; }
  }, [content]);
  const abilitiesCount = abilityEntries.length;
  const hasCombat = combatCount === 1 && combatEntries.length > 0;

  function update(path: string[], value: unknown) {
    try {
      const next = updateYamlValue(content, path, value);
      onContentChange(next);
      setSaveError("");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "The setting could not be updated.");
    }
  }

  function addAbility() {
    const id = abilityId.trim();
    if (!/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(id)) {
      setSaveError("Ability IDs must use 1–64 lowercase letters, numbers, dots, underscores, or hyphens.");
      return;
    }
    if (abilityEntries.some(([key]) => key === id)) {
      setSaveError("An ability with that ID already exists.");
      return;
    }
    update(["abilities", id], {
      "maximum-range": 10,
      "allow-friendly-fire": false,
      "require-line-of-sight": true,
      "cooldown-ticks": 20,
      "resource-type": "MANA",
      "resource-cost": 10,
      "targeting-mode": "MANUAL",
    });
    setAbilityId("");
  }

  return <div className="combat-editor">
    <div className="page-heading">
      <div className="eyebrow">DESIGN HUB / COMBAT & ABILITIES</div>
      <h1>Combat <span>Studio.</span></h1>
      <p className="page-subtitle">Tune damage rules, player resources, attribute scaling, and ability definitions using settings verified against Aetheriam's implementation.</p>
    </div>
    <div className="combat-source-note"><Shield size={16}/><span>Schema source: Aetheriam <code>CombatConfigurationValidator</code>, <code>CombatResourcePolicy</code>, <code>CoreAttributeScaling</code>, and <code>AbilityConfiguration</code>.</span></div>
    {!file.parseable && <div className="combat-warning"><AlertCircle size={16}/> This YAML file has syntax errors. Fix the file before editing settings.</div>}
    {combatCount > 1 && <div className="combat-warning"><AlertCircle size={16}/> This file contains duplicate top-level combat sections. Resolve the duplicates manually before editing to avoid changing the wrong section.</div>}
    {saveError && <div className="combat-warning"><AlertCircle size={16}/>{saveError}</div>}
    {hasCombat && file.parseable ? <>
      <section className="combat-panel">
        <div className="combat-panel-heading"><div className="combat-icon"><Swords size={19}/></div><div><h2>Combat rules</h2><p>Global damage and critical-strike behavior.</p></div></div>
        <ToggleField label="Combat system enabled" description="Master switch for Aetheriam's custom combat configuration." checked={getBoolean(content, ["combat", "enabled"], true)} onChange={(value) => update(["combat", "enabled"], value)}/>
        <div className="combat-field-grid">{numericSettings.slice(0, 4).map((setting) => <NumericField key={setting.path.join(".")} setting={setting} content={content} onChange={update}/>)}</div>
        <div className="combat-toggle-grid">
          <ToggleField label="Critical before mitigation" description="Resolve critical damage before defensive mitigation." checked={getBoolean(content, ["combat", "critical-before-mitigation"], true)} onChange={(value) => update(["combat", "critical-before-mitigation"], value)}/>
          <ToggleField label="True damage ignores resistance" description="TRUE damage bypasses resistance calculations." checked={getBoolean(content, ["combat", "true-damage-ignores-resistance"], true)} onChange={(value) => update(["combat", "true-damage-ignores-resistance"], value)}/>
          <ToggleField label="Interrupt casts on damage" description="Interrupt an active cast when its caster takes damage." checked={getBoolean(content, ["combat", "cast-interruption", "on-damage"], true)} onChange={(value) => update(["combat", "cast-interruption", "on-damage"], value)}/>
          <ToggleField label="Interrupt casts on movement" description="Interrupt an active cast when its caster moves." checked={getBoolean(content, ["combat", "cast-interruption", "on-movement"], true)} onChange={(value) => update(["combat", "cast-interruption", "on-movement"], value)}/>
        </div>
      </section>
      <section className="combat-panel">
        <div className="combat-panel-heading"><div className="combat-icon blue"><Zap size={19}/></div><div><h2>Mana & stamina</h2><p>Persistent resource pools and regeneration. Values are applied once per second.</p></div></div>
        <div className="combat-field-grid">{numericSettings.slice(4, 8).map((setting) => <NumericField key={setting.path.join(".")} setting={setting} content={content} onChange={update}/>)}</div>
        <label className="combat-select-field"><span><strong>Resource policy on death</strong><small>KEEP retains balances, RESET refills both pools, EMPTY sets both to zero.</small></span><select value={getString(content, ["combat", "resources", "death-policy"], "KEEP")} onChange={(event) => update(["combat", "resources", "death-policy"], event.currentTarget.value)}><option value="KEEP">Keep current balances</option><option value="RESET">Refill both pools</option><option value="EMPTY">Empty both pools</option></select></label>
      </section>
      <section className="combat-panel">
        <div className="combat-panel-heading"><div className="combat-icon green"><ActivityIcon/></div><div><h2>Attribute scaling</h2><p>Configure how effective core attributes contribute to combat and resource values.</p></div></div>
        <div className="combat-field-grid">{numericSettings.slice(8).map((setting) => <NumericField key={setting.path.join(".")} setting={setting} content={content} onChange={update}/>)}</div>
      </section>
    </> : <div className="combat-empty"><Info size={20}/><strong>No unique combat section available</strong><span>Import a YAML file with one valid top-level <code>combat:</code> section to enable this editor.</span></div>}
    <section className="combat-panel abilities-panel">
      <div className="combat-panel-heading"><div className="combat-icon purple"><Zap size={19}/></div><div><h2>Ability definitions</h2><p>Abilities are opt-in. Every ability must explicitly define its range, friendly-fire policy, line-of-sight policy, cooldown, and resource cost.</p></div></div>
      <div className="ability-create-row"><input value={abilityId} onChange={(event) => setAbilityId(event.currentTarget.value)} placeholder="new-ability-id" aria-label="New ability ID"/><button className="primary-button" onClick={addAbility} disabled={!file.parseable}><Plus size={15}/> Add ability</button></div>
      <div className="ability-rules"><Info size={14}/> New entries start with editable starter values. Valid resource types: NONE, MANA, STAMINA. Valid targeting modes: MANUAL, AUTO, AREA, SELF. AREA targeting requires an area radius.</div>
      {abilitiesCount === 0 ? <p className="no-abilities">No abilities are currently configured. Add one above to create an opt-in ability definition.</p> : abilityEntries.map(([id, raw]) => {
        const fields = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
        return <div className="ability-card" key={id}>
          <div className="ability-card-title"><strong>{id}</strong><span>{String(fields["targeting-mode"] ?? "MANUAL")} targeting</span></div>
          <div className="ability-field-grid">
            <label><span>Maximum range</span><input type="number" min="0.001" step="0.5" value={Number(fields["maximum-range"] ?? 10)} onChange={(e) => { if (Number.isFinite(e.currentTarget.valueAsNumber) && e.currentTarget.valueAsNumber > 0) update(["abilities", id, "maximum-range"], e.currentTarget.valueAsNumber); }}/></label>
            <label><span>Cooldown (ticks)</span><input type="number" min="0" step="1" value={Number(fields["cooldown-ticks"] ?? 0)} onChange={(e) => { if (Number.isInteger(e.currentTarget.valueAsNumber) && e.currentTarget.valueAsNumber >= 0) update(["abilities", id, "cooldown-ticks"], e.currentTarget.valueAsNumber); }}/></label>
            <label><span>Resource type</span><select value={String(fields["resource-type"] ?? "MANA")} onChange={(e) => { let next = updateYamlValue(content, ["abilities", id, "resource-type"], e.currentTarget.value); if (e.currentTarget.value === "NONE") next = updateYamlValue(next, ["abilities", id, "resource-cost"], 0); onContentChange(next); setSaveError(""); }}><option>NONE</option><option>MANA</option><option>STAMINA</option></select></label>
            <label><span>Resource cost</span><input type="number" min="0" step="0.5" value={Number(fields["resource-cost"] ?? 0)} onChange={(e) => { if (Number.isFinite(e.currentTarget.valueAsNumber) && e.currentTarget.valueAsNumber >= 0) update(["abilities", id, "resource-cost"], e.currentTarget.valueAsNumber); }}/></label>
            <label><span>Targeting mode</span><select value={String(fields["targeting-mode"] ?? "MANUAL")} onChange={(e) => { try { let next = content; if (e.currentTarget.value === "AREA") next = updateYamlValue(next, ["abilities", id, "area-radius"], Number(fields["area-radius"] ?? 3)); else next = deleteYamlValue(next, ["abilities", id, "area-radius"]); next = updateYamlValue(next, ["abilities", id, "targeting-mode"], e.currentTarget.value); onContentChange(next); setSaveError(""); } catch (error) { setSaveError(error instanceof Error ? error.message : "Unable to update targeting mode."); } }}><option>MANUAL</option><option>AUTO</option><option>AREA</option><option>SELF</option></select></label>
            <label><span>Critical chance bonus</span><input type="number" min="0" step="0.01" value={Number(fields["critical-chance-bonus"] ?? 0)} onChange={(e) => { if (Number.isFinite(e.currentTarget.valueAsNumber) && e.currentTarget.valueAsNumber >= 0) update(["abilities", id, "critical-chance-bonus"], e.currentTarget.valueAsNumber); }}/></label>
            {fields["targeting-mode"] === "AREA" && <label><span>Area radius</span><input type="number" min="0.001" step="0.5" value={Number(fields["area-radius"] ?? 1)} onChange={(e) => { if (Number.isFinite(e.currentTarget.valueAsNumber) && e.currentTarget.valueAsNumber > 0) update(["abilities", id, "area-radius"], e.currentTarget.valueAsNumber); }}/></label>}
          </div>
          <div className="ability-toggles">
            <ToggleField label="Allow friendly fire" description="May affect friendly entities." checked={fields["allow-friendly-fire"] === true} onChange={(value) => update(["abilities", id, "allow-friendly-fire"], value)}/>
            <ToggleField label="Require line of sight" description="Requires a clear line of sight." checked={fields["require-line-of-sight"] !== false} onChange={(value) => update(["abilities", id, "require-line-of-sight"], value)}/>
          </div>
          <button className="ability-remove" onClick={() => {
            try {
              const next = deleteYamlValue(content, ["abilities", id]);
              onContentChange(next);
            } catch (error) { setSaveError(error instanceof Error ? error.message : "Unable to remove ability."); }
          }}>Remove ability</button>
        </div>;
      })}
    </section>
    <div className="combat-editor-footer"><Check size={15}/> Changes are written into the imported YAML draft. Unrecognized settings remain in the document. Export your files from the Export Center when ready.</div>
  </div>;
}

function ActivityIcon() { return <Swords size={19}/>; }
