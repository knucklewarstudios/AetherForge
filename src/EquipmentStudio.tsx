import { Gem } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";
import EquipmentEditor from "./EquipmentEditor";
import ProfessionsCraftingEditor from "./ProfessionsCraftingEditor";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };
const EQUIPMENT_SECTIONS = new Set(["equipment", "crafting"]);

export default function EquipmentStudio({ file, onContentChange }: Props) {
  const sections = new Set(file.sections.map((section) => section.key));
  if (![...EQUIPMENT_SECTIONS].some((key) => sections.has(key))) return null;

  return (
    <section className="equipment-studio" aria-label="Equipment Studio">
      <div className="equipment-studio-heading">
        <div className="equipment-studio-icon"><Gem size={20} /></div>
        <div>
          <div className="eyebrow">EQUIPMENT STUDIO</div>
          <h2>Equipment</h2>
          <p>Configure item requirements, rarity, upgrades, affixes, socket gems, enchantments, upgrade costs, and custom crafting recipes.</p>
        </div>
      </div>
      <EquipmentEditor file={file} onContentChange={onContentChange} />
      <ProfessionsCraftingEditor file={file} onContentChange={onContentChange} mode="crafting" />
    </section>
  );
}
