import { Compass } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";
import WorldExplorationEditor from "./WorldExplorationEditor";
import WorldEventsEditor from "./WorldEventsEditor";
import EnvironmentalEcologyEditor from "./EnvironmentalEcologyEditor";
import WorldEnvironmentEditor from "./WorldEnvironmentEditor";
import DungeonsEditor from "./DungeonsEditor";
import MobNameplateRuntimeStudio from "./MobNameplateRuntimeStudio";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };

export default function WorldSystemsStudio({ file, onContentChange }: Props) {
  const shared = { file, onContentChange };
  return (
    <section className="world-systems-studio">
      <div className="page-heading">
        <div className="eyebrow"><Compass size={13} /> WORLD SYSTEMS STUDIO</div>
        <h2>World Systems</h2>
        <p className="page-subtitle">Design the places, encounters, environmental behavior, dungeons, and bosses that bring Aetheriam’s world together.</p>
      </div>
      <WorldExplorationEditor {...shared} />
      <WorldEventsEditor {...shared} />
      <EnvironmentalEcologyEditor {...shared} />
      <WorldEnvironmentEditor {...shared} />
      <DungeonsEditor {...shared} />
      <MobNameplateRuntimeStudio file={file} />
    </section>
  );
}
