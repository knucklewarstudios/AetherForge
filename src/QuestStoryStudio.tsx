import { BookOpen } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";
import AchievementEditor from "./AchievementEditor";
import NpcEditor from "./NpcEditor";
import QuestStoryEditor from "./QuestStoryEditor";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };

const QUEST_STORY_SECTIONS = new Set(["quests", "achievements", "npcs", "story"]);

export default function QuestStoryStudio({ file, onContentChange }: Props) {
  const hasQuestStory = file.sections.some((section) => QUEST_STORY_SECTIONS.has(section.key));
  if (!hasQuestStory) return null;

  const shared = { file, onContentChange };

  return (
    <section className="quest-story-studio" aria-label="Quests & Story Studio">
      <div className="quest-story-studio-heading">
        <div className="quest-story-studio-icon"><BookOpen size={20} /></div>
        <div>
          <div className="eyebrow">QUESTS & STORY STUDIO</div>
          <h2>Quests & Story</h2>
          <p>Build objectives, achievements, narrative chapters, discoverable lore, and the NPCs and dialogue that connect them.</p>
        </div>
      </div>
      <QuestStoryEditor {...shared} />
      <AchievementEditor {...shared} />
      <NpcEditor {...shared} />
    </section>
  );
}
