import { describe, expect, it } from "vitest";
import { validateQuestStoryConfiguration } from "./quest-story-validation";

const valid = `quests:
  definitions:
    first-hunt:
      title: First Hunt
      description: Defeat three zombies.
      category: MAIN
      objective: KILL
      target: ZOMBIE
      required-progress: 3
      experience-reward: 75
      currency-reward: 20
      currency-id: gold
      repeatable: false
    gather-wood:
      title: Gatherer
      description: Break five logs.
      category: SIDE
      objective: BREAK
      target: OAK_LOG
      required-progress: 5
      experience-reward: 30
      currency-reward: 10
      currency-id: gold
      repeatable: true
story:
  chapters:
    prologue:
      quest-id: first-hunt
      chronology-order: 100
      title: The First Hunt
      summary: The opening chapter.
  side-stories:
    watchtower:
      quest-id: gather-wood
      chronology-order: 120
      title: Watchtower Keeper
      summary: A local errand.
      requires-quests: [first-hunt]
  lore:
    inscription:
      chronology-order: 20
      title: Old Inscription
      text: A weathered inscription.
      world: world
      x: 120
      y: 72
      z: -45
`;

describe("quest and story configuration validation", () => {
  it("accepts a source-shaped quest, chapter, side story, and lore package", () => {
    expect(validateQuestStoryConfiguration(valid)).toEqual([]);
  });

  it("rejects invalid quest IDs, categories, objectives, progress and rewards", () => {
    const source = `quests:
  definitions:
    X: {}
    bad-quest:
      title: Bad
      description: Bad
      category: CLASS
      objective: CRAFT
      target: ZOMBIE
      required-progress: 0
      experience-reward: -1
      currency-reward: 0
      currency-id: gold
`;
    const issues = validateQuestStoryConfiguration(source);
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["quest-id", "quest-category", "quest-objective", "quest-progress", "quest-reward"]));
  });

  it("requires each main quest to have exactly one chapter when story is configured", () => {
    const source = `quests:
  definitions:
    chapter-one:
      title: One
      description: One
      category: MAIN
      objective: KILL
      target: ZOMBIE
      required-progress: 1
story:
  chapters: {}
`;
    expect(validateQuestStoryConfiguration(source).some((issue) => issue.code === "story-missing-chapter")).toBe(true);
  });

  it("rejects side-story references to non-side quests and circular prerequisites", () => {
    const source = `quests:
  definitions:
    side-one: { title: One, description: One, category: SIDE, objective: KILL, target: ZOMBIE, required-progress: 1 }
    side-two: { title: Two, description: Two, category: SIDE, objective: KILL, target: ZOMBIE, required-progress: 1 }
story:
  side-stories:
    side-one: { quest-id: side-one, chronology-order: 1, requires-quests: [side-two] }
    side-two: { quest-id: side-two, chronology-order: 2, requires-quests: [side-one] }
`;
    const issues = validateQuestStoryConfiguration(source);
    expect(issues.some((issue) => issue.code === "story-cycle")).toBe(true);
  });

  it("rejects duplicate chronology positions and duplicate lore locations", () => {
    const source = `quests:
  definitions:
    main-one: { title: Main, description: Main, category: MAIN, objective: KILL, target: ZOMBIE, required-progress: 1 }
story:
  chapters:
    main-one: { quest-id: main-one, chronology-order: 1 }
  lore:
    first: { chronology-order: 1, world: world, x: 1, y: 64, z: 1 }
    second: { chronology-order: 2, world: world, x: 1, y: 64, z: 1 }
`;
    const issues = validateQuestStoryConfiguration(source);
    expect(issues.some((issue) => issue.code === "story-order")).toBe(true);
    expect(issues.some((issue) => issue.code === "story-lore-duplicate-location")).toBe(true);
  });

  it("warns that COLLECT has no current quest progress event path", () => {
    const source = `quests:
  definitions:
    gather: { title: Gather, description: Gather items, category: SIDE, objective: COLLECT, target: OAK_LOG, required-progress: 1 }
`;
    expect(validateQuestStoryConfiguration(source).some((issue) => issue.code === "quest-collect-runtime" && issue.severity === "warning")).toBe(true);
  });

  it("locks validation on duplicate quest or story roots without collapsing either", () => {
    const source = `quests:
  definitions: {}
quests:
  definitions: {}
`;
    const issues = validateQuestStoryConfiguration(source);
    expect(issues.some((issue) => issue.code === "quest-story-duplicate-root")).toBe(true);
  });

  it("locks nested duplicate mappings rather than silently selecting a value", () => {
    const source = `quests:
  definitions:
    sample:
      title: One
      title: Two
      description: Test
      category: SIDE
      objective: KILL
      target: ZOMBIE
      required-progress: 1
`;
    expect(validateQuestStoryConfiguration(source).some((issue) => issue.code === "quest-story-duplicate-nested")).toBe(true);
  });
});
