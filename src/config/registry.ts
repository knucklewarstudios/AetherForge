/**
 * Top-level configuration sections verified against:
 * KnuckleWarStudios/Aetheriam
 * overlay/src/main/resources/config.yml
 * Source revision: 9d2a410f0a20d3fab5d9c94197df4602b9d59537
 *
 * This is intentionally a section registry, not a claim that every nested
 * setting has been modeled. Nested controls will be added only from verified
 * implementation and configuration schemas.
 */
export const AETHERIAM_CONFIG_SOURCE = {
  repository: "KnuckleWarStudios/Aetheriam",
  path: "overlay/src/main/resources/config.yml",
  revision: "a705679a7252764d576f08a5644942fa8d9c831f",
  target: "Paper 1.21.11",
} as const;

export type ConfigSection = {
  key: string;
  label: string;
  description: string;
  category: string;
};

export const CONFIG_SECTIONS: ConfigSection[] = [
  { key: "world-environment", label: "World Environment", description: "Environment and world behavior", category: "World Systems" },
  { key: "accessibility", label: "Accessibility", description: "Player accessibility preferences", category: "Player Systems" },
  { key: "hud", label: "HUD", description: "Heads-up display configuration", category: "Player Systems" },
  { key: "notifications", label: "Notifications", description: "Player notification behavior", category: "Player Systems" },
  { key: "specializations", label: "Specializations", description: "Additive character specialization definitions", category: "Character Development" },
  { key: "character-progression", label: "Character Progression", description: "Character levels, XP, and skill redistribution", category: "Character Development" },
  { key: "death-recovery", label: "Death & Recovery", description: "Death and recovery behavior", category: "Player Systems" },
  { key: "engine", label: "Engine & Administration", description: "Operational diagnostics and administration safeguards", category: "Engine & Administration" },
  { key: "database", label: "Database", description: "Persistence configuration", category: "Engine Settings" },
  { key: "combat", label: "Combat", description: "Combat rules and behavior", category: "Combat & Abilities" },
  { key: "equipment", label: "Equipment", description: "Equipment and item systems", category: "Equipment" },
  { key: "abilities", label: "Abilities", description: "Opt-in ability definitions and targeting policies", category: "Combat & Abilities" },
  { key: "skill-trees", label: "Skill Trees", description: "Level-gated ability unlock trees and prerequisites", category: "Character Development" },
  { key: "status-effects", label: "Status Effects", description: "Status effect definitions and periodic actions", category: "Character Development" },
  { key: "quests", label: "Quests", description: "Quest definitions and objectives", category: "Quests & Story" },
  { key: "achievements", label: "Achievements", description: "Achievement definitions and rewards", category: "Quests & Story" },
  { key: "party", label: "Party", description: "Party membership and rewards", category: "Player Systems" },
  { key: "guilds", label: "Guilds", description: "Persistent player guilds", category: "Player Systems" },
  { key: "social", label: "Social", description: "Friend and direct-message settings", category: "Player Systems" },
  { key: "dungeons", label: "Dungeons", description: "Dungeon definitions and instances", category: "World Systems" },
  { key: "environmental-ecology", label: "Environmental Ecology", description: "Resource nodes, puzzles, wildlife reactions, and regional creature populations", category: "World Systems" },
  { key: "exploration", label: "Exploration", description: "Regions and discovery rewards", category: "World Systems" },
  { key: "professions", label: "Professions", description: "Gathering and crafting professions", category: "Player Systems" },
  { key: "crafting", label: "Crafting", description: "Custom recipe definitions", category: "Equipment" },
  { key: "npcs", label: "NPCs", description: "NPC identities, dialogue and services", category: "Quests & Story" },
  { key: "identity", label: "Identity", description: "Titles and cosmetic presentation", category: "Player Systems" },
  { key: "economy", label: "Economy", description: "Currencies, rewards and vendors", category: "Economy" },
  { key: "presentation", label: "Presentation", description: "Music and visual effects", category: "Engine Settings" },
  { key: "companions", label: "Companions", description: "Companion definitions and acquisition", category: "Player Systems" },
  { key: "mounts", label: "Mounts", description: "Mount definitions and restrictions", category: "Player Systems" },
  { key: "world-events", label: "World Events", description: "Regional event definitions", category: "World Systems" },
  { key: "story", label: "Story", description: "Main chapters, side stories and lore", category: "Quests & Story" },
];

const SECTION_BY_KEY = new Map(CONFIG_SECTIONS.map((section) => [section.key, section]));

export function getConfigSection(key: string): ConfigSection | undefined {
  return SECTION_BY_KEY.get(key);
}
