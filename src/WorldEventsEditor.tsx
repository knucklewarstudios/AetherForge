import { useMemo, useState } from "react";
import { CalendarClock, Info, Plus, Trash2, Trophy } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const triggers = ["SCHEDULED", "DYNAMIC", "BOTH"];
function object(value: unknown): Mapping {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
}
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
function rootCount(content: string, key: string): number {
  return entries(content, []).filter(([name]) => name === key).length;
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="world-event-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function NumberField({ label, value, onCommit, min, max }: { label: string; value: number; onCommit: (value: number) => void; min: number; max: number }) {
  return <Field label={label}><input type="number" min={min} max={max} step="1" defaultValue={value} onBlur={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(next) && next >= min && next <= max) onCommit(next); }}/></Field>;
}

export default function WorldEventsEditor({ file, onContentChange }: Props) {
  const [eventId, setEventId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const events = useMemo(() => entries(content, ["world-events", "definitions"]), [content]);
  const regions = useMemo(() => entries(content, ["exploration", "regions"]), [content]);
  const currencies = useMemo(() => entries(content, ["economy", "currencies"]), [content]);
  const blocked = rootCount(content, "world-events") > 1;
  const hasSection = file.sections.some((section) => section.key === "world-events");

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The world-event setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The world event could not be removed."); }
  }
  function addEvent() {
    const id = eventId.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id) || events.some(([key]) => key === id)) {
      setError("Event IDs must be unique, 2–64 lowercase characters using letters, numbers, underscores, or hyphens."); return;
    }
    if (regions.length === 0) { setError("Add an exploration region before creating a regional world event."); return; }
    update(["world-events", "definitions", id], {
      region: regions[0][0], title: "New World Event", description: "",
      trigger: "SCHEDULED", "target-entity": "ZOMBIE", "trigger-count": 5,
      "schedule-interval-seconds": 21600, "duration-seconds": 900,
      "objective-count": 10, "experience-reward": 0, "currency-reward": 0,
      "currency-id": currencies.some(([key]) => key === "gold") ? "gold" : currencies[0]?.[0] ?? "gold",
      "aftermath-seconds": 300, "aftermath-message": "The region is recovering from the encounter."
    });
    setEventId("");
  }

  if (!file.parseable || !hasSection) return null;
  return <div className="world-events-editor">
    <div className="world-events-heading"><div className="world-events-heading-icon"><CalendarClock size={21}/></div><div><div className="eyebrow">WORLD SYSTEMS STUDIO</div><h2>Regional world events</h2><p>Configure scheduled and activity-triggered encounters attached to existing exploration regions.</p></div></div>
    <div className="world-events-source-note"><Info size={15}/><span>Events start on a schedule, after regional kills, or both. Active objectives count qualifying kills by the configured target entity in the linked region. Completion or timeout distributes XP and currency individually by each participant's contribution. Regional aftermath delays the next start.</span></div>
    {blocked ? <div className="world-events-blocked"><Info size={19}/><div><strong>World Events editor locked: duplicate top-level section</strong><p>This YAML contains multiple <code>world-events:</code> mappings. Both are preserved. Resolve the duplicate manually before editing so AetherForge does not choose which mapping the server should load.</p></div></div> : <>
      {error && <div className="world-events-error">{error}</div>}
      <section className="world-events-panel">
        <div className="world-events-panel-heading"><div><h3>Configured events</h3><p>{events.length} event definition{events.length === 1 ? "" : "s"}</p></div></div>
        <div className="world-events-create-row"><input value={eventId} onChange={(event) => setEventId(event.currentTarget.value)} placeholder="north-woods-wolf-hunt" aria-label="New world event ID"/><button className="primary-button" onClick={addEvent}><Plus size={15}/> Add event</button></div>
        {regions.length === 0 && <p className="world-events-empty">No exploration regions are configured. Create a region before defining a regional event.</p>}
        {events.length === 0 && <p className="world-events-empty">No world events are configured. Add an event to define its trigger, target, objective, rewards, and regional aftermath.</p>}
        {events.map(([id, raw]) => {
          const fields = object(raw);
          return <article className="world-event-card" key={id}>
            <div className="world-event-card-title"><strong>{id}</strong><button className="world-event-remove" onClick={() => remove(["world-events", "definitions", id])}><Trash2 size={14}/> Remove event</button></div>
            <div className="world-event-field-grid">
              <Field label="Display title"><input defaultValue={String(fields.title ?? id)} onBlur={(event) => update(["world-events", "definitions", id, "title"], event.currentTarget.value)}/></Field>
              <Field label="Linked exploration region"><select value={String(fields.region ?? "")} onChange={(event) => update(["world-events", "definitions", id, "region"], event.currentTarget.value)}>{regions.map(([regionId, region]) => <option key={regionId} value={regionId}>{String(object(region).name ?? regionId)} ({regionId})</option>)}</select></Field>
              <Field label="Description"><textarea rows={2} defaultValue={String(fields.description ?? "")} onBlur={(event) => update(["world-events", "definitions", id, "description"], event.currentTarget.value)}/></Field>
              <Field label="Trigger mode" hint="How the event begins"><select value={String(fields.trigger ?? "SCHEDULED")} onChange={(event) => update(["world-events", "definitions", id, "trigger"], event.currentTarget.value)}>{triggers.map((trigger) => <option key={trigger}>{trigger}</option>)}</select></Field>
              <Field label="Target entity" hint="Bukkit living entity type; players are not valid"><input defaultValue={String(fields["target-entity"] ?? "ZOMBIE")} onBlur={(event) => update(["world-events", "definitions", id, "target-entity"], event.currentTarget.value.toUpperCase())}/></Field>
              <NumberField label="Regional kills to trigger" value={Number(fields["trigger-count"] ?? 5)} min={1} max={10000} onCommit={(value) => update(["world-events", "definitions", id, "trigger-count"], value)}/>
              <NumberField label="Schedule interval (seconds)" value={Number(fields["schedule-interval-seconds"] ?? 21600)} min={0} max={604800} onCommit={(value) => update(["world-events", "definitions", id, "schedule-interval-seconds"], value)}/>
              <NumberField label="Event duration (seconds)" value={Number(fields["duration-seconds"] ?? 900)} min={1} max={604800} onCommit={(value) => update(["world-events", "definitions", id, "duration-seconds"], value)}/>
              <NumberField label="Objective target (kills)" value={Number(fields["objective-count"] ?? 10)} min={1} max={10000} onCommit={(value) => update(["world-events", "definitions", id, "objective-count"], value)}/>
              <NumberField label="Experience reward pool" value={Number(fields["experience-reward"] ?? 0)} min={0} max={1000000000} onCommit={(value) => update(["world-events", "definitions", id, "experience-reward"], value)}/>
              <NumberField label="Currency reward pool" value={Number(fields["currency-reward"] ?? 0)} min={0} max={1000000000} onCommit={(value) => update(["world-events", "definitions", id, "currency-reward"], value)}/>
              <Field label="Reward currency"><select value={String(fields["currency-id"] ?? "gold")} onChange={(event) => update(["world-events", "definitions", id, "currency-id"], event.currentTarget.value)}>{currencies.map(([currencyId]) => <option key={currencyId} value={currencyId}>{currencyId}</option>)}</select></Field>
              <NumberField label="Aftermath duration (seconds)" value={Number(fields["aftermath-seconds"] ?? 300)} min={0} max={604800} onCommit={(value) => update(["world-events", "definitions", id, "aftermath-seconds"], value)}/>
              <Field label="Aftermath message"><textarea rows={2} defaultValue={String(fields["aftermath-message"] ?? "The region is recovering from the encounter.")} onBlur={(event) => update(["world-events", "definitions", id, "aftermath-message"], event.currentTarget.value)}/></Field>
            </div>
            <div className="world-event-runtime-note"><Trophy size={15}/><span>Rewards are contribution-weighted and paid to participants individually. Schedule interval must be at least 60 seconds when trigger mode is SCHEDULED or BOTH. DYNAMIC events ignore the schedule interval.</span></div>
          </article>;
        })}
      </section>
    </>}
  </div>;
}
