import { Swords } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";
import CombatEditor from "./CombatEditor";
import SkillTreeStatusEditor from "./SkillTreeStatusEditor";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
const COMBAT_SECTIONS = new Set(["combat", "abilities", "skill-trees", "status-effects"]);

export default function CombatAbilitiesStudio({ file, onContentChange }: Props) {
  const sections = new Set(file.sections.map((section) => section.key));
  if (![...COMBAT_SECTIONS].some((key) => sections.has(key))) return null;

  const shared = { file, onContentChange };
  const hasCombatOrAbilities = sections.has("combat") || sections.has("abilities");

  return (
    <section className="combat-abilities-studio" aria-label="Combat & Abilities Studio">
      <div className="combat-abilities-studio-heading">
        <div className="combat-abilities-studio-icon"><Swords size={20} /></div>
        <div>
          <div className="eyebrow">COMBAT & ABILITIES STUDIO</div>
          <h2>Combat & Abilities</h2>
          <p>Configure damage rules, resources, attribute scaling, ability targeting and cooldowns, skill progression, and status effects.</p>
        </div>
      </div>
      {hasCombatOrAbilities && <CombatEditor {...shared} />}
      <SkillTreeStatusEditor {...shared} />
    </section>
  );
}
