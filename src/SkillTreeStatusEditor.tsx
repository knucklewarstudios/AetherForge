import { useMemo, useState } from "react";
import { Activity, Info, Plus, Trash2, Zap } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const categories = ["BENEFICIAL", "HARMFUL", "CROWD_CONTROL"];
const policies = ["REFRESH_DURATION", "REPLACE_IF_STRONGER", "STACK_INTENSITY", "IGNORE"];
const actions = ["DAMAGE", "HEAL"];
const damageTypes = ["PHYSICAL", "MAGICAL", "TRUE"];
const idPattern = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
const object = (value: unknown): Mapping => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="combat-config-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

export default function SkillTreeStatusEditor({ file, onContentChange }: Props) {
  const content = file.content;
  const [treeId, setTreeId] = useState("");
  const [effectId, setEffectId] = useState("");
  const [periodicId, setPeriodicId] = useState("");
  const [error, setError] = useState("");
  const trees = useMemo(() => entries(content, ["skill-trees"]), [content]);
  const effects = useMemo(() => entries(content, ["status-effects", "definitions"]), [content]);
  const periodic = useMemo(() => entries(content, ["status-effects", "periodic"]), [content]);
  const abilityIds = useMemo(() => entries(content, ["abilities"]).map(([id]) => id), [content]);
  const duplicateRoots = ["skill-trees", "status-effects"].filter((key) => file.sections.filter((section) => section.key === key).length > 1);
  const hasSkillTrees = file.sections.some((section) => section.key === "skill-trees");
  const hasStatusEffects = file.sections.some((section) => section.key === "status-effects");
  const blocked = !file.parseable || duplicateRoots.length > 0;

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The combat configuration could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The configuration entry could not be removed."); }
  }
  function addTree() {
    if (abilityIds.length === 0) { setError("Create at least one ability before adding a skill tree."); return; }
    const id = treeId.trim();
    if (!idPattern.test(id) || trees.some(([key]) => key === id)) { setError("Use a unique lowercase skill-tree ID (1–64 characters)."); return; }
    update(["skill-trees", id], { first_node: { ability: abilityIds[0] ?? "configure-an-ability-first", "required-level": 1, prerequisites: [] } });
    setTreeId("");
  }
  function addNode(tree: string) {
    if (abilityIds.length === 0) { setError("Create at least one ability before adding a skill-tree node."); return; }
    const current = entries(content, ["skill-trees", tree]);
    let index = 1;
    while (current.some(([id]) => id === `node_${index}`)) index += 1;
    update(["skill-trees", tree, `node_${index}`], { ability: abilityIds[0] ?? "configure-an-ability-first", "required-level": 1, prerequisites: [] });
  }
  function addEffect() {
    const id = effectId.trim();
    if (!idPattern.test(id) || id === "stun" || effects.some(([key]) => key === id)) { setError("Use a unique lowercase effect ID. The built-in 'stun' ID is reserved."); return; }
    update(["status-effects", "definitions", id], { category: "HARMFUL", "stacking-policy": "REFRESH_DURATION", "maximum-stacks": 1 });
    setEffectId("");
  }
  function addPeriodic() {
    const id = periodicId.trim();
    if (!idPattern.test(id) || periodic.some(([key]) => key === id) || !effects.some(([key]) => key === id)) { setError("Periodic actions must use a unique ID that already exists in Status Effect Definitions."); return; }
    update(["status-effects", "periodic", id], { action: "DAMAGE", "interval-ticks": 20, "amount-per-pulse": 1, "potency-scale": 0, "stack-scale": 0, "maximum-amount-per-pulse": 1, "damage-type": "PHYSICAL" });
    setPeriodicId("");
  }
  if (!hasSkillTrees && !hasStatusEffects) return null;

  return <div className="combat-configuration-substudio">
    <div className="combat-substudio-heading"><div className="combat-icon purple"><Zap size={19}/></div><div><div className="eyebrow">SKILLS & STATUS EFFECTS</div><h2>Skill trees & status effects</h2><p>Connect level-gated nodes to configured abilities and define effect stacking and periodic actions.</p></div></div>
    <div className="combat-substudio-note"><Info size={14}/><span>These editors follow Aetheriam's SkillTreeConfiguration, StatusEffectConfiguration, and PeriodicStatusEffectConfiguration. Skill-tree nodes require a configured ability, a level from 1–100, and prerequisite node IDs from the same tree.</span></div>
    {blocked && <div className="combat-warning"><Info size={16}/> {duplicateRoots.length ? `Duplicate top-level mapping(s): ${duplicateRoots.join(", ")}. Both copies are preserved; resolve them manually before editing.` : "YAML syntax errors must be resolved before editing."}</div>}
    {error && <div className="combat-warning">{error}</div>}
    {!blocked && hasSkillTrees && <section className="combat-panel">
      <div className="combat-panel-heading"><div className="combat-icon purple"><Zap size={19}/></div><div><h2>Skill trees</h2><p>Every node unlocks one ability and can require earlier nodes in the same tree.</p></div></div>
      <div className="combat-config-create"><input value={treeId} onChange={e => setTreeId(e.currentTarget.value)} placeholder="new-tree-id" aria-label="New skill tree ID"/><button className="primary-button" onClick={addTree} disabled={abilityIds.length === 0}><Plus size={14}/> Add tree</button></div>
      {trees.map(([id]) => {
        const nodes = entries(content, ["skill-trees", id]);
        return <article className="combat-config-card" key={id}>
          <div className="combat-config-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["skill-trees", id])}><Trash2 size={14}/> Remove tree</button></div>
          {nodes.map(([nodeId, rawNode]) => {
            const node = object(rawNode);
            return <div className="combat-config-node" key={nodeId}>
              <div className="combat-config-card-title"><strong>{nodeId}</strong><button className="ability-remove" onClick={() => remove(["skill-trees", id, nodeId])}><Trash2 size={13}/> Remove node</button></div>
              <div className="combat-config-grid">
                <Field label="Ability"><select value={String(node.ability ?? "")} onChange={e => update(["skill-trees", id, nodeId, "ability"], e.currentTarget.value)}>{!abilityIds.includes(String(node.ability ?? "")) && node.ability != null && <option value={String(node.ability)}>{String(node.ability)} (not currently defined)</option>}{abilityIds.map(value => <option key={value}>{value}</option>)}</select></Field>
                <Field label="Required character level" hint="Whole number, 1–100"><input type="number" min="1" max="100" step="1" value={Number(node["required-level"] ?? 1)} onChange={e => { const value=e.currentTarget.valueAsNumber; if(Number.isInteger(value)&&value>=1&&value<=100) update(["skill-trees",id,nodeId,"required-level"],value); }}/></Field>
                <Field label="Prerequisite node IDs" hint="Comma-separated; leave empty for no prerequisites"><input value={Array.isArray(node.prerequisites) ? (node.prerequisites as unknown[]).map(String).join(", ") : ""} onChange={e => update(["skill-trees",id,nodeId,"prerequisites"],e.currentTarget.value.split(",").map(x=>x.trim()).filter(Boolean))}/></Field>
              </div>
            </div>;
          })}
          <button className="secondary-button combat-config-add-node" onClick={() => addNode(id)} disabled={abilityIds.length === 0}><Plus size={13}/> Add node</button>
        </article>;
      })}
      {abilityIds.length === 0 && <p className="no-abilities">Create abilities in the Combat Studio before assigning them to skill-tree nodes.</p>}
    </section>}
    {!blocked && hasStatusEffects && <section className="combat-panel">
      <div className="combat-panel-heading"><div className="combat-icon green"><Activity size={19}/></div><div><h2>Status effect definitions</h2><p>Categories: BENEFICIAL, HARMFUL, CROWD_CONTROL. The built-in stun effect cannot be overridden.</p></div></div>
      <div className="combat-config-create"><input value={effectId} onChange={e => setEffectId(e.currentTarget.value)} placeholder="new-effect-id" aria-label="New status effect ID"/><button className="primary-button" onClick={addEffect}><Plus size={14}/> Add effect</button></div>
      {effects.map(([id, raw]) => {
        const effect = object(raw);
        const policy = String(effect["stacking-policy"] ?? "REFRESH_DURATION");
        return <article className="combat-config-card" key={id}>
          <div className="combat-config-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["status-effects","definitions",id])}><Trash2 size={14}/> Remove</button></div>
          <div className="combat-config-grid">
            <Field label="Category"><select value={String(effect.category ?? "HARMFUL")} onChange={e => update(["status-effects","definitions",id,"category"],e.currentTarget.value)}>{categories.map(x=><option key={x}>{x}</option>)}</select></Field>
            <Field label="Stacking policy"><select value={policy} onChange={e => {const next=e.currentTarget.value; try { let yaml=updateYamlValue(content,["status-effects","definitions",id,"stacking-policy"],next); if(next!=="STACK_INTENSITY") yaml=deleteYamlValue(yaml,["status-effects","definitions",id,"maximum-stacks"]); onContentChange(yaml); setError(""); } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to update stacking policy."); } }}>{policies.map(x=><option key={x}>{x}</option>)}</select></Field>
            {policy === "STACK_INTENSITY" && <Field label="Maximum stacks" hint="Positive whole number"><input type="number" min="1" step="1" value={Number(effect["maximum-stacks"] ?? 1)} onChange={e=>{const value=e.currentTarget.valueAsNumber;if(Number.isSafeInteger(value)&&value>=1)update(["status-effects","definitions",id,"maximum-stacks"],value);}}/></Field>}
          </div>
        </article>;
      })}
      <div className="combat-panel-heading combat-periodic-heading"><div className="combat-icon blue"><Activity size={19}/></div><div><h2>Periodic effect actions</h2><p>Opt-in damage or healing pulses attached to a registered status effect.</p></div></div>
      <div className="combat-config-create"><input value={periodicId} onChange={e => setPeriodicId(e.currentTarget.value)} placeholder="existing-effect-id" aria-label="Effect ID for periodic action"/><button className="primary-button" onClick={addPeriodic}><Plus size={14}/> Add periodic action</button></div>
      {periodic.map(([id, raw]) => {
        const item = object(raw);
        return <article className="combat-config-card" key={id}>
          <div className="combat-config-card-title"><strong>{id}</strong><button className="ability-remove" onClick={() => remove(["status-effects","periodic",id])}><Trash2 size={14}/> Remove</button></div>
          <div className="combat-config-grid">
            <Field label="Action"><select value={String(item.action ?? "DAMAGE")} onChange={e=>update(["status-effects","periodic",id,"action"],e.currentTarget.value)}>{actions.map(x=><option key={x}>{x}</option>)}</select></Field>
            <Field label="Interval (ticks)" hint="Positive whole number"><input type="number" min="1" step="1" value={Number(item["interval-ticks"] ?? 20)} onChange={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isSafeInteger(v)&&v>=1)update(["status-effects","periodic",id,"interval-ticks"],v);}}/></Field>
            <Field label="Amount per pulse" hint="Positive finite number"><input type="number" min="0.000001" step="0.1" value={Number(item["amount-per-pulse"] ?? 1)} onChange={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isFinite(v)&&v>0)update(["status-effects","periodic",id,"amount-per-pulse"],v);}}/></Field>
            <Field label="Potency scale" hint="Nonnegative"><input type="number" min="0" step="0.1" value={Number(item["potency-scale"] ?? 0)} onChange={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isFinite(v)&&v>=0)update(["status-effects","periodic",id,"potency-scale"],v);}}/></Field>
            <Field label="Stack scale" hint="Nonnegative"><input type="number" min="0" step="0.1" value={Number(item["stack-scale"] ?? 0)} onChange={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isFinite(v)&&v>=0)update(["status-effects","periodic",id,"stack-scale"],v);}}/></Field>
            <Field label="Maximum amount per pulse" hint="Must be at least the base amount"><input type="number" min={Number(item["amount-per-pulse"] ?? 1)} step="0.1" value={Number(item["maximum-amount-per-pulse"] ?? item["amount-per-pulse"] ?? 1)} onChange={e=>{const v=e.currentTarget.valueAsNumber;if(Number.isFinite(v)&&v>=Number(item["amount-per-pulse"] ?? 1))update(["status-effects","periodic",id,"maximum-amount-per-pulse"],v);}}/></Field>
            {String(item.action ?? "DAMAGE") === "DAMAGE" && <Field label="Damage type"><select value={String(item["damage-type"] ?? "PHYSICAL")} onChange={e=>update(["status-effects","periodic",id,"damage-type"],e.currentTarget.value)}>{damageTypes.map(x=><option key={x}>{x}</option>)}</select></Field>}
          </div>
        </article>;
      })}
    </section>}
    <div className="combat-editor-footer"><Info size={14}/> Unknown YAML settings remain untouched. Changes are made only to the imported draft and exported by AetherForge; no server is modified.</div>
  </div>;
}
