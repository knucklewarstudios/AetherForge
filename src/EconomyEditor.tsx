import { useMemo, useState } from "react";
import { Coins, Info, Plus, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> { try { return readYamlMapEntries(content, path); } catch { return []; } }
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="ecology-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function TextField({ label, value, onCommit, hint }: { label: string; value: unknown; onCommit: (value: string) => void; hint?: string }) {
  return <Field label={label} hint={hint}><input defaultValue={String(value ?? "")} onBlur={(event) => onCommit(event.currentTarget.value)} /></Field>;
}
function NumberField({ label, value, onCommit, min, max }: { label: string; value: unknown; onCommit: (value: number) => void; min: number; max: number }) {
  return <Field label={label}><input type="number" min={min} max={max} step={1} defaultValue={Number(value)} onBlur={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(next) && next >= min && next <= max) onCommit(next); }} /></Field>;
}
export default function EconomyEditor({ file, onContentChange }: Props) {
  const [currencyId, setCurrencyId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const content = file.content;
  const currencies = useMemo(() => entries(content, ["economy", "currencies"]), [content]);
  const vendors = useMemo(() => entries(content, ["economy", "vendors"]), [content]);
  const rewards = useMemo(() => entries(content, ["economy", "combat-kill-rewards"]), [content]);
  const rootCount = entries(content, []).filter(([key]) => key === "economy").length;
  const blocked = !file.parseable || rootCount > 1 || file.issues.some((issue) => issue.code === "duplicate-key" && issue.section === "economy");
  const hasSection = file.sections.some((section) => section.key === "economy");

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The economy setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The economy definition could not be removed."); }
  }
  function addId(raw: string, existing: Array<[string, unknown]>, label: string, pattern: RegExp) {
    const id = raw.trim();
    if (!pattern.test(id) || existing.some(([key]) => key === id)) {
      setError(label + " ID is invalid or already exists. Use lowercase letters, numbers, underscores, and hyphens."); return null;
    }
    return id;
  }
  function addCurrency() {
    const id = addId(currencyId, currencies, "Currency", /^[a-z0-9][a-z0-9_-]{1,31}$/); if (!id) return;
    update(["economy", "currencies", id], { name: id.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()), symbol: id.slice(0, 2).toUpperCase(), purpose: "Custom currency for configured trade and services." });
    setCurrencyId("");
  }
  function addVendor() {
    const id = addId(vendorId, vendors, "Vendor", /^[a-z0-9][a-z0-9_-]{1,63}$/); if (!id) return;
    update(["economy", "vendors", id], { "npc-id": "replace-with-npc-id", region: "replace-with-region-id", currency: currencies[0]?.[0] ?? "gold", "restock-interval-seconds": 3600, stock: { BREAD: { "base-price": 4, "initial-stock": 24, "maximum-stock": 64, "restock-units": 8 } } });
    setVendorId("");
  }
  if (!hasSection) return null;
  return <div className="ecology-editor">
    <div className="ecology-heading"><div className="ecology-heading-icon"><Coins size={22}/></div><div><div className="eyebrow">ECONOMY STUDIO</div><h2>Currencies & commerce</h2><p>Configure currency identities, creature-kill payouts, and regional physical vendors.</p></div></div>
    <div className="ecology-source-note"><Info size={15}/><span>Controls follow Aetheriam's EconomyConfiguration, CurrencyDefinition, VendorConfiguration, VendorDefinition, and VendorRules. Vendors require valid NPC and exploration-region IDs, a configured currency, non-empty item stock, and an interval of 60–604800 seconds. Material names are checked by Aetheriam's Bukkit runtime.</span></div>
    {blocked ? <div className="ecology-blocked"><Info size={19}/><div><strong>Economy editor locked: duplicate or invalid YAML</strong><p>Resolve duplicate economy mappings or YAML syntax errors manually. Both entries are retained; AetherForge will not guess which one the server should load.</p></div></div> : <>
      {error && <div className="ecology-error">{error}</div>}
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Currency definitions</h3><p>{currencies.length} configured currency/currencies. Gold is supplied by Aetheriam when no currency definition is present.</p></div></div>
        <div className="ecology-create-row"><input value={currencyId} onChange={(event) => setCurrencyId(event.currentTarget.value)} placeholder="aether_shards" aria-label="New currency ID"/><button className="primary-button" onClick={addCurrency}><Plus size={15}/> Add currency</button></div>
        {currencies.length === 0 && <p className="ecology-empty">No explicit currencies. Aetheriam supplies its built-in gold currency.</p>}
        {currencies.map(([id, raw]) => { const f = object(raw), base = ["economy", "currencies", id] as Array<string | number>; return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid"><TextField label="Display name" value={f.name} onCommit={(v) => update([...base, "name"], v)}/><TextField label="Symbol" value={f.symbol} hint="1–8 characters" onCommit={(v) => update([...base, "symbol"], v)}/><TextField label="Purpose" value={f.purpose} hint="1–160 characters" onCommit={(v) => update([...base, "purpose"], v)}/></div>
        </article>; })}
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Combat kill rewards</h3><p>{rewards.length} entity reward rule(s). Unlisted entity types receive no reward; player kills are never paid.</p></div></div>
        {rewards.length === 0 && <p className="ecology-empty">No kill rewards configured.</p>}
        {rewards.map(([entity, raw]) => { const f = object(raw), base = ["economy", "combat-kill-rewards", entity] as Array<string | number>; return <article className="ecology-card" key={entity}>
          <div className="ecology-card-title"><strong>{entity}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid"><Field label="Currency"><select value={String(f.currency ?? "gold")} onChange={(event) => update([...base, "currency"], event.currentTarget.value)}>{!currencies.some(([id]) => id === "gold") && <option value="gold">gold (built-in)</option>}{currencies.map(([id]) => <option key={id} value={id}>{id}</option>)}{Boolean(f.currency) && !currencies.some(([id]) => id === f.currency) && f.currency !== "gold" && <option value={String(f.currency)}>{String(f.currency)}</option>}</select></Field><NumberField label="Reward amount" value={f.amount ?? 0} min={1} max={1000000000} onCommit={(v) => update([...base, "amount"], v)}/></div>
        </article>; })}
        <p className="ecology-runtime-note">Entity names are parsed by Aetheriam's Bukkit EntityType registry. This editor preserves the identifier as text and does not invent an enum list.</p>
      </section>
      <section className="ecology-panel">
        <div className="ecology-panel-heading"><div><h3>Regional physical vendors</h3><p>{vendors.length} vendor definition(s). Vendors buy player items and restock automatically; no transaction fees apply.</p></div></div>
        <div className="ecology-create-row"><input value={vendorId} onChange={(event) => setVendorId(event.currentTarget.value)} placeholder="harbor-market" aria-label="New vendor ID"/><button className="primary-button" onClick={addVendor}><Plus size={15}/> Add vendor</button></div>
        {vendors.length === 0 && <p className="ecology-empty">No physical vendors configured.</p>}
        {vendors.map(([id, raw]) => { const f = object(raw), base = ["economy", "vendors", id] as Array<string | number>, stock = Object.entries(object(f.stock)); return <article className="ecology-card" key={id}>
          <div className="ecology-card-title"><strong>{id}</strong><button className="ecology-remove" onClick={() => remove(base)}><Trash2 size={14}/> Remove</button></div>
          <div className="ecology-grid"><TextField label="NPC identity ID" value={f["npc-id"]} onCommit={(v) => update([...base, "npc-id"], v.toLowerCase())}/><TextField label="Exploration region ID" value={f.region} onCommit={(v) => update([...base, "region"], v.toLowerCase())}/><Field label="Currency"><select value={String(f.currency ?? "gold")} onChange={(event) => update([...base, "currency"], event.currentTarget.value)}>{!currencies.some(([key]) => key === "gold") && <option value="gold">gold (built-in)</option>}{currencies.map(([key]) => <option key={key} value={key}>{key}</option>)}{Boolean(f.currency) && !currencies.some(([key]) => key === f.currency) && f.currency !== "gold" && <option value={String(f.currency)}>{String(f.currency)}</option>}</select></Field><NumberField label="Restock interval (seconds)" value={f["restock-interval-seconds"] ?? 3600} min={60} max={604800} onCommit={(v) => update([...base, "restock-interval-seconds"], v)}/></div>
          <div className="ecology-subheading">Stock items (maximum 54)</div>
          <div className="ecology-create-row"><input value={stockDrafts[id] ?? ""} onChange={(event) => setStockDrafts((current) => ({ ...current, [id]: event.currentTarget.value.toUpperCase() }))} placeholder="IRON_INGOT" aria-label={"New stock material for " + id}/><button className="primary-button" disabled={stock.length >= 54} onClick={() => { const material = (stockDrafts[id] ?? "").trim(); if (!/^[A-Z0-9_]+$/.test(material) || stock.some(([key]) => key === material)) { setError("Enter a unique Bukkit material identifier using uppercase letters, numbers, and underscores."); return; } update([...base, "stock", material], { "base-price": 1, "initial-stock": 0, "maximum-stock": 1, "restock-units": 0 }); setStockDrafts((current) => ({ ...current, [id]: "" })); }}><Plus size={15}/> Add stock item</button></div>
          {stock.map(([material, item]) => { const s = object(item), path = [...base, "stock", material]; return <div className="ecology-card" key={material}><div className="ecology-card-title"><strong>{material}</strong><button className="ecology-remove" onClick={() => remove(path)}><Trash2 size={14}/> Remove item</button></div><div className="ecology-grid"><NumberField label="Base price" value={s["base-price"] ?? 1} min={1} max={Number.MAX_SAFE_INTEGER} onCommit={(v) => update([...path, "base-price"], v)}/><NumberField label="Initial stock" value={s["initial-stock"] ?? 0} min={0} max={1000000} onCommit={(v) => update([...path, "initial-stock"], v)}/><NumberField label="Maximum stock" value={s["maximum-stock"] ?? 1} min={1} max={1000000} onCommit={(v) => update([...path, "maximum-stock"], v)}/><NumberField label="Restock units" value={s["restock-units"] ?? 0} min={0} max={1000000} onCommit={(v) => update([...path, "restock-units"], v)}/></div></div>; })}
          <p className="ecology-runtime-note">Stock material keys must be valid non-air Bukkit item materials. Initial stock cannot exceed maximum stock. Vendor IDs, NPC IDs, and region IDs must use 2–64 lowercase letters, numbers, underscores, or hyphens.</p>
        </article>; })}
      </section>
    </>}
  </div>;
}
