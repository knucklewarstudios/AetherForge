import { useMemo, useState } from "react";
import { AlertTriangle, Check, Gem, Info, Plus, Shield, Trash2, Wrench } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, readYamlValue, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
const slots = ["HEAD", "CHEST", "LEGS", "FEET", "HAND", "OFF_HAND"];
const rarities = ["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY"];
const attributes = ["STRENGTH", "DEXTERITY", "VITALITY", "INTELLIGENCE"];
const idPattern = /^[a-z][a-z0-9_-]{0,47}$/;
const materialPattern = /^[A-Z][A-Z0-9_]*$/;

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function countRoot(content: string, key: string): number {
  try { return readYamlMapEntries(content, []).filter(([name]) => name === key).length; } catch { return 0; }
}
function parsePairs(value: string): Record<string, number> {
  const result: Record<string, number> = {};
  for (const part of value.split(",").map((entry) => entry.trim()).filter(Boolean)) {
    const [key, raw] = part.split("=").map((entry) => entry.trim());
    const amount = Number(raw);
    if (!key || !Number.isFinite(amount)) throw new Error("Use comma-separated modifier pairs such as damage=1.5, critical_chance=0.02.");
    result[key] = amount;
  }
  return result;
}
function pairs(value: unknown): string {
  return Object.entries(object(value)).map(([key, amount]) => `${key}=${String(amount)}`).join(", ");
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="equipment-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

export default function EquipmentEditor({ file, onContentChange }: Props) {
  const [itemId, setItemId] = useState("");
  const [definitionId, setDefinitionId] = useState("");
  const [enchantmentId, setEnchantmentId] = useState("");
  const [costLevel, setCostLevel] = useState("1");
  const [error, setError] = useState("");
  const content = file.content;
  const duplicate = countRoot(content, "equipment") > 1;
  const root = object(readSafe(content, ["equipment"]));
  const items = useMemo(() => readSafeEntries(content, ["equipment", "items"]), [content]);
  const progression = object(root.progression);
  const prefixes = readSafeEntries(content, ["equipment", "progression", "prefixes"]);
  const suffixes = readSafeEntries(content, ["equipment", "progression", "suffixes"]);
  const gems = readSafeEntries(content, ["equipment", "progression", "gems"]);
  const enchantments = readSafeEntries(content, ["equipment", "progression", "enchantments"]);
  const costs = readSafeEntries(content, ["equipment", "progression", "upgrade-costs"]);

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The equipment setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The equipment setting could not be removed."); }
  }
  function addItem() {
    const id = itemId.trim().toUpperCase();
    if (!materialPattern.test(id) || Object.prototype.hasOwnProperty.call(object(readSafe(content, ["equipment", "items"])), id)) { setError("Enter a unique Minecraft item material ID, for example DIAMOND_HELMET."); return; }
    try {
      let next = updateYamlValue(content, ["equipment", "items", id], { slot: "HEAD", rarity: "COMMON", "minimum-level": 1, "minimum-attributes": {}, "minimum-durability-percent": 0 });
      onContentChange(next); setItemId(""); setError("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The item could not be added."); }
  }
  function addDefinition(group: "prefixes" | "suffixes" | "gems") {
    const id = definitionId.trim().toLowerCase();
    if (!idPattern.test(id) || Object.prototype.hasOwnProperty.call(object(readSafe(content, ["equipment", "progression", group])), id)) { setError("Enter a unique ID starting with a letter and containing only lowercase letters, numbers, underscores, or hyphens."); return; }
    update(["equipment", "progression", group, id], { weight: 1, modifiers: {} }); setDefinitionId("");
  }
  function addEnchantment() {
    const id = enchantmentId.trim().toLowerCase();
    if (!idPattern.test(id) || Object.prototype.hasOwnProperty.call(object(readSafe(content, ["equipment", "progression", "enchantments"])), id)) { setError("Enter a unique valid enchantment ID."); return; }
    update(["equipment", "progression", "enchantments", id], { "maximum-level": 1, "modifiers-per-level": {} }); setEnchantmentId("");
  }
  function addCost() {
    const level = Number(costLevel);
    if (!Number.isInteger(level) || level < 1 || level > Number(progression["maximum-upgrade-level"] ?? 10) || costs.some(([key]) => key === String(level))) { setError("Choose a unique target level within the configured upgrade limit."); return; }
    update(["equipment", "progression", "upgrade-costs", String(level)], { "currency-units": 1, materials: {} });
  }

  if (!file.parseable || !file.sections.some((section) => section.key === "equipment")) return null;
  return <div className="equipment-editor">
    <div className="equipment-editor-heading"><div className="equipment-heading-icon"><Gem size={20}/></div><div><div className="eyebrow">EQUIPMENT STUDIO</div><h2>Items & progression</h2><p>Configure item requirements, rarity metadata, upgrade progression, affixes, gems, custom enchantments, and upgrade costs.</p></div></div>
    {duplicate ? <div className="equipment-blocked"><AlertTriangle size={20}/><div><strong>Equipment editor locked: duplicate section detected</strong><p>This file contains more than one top-level <code>equipment:</code> mapping. AetherForge preserves every mapping and will not guess which one the server should use. Resolve the duplicate in the source file before using these controls. Your imported file remains unchanged.</p></div></div> : <>
      <section className="equipment-panel">
        <div className="equipment-panel-heading"><Shield size={18}/><div><h3>Item requirements</h3><p>Unlisted materials retain vanilla behavior. Rarity is metadata and does not bind items or restrict player trading.</p></div></div>
        <div className="equipment-create-row"><input value={itemId} onChange={(event) => setItemId(event.currentTarget.value)} placeholder="DIAMOND_HELMET" aria-label="Minecraft item material ID"/><button className="primary-button" onClick={addItem}><Plus size={15}/> Add item rule</button></div>
        {items.length === 0 ? <p className="equipment-empty">No item restrictions configured. Add a material to define its equipment requirements.</p> : items.map(([id, raw]) => {
          const fields = object(raw);
          const required = object(fields["minimum-attributes"]);
          return <article className="equipment-item-card" key={id}>
            <div className="equipment-card-title"><strong>{id}</strong><button className="equipment-remove" onClick={() => remove(["equipment", "items", id])}><Trash2 size={14}/> Remove rule</button></div>
            <div className="equipment-field-grid">
              <Field label="Equipment slot"><select value={String(fields.slot ?? "HEAD")} onChange={(event) => update(["equipment", "items", id, "slot"], event.currentTarget.value)}>{slots.map((slot) => <option key={slot}>{slot}</option>)}</select></Field>
              <Field label="Rarity" hint="Metadata only; no trade or binding restrictions."><select value={String(fields.rarity ?? "COMMON")} onChange={(event) => update(["equipment", "items", id, "rarity"], event.currentTarget.value)}>{rarities.map((rarity) => <option key={rarity}>{rarity}</option>)}</select></Field>
              <Field label="Minimum character level" hint="1–100"><input type="number" min="1" max="100" step="1" value={Number(fields["minimum-level"] ?? 1)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 1 && value <= 100) update(["equipment", "items", id, "minimum-level"], value); }}/></Field>
              <Field label="Minimum remaining durability" hint="0–100%"><input type="number" min="0" max="100" step="1" value={Number(fields["minimum-durability-percent"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 100) update(["equipment", "items", id, "minimum-durability-percent"], value); }}/></Field>
            </div>
            <div className="equipment-attributes"><strong>Minimum attributes</strong>{attributes.map((attribute) => <label key={attribute}><span>{attribute}</span><input aria-label={`${id} minimum ${attribute}`} type="number" min="0" step="1" value={Number(required[attribute] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0) { const next = { ...required }; if (value === 0) delete next[attribute]; else next[attribute] = value; update(["equipment", "items", id, "minimum-attributes"], next); } }}/></label>)}</div>
          </article>;
        })}
      </section>

      <section className="equipment-panel">
        <div className="equipment-panel-heading"><Wrench size={18}/><div><h3>Upgrade progression</h3><p>These definitions are stored as item metadata. Upgrade modifiers stack per level; supported combat keys include damage, critical_chance, and critical_multiplier.</p></div></div>
        <div className="equipment-field-grid">
          <Field label="Maximum upgrade level" hint="0–100"><input type="number" min="0" max="100" value={Number(progression["maximum-upgrade-level"] ?? 10)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 100) update(["equipment", "progression", "maximum-upgrade-level"], value); }}/></Field>
          <Field label="Maximum sockets per item" hint="0–16"><input type="number" min="0" max="16" value={Number(progression["maximum-sockets-per-item"] ?? 3)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 16) update(["equipment", "progression", "maximum-sockets-per-item"], value); }}/></Field>
          <Field label="Modifiers gained per upgrade level" hint="modifier=value, comma-separated"><input value={pairs(progression["upgrade-modifiers-per-level"])} placeholder="damage=1.5, critical_chance=0.01" onChange={(event) => { try { update(["equipment", "progression", "upgrade-modifiers-per-level"], parsePairs(event.currentTarget.value)); } catch (failure) { setError(failure instanceof Error ? failure.message : "Invalid modifiers."); } }}/></Field>
        </div>
        <div className="equipment-subheading"><strong>Affixes & socket gems</strong><span>Weighted definitions with numeric modifiers.</span></div>
        <div className="equipment-create-row"><input value={definitionId} onChange={(event) => setDefinitionId(event.currentTarget.value)} placeholder="new-definition-id" aria-label="New progression definition ID"/><button className="primary-button" onClick={() => addDefinition("prefixes")}><Plus size={14}/> Prefix</button><button className="secondary-button" onClick={() => addDefinition("suffixes")}>Suffix</button><button className="secondary-button" onClick={() => addDefinition("gems")}>Gem</button></div>
        {(["prefixes", "suffixes", "gems"] as const).map((group) => <div className="equipment-definition-group" key={group}><h4>{group}</h4>{readSafeEntries(content, ["equipment", "progression", group]).map(([id, raw]) => {
          const fields = object(raw);
          return <div className="equipment-definition-row" key={id}><strong>{id}</strong><Field label="Weight"><input type="number" min="1" max="1000000" value={Number(fields.weight ?? 1)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 1 && value <= 1000000) update(["equipment", "progression", group, id, "weight"], value); }}/></Field><Field label="Modifiers" hint="key=value pairs"><input value={pairs(fields.modifiers)} onChange={(event) => { try { update(["equipment", "progression", group, id, "modifiers"], parsePairs(event.currentTarget.value)); } catch (failure) { setError(failure instanceof Error ? failure.message : "Invalid modifiers."); } }}/></Field><button className="equipment-remove" onClick={() => remove(["equipment", "progression", group, id])}><Trash2 size={14}/></button></div>;
        })}</div>)}
        <div className="equipment-subheading"><strong>Custom enchantments</strong><span>Each enchantment has a maximum level and per-level modifiers.</span></div>
        <div className="equipment-create-row"><input value={enchantmentId} onChange={(event) => setEnchantmentId(event.currentTarget.value)} placeholder="new-enchantment-id" aria-label="New enchantment ID"/><button className="primary-button" onClick={addEnchantment}><Plus size={14}/> Add enchantment</button></div>
        {enchantments.map(([id, raw]) => { const fields = object(raw); return <div className="equipment-enchantment-row" key={id}><strong>{id}</strong><Field label="Maximum level"><input type="number" min="1" max="100" value={Number(fields["maximum-level"] ?? 1)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 1 && value <= 100) update(["equipment", "progression", "enchantments", id, "maximum-level"], value); }}/></Field><Field label="Modifiers per level" hint="key=value pairs"><input value={pairs(fields["modifiers-per-level"])} onChange={(event) => { try { update(["equipment", "progression", "enchantments", id, "modifiers-per-level"], parsePairs(event.currentTarget.value)); } catch (failure) { setError(failure instanceof Error ? failure.message : "Invalid modifiers."); } }}/></Field><button className="equipment-remove" onClick={() => remove(["equipment", "progression", "enchantments", id])}><Trash2 size={14}/></button></div>; })}
      </section>

      <section className="equipment-panel">
        <div className="equipment-panel-heading"><Gem size={18}/><div><h3>Upgrade costs</h3><p>Configure costs for reaching a target upgrade level. Each cost must require currency, materials, or both.</p></div></div>
        <div className="equipment-create-row"><input type="number" min="1" max={Number(progression["maximum-upgrade-level"] ?? 10)} value={costLevel} onChange={(event) => setCostLevel(event.currentTarget.value)} aria-label="Upgrade target level"/><button className="primary-button" onClick={addCost}><Plus size={14}/> Add upgrade cost</button></div>
        {costs.map(([level, raw]) => { const fields = object(raw); return <div className="equipment-cost-row" key={level}><strong>Level {level}</strong><Field label="Currency units"><input type="number" min="0" step="1" value={Number(fields["currency-units"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0) update(["equipment", "progression", "upgrade-costs", level, "currency-units"], value); }}/></Field><Field label="Material costs" hint="DIAMOND=2, EMERALD=4"><input value={Object.entries(object(fields.materials)).map(([key, amount]) => `${key}=${amount}`).join(", ")} onChange={(event) => { try { const next: Record<string, number> = {}; for (const part of event.currentTarget.value.split(",").map((entry) => entry.trim()).filter(Boolean)) { const [key, rawAmount] = part.split("=").map((entry) => entry.trim()); const amount = Number(rawAmount); if (!key || !materialPattern.test(key) || !Number.isInteger(amount) || amount < 1 || amount > 1000000) throw new Error("Use valid material IDs and integer amounts from 1 to 1,000,000."); next[key] = amount; } update(["equipment", "progression", "upgrade-costs", level, "materials"], next); } catch (failure) { setError(failure instanceof Error ? failure.message : "Invalid material costs."); } }}/></Field><button className="equipment-remove" onClick={() => remove(["equipment", "progression", "upgrade-costs", level])}><Trash2 size={14}/></button></div>; })}
      </section>
    </>}
    {error && <div className="equipment-error"><AlertTriangle size={15}/>{error}</div>}
    <div className="equipment-editor-footer"><Check size={15}/> Changes update the imported YAML draft. Unknown settings and unrelated sections are retained. Export remains file-only; no live server changes are made.</div>
  </div>;
}

function readSafe(content: string, path: string[]): unknown {
  try { return readYamlValue(content, path); } catch { return undefined; }
}
function readSafeEntries(content: string, path: string[]): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
