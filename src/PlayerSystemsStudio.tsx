import { UsersRound } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";
import DeathRecoveryEditor from "./DeathRecoveryEditor";
import CompanionEditor from "./CompanionEditor";
import IdentityEditor from "./IdentityEditor";
import SocialCommunityEditor from "./SocialCommunityEditor";
import ProfessionsCraftingEditor from "./ProfessionsCraftingEditor";
import MountEditor from "./MountEditor";
import PlayerExperienceEditor from "./PlayerExperienceEditor";
import CharacterDevelopmentEditor from "./CharacterDevelopmentEditor";
import EngineAdministrationEditor from "./EngineAdministrationEditor";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };

const PLAYER_SYSTEM_SECTIONS = new Set([
  "accessibility",
  "hud",
  "notifications",
  "specializations",
  "character-progression",
  "death-recovery",
  "engine",
  "party",
  "guilds",
  "social",
  "professions",
  "identity",
  "companions",
  "mounts",
]);

export default function PlayerSystemsStudio({ file, onContentChange }: Props) {
  const hasPlayerSystems = file.sections.some((section) => PLAYER_SYSTEM_SECTIONS.has(section.key));
  if (!hasPlayerSystems) return null;

  return (
    <section className="player-systems-studio" aria-label="Player Systems Studio">
      <div className="player-systems-studio-heading">
        <div className="player-systems-studio-icon"><UsersRound size={20} /></div>
        <div>
          <div className="eyebrow">PLAYER SYSTEMS STUDIO</div>
          <h2>Player Systems</h2>
          <p>Manage character progression, identity, social systems, companions, mounts, and player-facing defaults.</p>
        </div>
      </div>
      <CharacterDevelopmentEditor file={file} onContentChange={onContentChange} />
      <PlayerExperienceEditor file={file} onContentChange={onContentChange} />
      <DeathRecoveryEditor file={file} onContentChange={onContentChange} />
      <IdentityEditor file={file} onContentChange={onContentChange} />
      <CompanionEditor file={file} onContentChange={onContentChange} />
      <MountEditor file={file} onContentChange={onContentChange} />
      <SocialCommunityEditor file={file} onContentChange={onContentChange} />
      <ProfessionsCraftingEditor file={file} onContentChange={onContentChange} mode="professions" />
      <EngineAdministrationEditor file={file} onContentChange={onContentChange} />
    </section>
  );
}
