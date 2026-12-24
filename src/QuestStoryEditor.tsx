import { useMemo, useState } from "react";
import { BookOpen, Check, FileText, Info, Plus, ScrollText, Trash2 } from "lucide-react";
import { deleteYamlValue, readYamlMapEntries, updateYamlValue } from "./config/yaml-edit";
import type { ImportedConfigFile } from "./config/engine";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
type Mapping = Record<string, unknown>;
const questCategories = ["MAIN", "SIDE", "DAILY", "WORLD"];
const objectives = ["KILL", "BREAK", "COLLECT"];
const idPattern = /^[a-z0-9][a-z0-9._-]{1,63}$/;

function object(value: unknown): Mapping {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Mapping : {};
}
function entries(content: string, path: Array<string | number>): Array<[string, unknown]> {
  try { return readYamlMapEntries(content, path); } catch { return []; }
}
function rootCount(content: string, key: string): number {
  return entries(content, []).filter(([name]) => name === key).length;
}
function nextOrder(content: string): number {
  const values = [
    ...entries(content, ["story", "chapters"]).map(([, raw]) => Number(object(raw)["chronology-order"] ?? -1)),
    ...entries(content, ["story", "side-stories"]).map(([, raw]) => Number(object(raw)["chronology-order"] ?? -1)),
    ...entries(content, ["story", "lore"]).map(([, raw]) => Number(object(raw)["chronology-order"] ?? -1)),
  ].filter(Number.isFinite);
  return Math.max(0, ...values) + 10;
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="quest-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}
function TextField({ label, value, onCommit, hint, multiline = false }: { label: string; value: string; onCommit: (value: string) => void; hint?: string; multiline?: boolean }) {
  return <Field label={label} hint={hint}>{multiline ? <textarea defaultValue={value} onBlur={(event) => onCommit(event.currentTarget.value)} rows={3}/> : <input defaultValue={value} onBlur={(event) => onCommit(event.currentTarget.value)}/>}</Field>;
}

export default function QuestStoryEditor({ file, onContentChange }: Props) {
  const [questId, setQuestId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [sideStoryId, setSideStoryId] = useState("");
  const [loreId, setLoreId] = useState("");
  const [error, setError] = useState("");
  const content = file.content;
  const quests = useMemo(() => entries(content, ["quests", "definitions"]), [content]);
  const chapters = useMemo(() => entries(content, ["story", "chapters"]), [content]);
  const sides = useMemo(() => entries(content, ["story", "side-stories"]), [content]);
  const lore = useMemo(() => entries(content, ["story", "lore"]), [content]);
  const questRootCount = rootCount(content, "quests");
  const storyRootCount = rootCount(content, "story");
  const hasQuests = file.sections.some((section) => section.key === "quests");
  const hasStory = file.sections.some((section) => section.key === "story");
  const blocked = questRootCount > 1 || storyRootCount > 1;

  function update(path: Array<string | number>, value: unknown) {
    try { onContentChange(updateYamlValue(content, path, value)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The quest/story setting could not be updated."); }
  }
  function remove(path: Array<string | number>) {
    try { onContentChange(deleteYamlValue(content, path)); setError(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The quest/story entry could not be removed."); }
  }
  function addQuest() {
    const id = questId.trim().toLowerCase();
    if (!idPattern.test(id) || quests.some(([key]) => key === id)) { setError("Quest IDs must be unique, 2–64 lowercase characters using letters, numbers, dots, underscores, or hyphens."); return; }
    update(["quests", "definitions", id], { title: "New Quest", description: "Describe the quest objective.", category: "SIDE", objective: "KILL", target: "*", "required-progress": 1, "experience-reward": 0, "currency-reward": 0, "currency-id": "gold", repeatable: false });
    setQuestId("");
  }
  function addStoryEntry(kind: "chapters" | "side-stories" | "lore", rawId: string) {
    const id = rawId.trim().toLowerCase();
    const current = entries(content, ["story", kind]);
    if (!idPattern.test(id) || current.some(([key]) => key === id)) { setError("Use a unique 2–64 character lowercase ID for this story entry."); return; }
    const order = nextOrder(content);
    if (kind === "chapters") {
      const linked = new Set(chapters.map(([, raw]) => String(object(raw)["quest-id"] ?? "")));
      const main = quests.find(([questId, raw]) => object(raw).category === "MAIN" && !linked.has(questId));
      const quest = main?.[0] ?? "";
      if (!quest) { setError("Create a quest with category MAIN before adding a main-story chapter."); return; }
      update(["story", kind, id], { "quest-id": quest, "chronology-order": order, title: "New Chapter", summary: "Describe this chapter." });
      setChapterId("");
    } else if (kind === "side-stories") {
      const linked = new Set(sides.map(([, raw]) => String(object(raw)["quest-id"] ?? "")));
      const side = quests.find(([questId, raw]) => object(raw).category === "SIDE" && !linked.has(questId));
      const quest = side?.[0] ?? "";
      if (!quest) { setError("Create a quest with category SIDE before adding a side story."); return; }
      update(["story", kind, id], { "quest-id": quest, "chronology-order": order, title: "New Side Story", summary: "Describe this side story.", "requires-quests": [] });
      setSideStoryId("");
    } else {
      update(["story", kind, id], { "chronology-order": order, title: "New Lore Entry", text: "Write the lore text.", world: "world", x: 0, y: 64, z: 0 });
      setLoreId("");
    }
  }

  if (!file.parseable || (!hasQuests && !hasStory)) return null;
  return <div className="quest-story-editor">
    <div className="quest-story-heading"><div className="quest-story-heading-icon"><BookOpen size={21}/></div><div><div className="eyebrow">QUESTS & STORY STUDIO</div><h2>Quest definitions & narrative structure</h2><p>Build quest objectives and rewards, organize main chapters and side stories, and place discoverable lore using Aetheriam's supported schema.</p></div></div>
    <div className="quest-source-note"><Info size={15}/><span>Quest progress is persisted by Aetheriam. MAIN chapters unlock in order; side stories use prerequisite quests. Lore entries are discovered at configured world block coordinates.</span></div>
    {blocked && <div className="quest-blocked"><Info size={19}/><div><strong>Quests & Story editor locked: duplicate top-level section</strong><p>This YAML contains duplicate <code>quests:</code> or <code>story:</code> mappings. Both are preserved. Resolve the duplicate manually before editing so AetherForge does not guess which copy Aetheriam should load.</p></div></div>}
    {error && <div className="quest-error">{error}</div>}
    {!blocked && (hasQuests || hasStory) && <section className="quest-panel">
      <div className="quest-panel-heading"><ScrollText size={18}/><div><h3>Quest definitions</h3><p>Categories: MAIN, SIDE, DAILY, WORLD. Objectives: KILL, BREAK, COLLECT.</p></div></div>
      <div className="quest-create-row"><input value={questId} onChange={(event) => setQuestId(event.currentTarget.value)} placeholder="new-quest-id" aria-label="New quest ID"/><button className="primary-button" onClick={addQuest}><Plus size={15}/> Add quest</button></div>
      {quests.length === 0 && <p className="quest-empty">No quest definitions configured yet.</p>}
      {quests.map(([id, raw]) => {
        const fields = object(raw);
        return <article className="quest-card" key={id}>
          <div className="quest-card-title"><strong>{id}</strong><button className="quest-remove" onClick={() => remove(["quests", "definitions", id])}><Trash2 size={14}/> Remove quest</button></div>
          <div className="quest-field-grid">
            <TextField label="Display title" value={String(fields.title ?? id)} onCommit={(value) => update(["quests", "definitions", id, "title"], value)}/>
            <Field label="Category"><select value={String(fields.category ?? "SIDE")} onChange={(event) => update(["quests", "definitions", id, "category"], event.currentTarget.value)}>{questCategories.map((value) => <option key={value}>{value}</option>)}</select></Field>
            <TextField label="Description" value={String(fields.description ?? "")} onCommit={(value) => update(["quests", "definitions", id, "description"], value)} multiline/>
            <Field label="Objective"><select value={String(fields.objective ?? "KILL")} onChange={(event) => update(["quests", "definitions", id, "objective"], event.currentTarget.value)}>{objectives.map((value) => <option key={value}>{value}</option>)}</select></Field>
            <Field label="Target" hint="Entity or block material ID; * matches any target"><input defaultValue={String(fields.target ?? "*")} onBlur={(event) => update(["quests", "definitions", id, "target"], event.currentTarget.value)}/></Field>
            <Field label="Required progress" hint="1–1,000,000"><input type="number" min="1" max="1000000" step="1" value={Number(fields["required-progress"] ?? 1)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 1 && value <= 1000000) update(["quests", "definitions", id, "required-progress"], value); }}/></Field>
            <Field label="Experience reward" hint="Nonnegative integer"><input type="number" min="0" step="1" value={Number(fields["experience-reward"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(value) && value >= 0) update(["quests", "definitions", id, "experience-reward"], value); }}/></Field>
            <Field label="Currency reward" hint="Nonnegative integer"><input type="number" min="0" step="1" value={Number(fields["currency-reward"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isSafeInteger(value) && value >= 0) update(["quests", "definitions", id, "currency-reward"], value); }}/></Field>
            <Field label="Currency ID"><input defaultValue={String(fields["currency-id"] ?? "gold")} onBlur={(event) => update(["quests", "definitions", id, "currency-id"], event.currentTarget.value)}/></Field>
          </div>
          <label className="quest-toggle"><span><strong>Repeatable</strong><small>Allow the quest to be accepted again after completion.</small></span><input type="checkbox" checked={fields.repeatable === true} onChange={(event) => update(["quests", "definitions", id, "repeatable"], event.currentTarget.checked)}/></label>
          {fields.objective === "COLLECT" && <div className="quest-inline-warning">COLLECT is an available objective enum, but Aetheriam's current QuestListener does not dispatch collection progress events. It will not progress at runtime until that event path is implemented.</div>}
        </article>;
      })}
    </section>}
    {!blocked && (hasQuests || hasStory) && <section className="quest-panel">
      <div className="quest-panel-heading"><BookOpen size={18}/><div><h3>Main story chapters</h3><p>Every MAIN quest must appear exactly once. Chapters unlock in chronology order after the previous quest is completed.</p></div></div>
      <div className="quest-create-row"><input value={chapterId} onChange={(event) => setChapterId(event.currentTarget.value)} placeholder="chapter-id" aria-label="New chapter ID"/><button className="primary-button" onClick={() => addStoryEntry("chapters", chapterId)}><Plus size={15}/> Add chapter</button></div>
      {chapters.map(([id, raw]) => {
        const fields = object(raw);
        return <article className="story-entry-card" key={id}><div className="quest-card-title"><strong>{id}</strong><button className="quest-remove" onClick={() => remove(["story", "chapters", id])}><Trash2 size={14}/> Remove</button></div>
          <div className="quest-field-grid">
            <Field label="Linked MAIN quest"><select value={String(fields["quest-id"] ?? id)} onChange={(event) => update(["story", "chapters", id, "quest-id"], event.currentTarget.value)}>{quests.filter(([, quest]) => object(quest).category === "MAIN").map(([questId]) => <option key={questId}>{questId}</option>)}</select></Field>
            <Field label="Chronology order"><input type="number" min="0" max="1000000000" step="1" value={Number(fields["chronology-order"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 1000000000) update(["story", "chapters", id, "chronology-order"], value); }}/></Field>
            <TextField label="Chapter title" value={String(fields.title ?? id)} onCommit={(value) => update(["story", "chapters", id, "title"], value)} hint="Maximum 80 characters"/>
            <TextField label="Chapter summary" value={String(fields.summary ?? "")} onCommit={(value) => update(["story", "chapters", id, "summary"], value)} multiline hint="Maximum 1,000 characters"/>
          </div>
        </article>;
      })}
    </section>}
    {!blocked && (hasQuests || hasStory) && <section className="quest-panel">
      <div className="quest-panel-heading"><FileText size={18}/><div><h3>Side stories</h3><p>Side stories link to SIDE quests and can require completion of other quests. Circular prerequisites are rejected.</p></div></div>
      <div className="quest-create-row"><input value={sideStoryId} onChange={(event) => setSideStoryId(event.currentTarget.value)} placeholder="side-story-id" aria-label="New side story ID"/><button className="primary-button" onClick={() => addStoryEntry("side-stories", sideStoryId)}><Plus size={15}/> Add side story</button></div>
      {sides.map(([id, raw]) => {
        const fields = object(raw);
        return <article className="story-entry-card" key={id}><div className="quest-card-title"><strong>{id}</strong><button className="quest-remove" onClick={() => remove(["story", "side-stories", id])}><Trash2 size={14}/> Remove</button></div>
          <div className="quest-field-grid">
            <Field label="Linked SIDE quest"><select value={String(fields["quest-id"] ?? id)} onChange={(event) => update(["story", "side-stories", id, "quest-id"], event.currentTarget.value)}>{quests.filter(([, quest]) => object(quest).category === "SIDE").map(([questId]) => <option key={questId}>{questId}</option>)}</select></Field>
            <Field label="Chronology order"><input type="number" min="0" max="1000000000" step="1" value={Number(fields["chronology-order"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 1000000000) update(["story", "side-stories", id, "chronology-order"], value); }}/></Field>
            <TextField label="Side story title" value={String(fields.title ?? id)} onCommit={(value) => update(["story", "side-stories", id, "title"], value)} hint="Maximum 80 characters"/>
            <TextField label="Summary" value={String(fields.summary ?? "")} onCommit={(value) => update(["story", "side-stories", id, "summary"], value)} multiline hint="Maximum 1,000 characters"/>
            <TextField label="Required quest IDs" value={Array.isArray(fields["requires-quests"]) ? (fields["requires-quests"] as string[]).join(", ") : ""} onCommit={(value) => update(["story", "side-stories", id, "requires-quests"], value.split(",").map((entry) => entry.trim()).filter(Boolean))} hint="Comma-separated; all must be completed"/>
          </div>
        </article>;
      })}
    </section>}
    {!blocked && (hasQuests || hasStory) && <section className="quest-panel">
      <div className="quest-panel-heading"><ScrollText size={18}/><div><h3>Discoverable lore</h3><p>Each entry is discovered at one unique world block coordinate. Lore is recorded per player.</p></div></div>
      <div className="quest-create-row"><input value={loreId} onChange={(event) => setLoreId(event.currentTarget.value)} placeholder="lore-entry-id" aria-label="New lore entry ID"/><button className="primary-button" onClick={() => addStoryEntry("lore", loreId)}><Plus size={15}/> Add lore entry</button></div>
      {lore.map(([id, raw]) => {
        const fields = object(raw);
        return <article className="story-entry-card" key={id}><div className="quest-card-title"><strong>{id}</strong><button className="quest-remove" onClick={() => remove(["story", "lore", id])}><Trash2 size={14}/> Remove</button></div>
          <div className="quest-field-grid">
            <TextField label="Display title" value={String(fields.title ?? id)} onCommit={(value) => update(["story", "lore", id, "title"], value)} hint="Maximum 80 characters"/>
            <Field label="Chronology order"><input type="number" min="0" max="1000000000" step="1" value={Number(fields["chronology-order"] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 1000000000) update(["story", "lore", id, "chronology-order"], value); }}/></Field>
            <TextField label="Lore text" value={String(fields.text ?? "")} onCommit={(value) => update(["story", "lore", id, "text"], value)} multiline hint="Maximum 2,000 characters"/>
            <Field label="World name"><input defaultValue={String(fields.world ?? "world")} onBlur={(event) => update(["story", "lore", id, "world"], event.currentTarget.value)}/></Field>
            {(["x", "y", "z"] as const).map((axis) => <Field key={axis} label={axis.toUpperCase()+" coordinate"}><input type="number" step="1" value={Number(fields[axis] ?? 0)} onChange={(event) => { const value = event.currentTarget.valueAsNumber; if (Number.isInteger(value)) update(["story", "lore", id, axis], value); }}/></Field>)}
          </div>
        </article>;
      })}
    </section>}
    <div className="quest-editor-footer"><Check size={15}/> Changes update the imported YAML draft. Unrecognized settings are retained. Use Export Center to generate your configuration files.</div>
  </div>;
}
