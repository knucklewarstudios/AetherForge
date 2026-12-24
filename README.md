# AetherForge

A visual configuration design hub for Aetheriam.

AetherForge helps server administrators import existing configuration packages, edit supported settings through intuitive panels, validate changes, and export configuration files. It generates files only; it does not connect to or modify a running Minecraft server.

## Product principles

- Visual-first configuration, with no YAML knowledge required for normal use.
- Aetheriam remains the source of truth for supported settings.
- Import and export preserve unknown settings wherever possible.
- Validation explains problems before files are generated.
- Version-aware schemas prevent unsupported settings from being emitted.
- Workspace drafts are separate from downloaded configuration files.

## Initial development

The first milestone establishes the application shell, design system, dashboard, navigation, and a configuration workspace. Configuration editing and file import/export will be added on top of this foundation.

## Status

Actively developed configuration workbench with source-backed Studios, YAML preservation, validation, and ZIP export. Supported nested schemas are added incrementally and remain tied to verified Aetheriam runtime behavior.

## Configuration engine foundation

The Import Center currently accepts individual `.yml` / `.yaml` files and ZIP archives containing YAML files. It inventories top-level configuration sections against the maintained Aetheriam configuration source, reports YAML syntax errors, flags repeated top-level keys, and identifies unrecognized sections without deleting them.

The Export Center can download individual imported files or rebuild a ZIP package. This initial engine deliberately exports the original YAML text unchanged: it does not yet provide nested setting editors or rewrite values. That preserves comments, formatting, duplicate keys and unknown content while the version-aware nested schema is developed.

The initial registry is sourced from `KnuckleWarStudios/Aetheriam/overlay/src/main/resources/config.yml` at revision `9d2a410f0a20d3fab5d9c94197df4602b9d59537`. It covers verified top-level section names only; it is not a complete nested schema. AetherForge remains a file-generation tool and does not connect to or apply changes to a running server.


## Combat & Abilities visual editor

The first source-backed visual editor is available from the Design Hub's Combat & Abilities category after a YAML file has been imported. It edits the combat rules, critical-strike settings, global cooldown, cast interruption, mana/stamina policy, core attribute scaling, and opt-in ability definitions.

The editor and its validation rules are based on the maintained Aetheriam implementation at `KnuckleWarStudios/Aetheriam` revision `9d2a410f0a20d3fab5d9c94197df4602b9d59537`, including `CombatConfigurationValidator`, `CombatResourcePolicy`, `CoreAttributeScaling`, `AbilityConfiguration`, and `AbilityDefinition`.

Changes are applied to the YAML document model, not to a running server. Existing comments and unrelated YAML mappings are retained. A duplicated mapping on the edited path blocks that edit instead of silently selecting one copy. The validation report checks the currently modeled combat and ability rules; complex profiles and other unmodeled sections are preserved and remain subject to Aetheriam's own startup validation.

New ability entries begin with clearly identified starter values that can be adjusted in the editor. They are not server defaults. Ability IDs, required fields, resource types, targeting modes, and AREA radius requirements are checked before export.


## Equipment Studio

The Equipment Studio edits source-backed `equipment.items` requirements and `equipment.progression` settings: supported slots and rarity metadata, character level and attribute requirements, minimum remaining durability, upgrade and socket limits, per-level modifiers, weighted prefixes/suffixes/gems, custom enchantments, and per-target-level currency/material costs. Validation follows the maintained Aetheriam implementation in `overlay/src/main/java/studios/knucklewar/aetheriam/equipment` (including `EquipmentRequirementRegistry` and `EquipmentProgressionRegistry`).

AetherForge deliberately locks the Equipment Studio when an imported YAML document contains duplicate top-level `equipment:` mappings. Both mappings are retained and exported; the editor will not guess which duplicate should receive edits. Unknown fields remain in the YAML document. This editor generates configuration files only and does not modify live server state.


## Quests & Story Studio

The Quests & Story Studio edits Aetheriam's `quests.definitions` and `story` configuration. Quest definitions include title, description, category (MAIN, SIDE, DAILY, WORLD), objective (KILL, BREAK, COLLECT), target, required progress, experience and currency rewards, currency ID, and repeatability. Story tools organize MAIN quests into ordered chapters, SIDE quests into prerequisite-gated side stories, and discoverable lore entries at world block coordinates.

Validation follows the maintained Aetheriam source at revision `9d2a410f0a20d3fab5d9c94197df4602b9d59537`, including `QuestDefinition`, `QuestService`, `QuestListener`, `StoryConfiguration`, `StoryRules`, and `StoryService`. It checks quest enums and bounds, required chapter coverage, quest category references, unique chronology order, side-story prerequisite references and cycles, and unique lore coordinates.

**Runtime limitation:** `COLLECT` exists in Aetheriam's quest objective enum, but the current `QuestListener` dispatches kill and block-break progress only. AetherForge reports COLLECT as a warning rather than implying that it will progress. Quest/story settings are configuration-only; player quest and lore progress remains stored by Aetheriam and is not changed by AetherForge.

Duplicate `quests:` / `story:` roots or duplicate nested mappings lock the relevant editor/validator rather than silently selecting one value. Unknown and unmodeled YAML settings remain in the document. AetherForge generates files only and does not apply them to a live server.

## World Systems Studio — Exploration

The World Systems Studio currently edits Aetheriam's exploration.regions definitions. It supports region identity and description, exact world name, inclusive block-coordinate bounds, recommended character level, one-time discovery XP/currency rewards, optional informational event-schedule text, and optional local enemy-damage scaling.

The editor and validator are based on the maintained Aetheriam configuration and runtime implementation:
- overlay/src/main/resources/config.yml
- exploration.ExplorationRegion, ExplorationRules, ExplorationService, and ExplorationListener
- exploration.EnemyScalingProfile and EnemyScalingRules
- Aetheriam.java region configuration loading and service registration

Recommended level is guidance only and does not restrict region entry. Discovery rewards are persisted once per player and region. event-schedule is displayed as informational text; it does not schedule world events. World events are a separate configuration/runtime system and are not edited by this initial World Systems milestone. Local scaling is opt-in and uses the configured damage-per-level difference and multiplier bounds.

Duplicate exploration roots or duplicate mappings inside the section are reported and block editing rather than being silently collapsed. Unknown fields remain preserved. AetherForge generates configuration files only; it does not modify player discovery records or apply changes to a live server.

## World Systems Studio — Regional World Events

The World Systems Studio edits `world-events.definitions` using the maintained Aetheriam event configuration and runtime classes. Each definition links to an existing `exploration.regions` entry and supports a title/description, `SCHEDULED`, `DYNAMIC`, or `BOTH` trigger, living non-player target entity, dynamic kill threshold, schedule interval, active duration, shared objective count, XP/currency reward pools, and regional aftermath duration/message.

Source references in Aetheriam:
- `overlay/src/main/resources/config.yml` (`world-events` example definition)
- `worldevent.WorldEventConfiguration` and `WorldEventDefinition` (accepted fields and startup constraints)
- `worldevent.WorldEventRules` (trigger, schedule, lifecycle, and contribution-weighted reward rules)
- `worldevent.WorldEventService`, `WorldEventRepository`, and `WorldEventListener` (regional kill tracking, durable participant contributions, lifecycle, and reward delivery)
- `Aetheriam.java` (configured-region and currency resolution, service initialization, and listener registration)

Scheduled and BOTH triggers require an interval of at least 60 seconds. Event duration is 1–604,800 seconds; aftermath and schedule intervals are bounded to 0–604,800 seconds (the scheduled minimum still applies). Trigger and objective counts are 1–10,000. Reward pools are 0–1,000,000,000. Currency IDs must exist in the imported economy configuration. Target entity strings are passed to Bukkit's `EntityType` parser by Aetheriam; player and unknown entity types are rejected by the engine.

The editor detects duplicate YAML mappings and blocks editing rather than choosing a value. Unknown settings are preserved by AetherForge, while unsupported keys inside an event definition are flagged because the current Aetheriam loader rejects them. AetherForge generates configuration files only; it does not start events, modify participant records, or apply settings to a running server.


## Economy Studio

The Economy Studio edits Aetheriam's `economy.currencies`, `economy.combat-kill-rewards`, and `economy.vendors` configuration. Currency entries expose their display name, symbol, and purpose. Combat kill rewards map non-player entity identifiers to a configured currency and positive reward amount. Vendor definitions expose their NPC identity, exploration region, currency, restock interval, and stock-item price/quantity settings.

The editor follows the maintained Aetheriam implementation in `overlay/src/main/java/studios/knucklewar/aetheriam/economy`, including `EconomyConfiguration`, `CurrencyDefinition`, `VendorConfiguration`, `VendorDefinition`, and `VendorRules`. It preserves the built-in gold currency option. Bukkit entity and material identifiers are retained as text and validated by Aetheriam's runtime rather than by an invented browser-side enum list.

Vendor IDs, NPC IDs, and region IDs must use the runtime's lowercase identifier format. Vendor stock must be non-empty, contain no more than 54 entries, use non-air item materials, and satisfy the runtime's price and stock constraints. Restock intervals are 60–604800 seconds. Duplicate economy roots lock the editor rather than selecting a mapping silently. AetherForge generates configuration files only and does not change balances, vendor stock, auction listings, or a running server.


## Achievement Studio

The Achievement Studio edits `achievements.definitions`, `achievements.repeatable`, `achievements.daily`, and `achievements.weekly`. It supports permanent milestones, repeatable achievements, and UTC calendar-based daily and weekly challenges. Definitions include display text, category, category-compatible objective, target, required progress, currency reward, currency ID, and optional title/cosmetic reward IDs.

The editor follows Aetheriam's `achievement.AchievementModule` implementation. Supported categories are COMBAT, EXPLORATION, CRAFTING, QUESTS, SOCIAL, and PROGRESSION. Objectives are KILL, DISCOVER_REGION, CRAFT, COMPLETE_QUEST, COMPLETE_TRADE, JOIN_PARTY, LEVEL_UP, and ABILITY_UNLOCK; each objective belongs to a specific category. IDs are unique across all four periods. Required progress is 1–1,000,000,000, and reward amounts are non-negative whole numbers. Every definition must provide at least one reward. Currency IDs must exist in the Economy configuration when a positive currency reward is configured; title and cosmetic reward IDs must exist in the Identity catalog.

Daily and weekly reset boundaries use UTC, not the server's local timezone. AetherForge edits definitions only; player progress, completion history, reward delivery, and persisted challenge periods remain managed by Aetheriam. Duplicate achievement roots lock the editor rather than selecting one mapping silently. Unknown YAML fields remain preserved.


## Death & Recovery Studio

The Death & Recovery Studio edits Aetheriam's `death-recovery` settings: equipment durability loss fraction, revive range, revived-health fraction, maximum revives per encounter, boss-encounter resurrection policy, and resurrection ability ID. It also edits the optional default respawn point (world, coordinates, yaw, pitch) and named persistent checkpoints (world, coordinates, spherical activation radius).

Validation follows `DeathRecoveryConfiguration` and `DeathCheckpoint`: durability loss is 0–1; revive range is greater than 0 and at most 16; revived-health fraction is greater than 0 and at most 1; revives per encounter is an integer from 1–100; ability IDs use the runtime's lowercase ID format; checkpoint IDs use 2–64 lowercase letters, numbers, underscores, or hyphens; checkpoint radius is greater than 0 and at most 128. Respawn coordinates and orientation must be finite numeric values. Unknown settings are flagged because Aetheriam's strict loader rejects them.

Aetheriam preserves inventory, vanilla levels, and character progression on death. Checkpoint IDs are saved in player data and checkpoints activate when a player enters their configured spherical radius. The optional default respawn is used only when no valid saved checkpoint is available. AetherForge edits configuration files only; it does not move players, create worlds, or apply settings to a live server.

## Companion Studio

The Companion Studio edits `companions.definitions`, `companions.cosmetics`, `companions.acquisition`, and `companions.restrictions`. Species definitions include display name, cosmetic/functional type, supported Bukkit entity type, health, storage slots, gathering radius/materials, and per-species combat abilities. Cosmetics include a non-data particle, active-tick unlock requirement, and optional compatible species list. Acquisition maps quest, region, recipe, vendor, and entity-drop sources to existing species; combat lockout is configurable.

Validation follows Aetheriam's `CompanionConfiguration`, `CompanionDefinition`, `CompanionAbility`, `CompanionCosmeticDefinition`, and `CompanionType` implementations. It enforces strict accepted-key sets, the eight supported entity types, cosmetic/functional ability rules, numeric bounds, reserved standard cosmetic ID, and species references. Bukkit material, particle, and entity enum values are not guessed in the browser; Aetheriam validates those names at startup.

Duplicate YAML mappings lock the editor rather than selecting an entry. Unknown fields remain preserved, but unsupported keys inside the modeled companion schema are reported because Aetheriam rejects them. AetherForge generates configuration files only and does not modify active companions or a running server.

## Identity Studio

The Identity Studio edits Aetheriam's `identity.titles` and `identity.cosmetics` configuration. Titles define a display name and minimum character level (1–100); the runtime automatically unlocks titles when a character reaches that level. Cosmetics define a display name, equipment slot, and Bukkit item material. Supported slots are HEAD, CHEST, LEGS, FEET, HAND, and OFF_HAND. Cosmetic appearances are visual-only and do not grant gameplay statistics.

Validation follows `CharacterIdentityCatalog`, `CharacterIdentityService`, and `CharacterIdentityCommand`. It checks the exact supported mapping keys, ID format, display-name lengths, level range, equipment-slot allowlist, and material enum-name formatting. AetherForge does not guess Bukkit material availability: Aetheriam verifies that each material exists, is non-air, and is an item when it loads the catalog.

Duplicate YAML mappings lock the editor rather than selecting an entry. The editor preserves unrelated sections and does not mutate player unlocks, selected titles, or equipped cosmetics; it generates configuration files only.


## Social & Community Studio

The Social & Community Studio edits Aetheriam's `party`, `guilds`, and `social` settings. It exposes party and guild member limits plus invitation lifetimes for parties, guilds, and friend requests. Party limits follow `PartyService` (2–16 members); guild limits follow `GuildService` (2–500 members); invitation lifetimes follow the party, guild, and social service constructors (10–86,400 seconds).

The editor validates these runtime bounds, detects duplicate roots and nested mappings, and preserves unmodeled party settings such as reward radius and additional-member enemy damage. It does not modify existing parties, guild memberships, friend relationships, messages, or persisted player records. AetherForge generates configuration files only and does not apply settings to a running server.


## Database & Persistence Studio

The Database & Persistence Studio edits Aetheriam's SQLite `database` settings: database filename, busy timeout in milliseconds, and SQLite synchronous mode. It follows the maintained `DatabaseConfigurationValidator` and `ConfigurationManager` implementation in Aetheriam.

The filename must contain 1–120 letters, digits, dots, underscores, or hyphens, begin with a letter or digit, and must not contain consecutive dots or directory separators. Busy timeout is an exact whole number from 100 to 60,000 milliseconds (default 5,000). Synchronous mode accepts FULL, NORMAL, OFF, or EXTRA (default NORMAL). Unknown database keys are reported because Aetheriam's strict database schema does not accept them.

Duplicate database roots or nested mappings lock the editor rather than selecting a value silently. The editor changes imported YAML only; it does not connect to SQLite, migrate data, alter database files, or apply changes to a running server.


## Professions & Crafting Studio

The Professions & Crafting Studio edits Aetheriam's `professions.definitions` and `crafting.recipes` mappings. It supports gathering and crafting profession types, action XP, mastery XP bonuses, currency rewards, material lists, shaped and shapeless recipes, discovery materials, optional profession links, and recipe XP rewards.

Validation follows the runtime `ProfessionConfiguration`, `ProfessionDefinition`, `CraftingRecipeDefinition`, and `ProfessionRules` contracts. It checks supported keys, ID formats, ranges, recipe shape/symbol mapping, discovery requirements, and profession references. Actual Bukkit material existence, output stack limits, and configured currency availability remain server-startup checks. Vanilla recipes are not gated. Duplicate or malformed mappings lock the Studio rather than selecting a value, and unrelated YAML remains preserved.


## Mounts Studio

The Mounts Studio edits Aetheriam's `mounts.definitions`, `mounts.cosmetics`, `mounts.acquisition`, and `mounts.restrictions` configuration. Mount definitions expose display name, ground/flying type, supported Bukkit entity type, movement speed, and storage slots. Cosmetics expose a display name, optional particle, ride-time unlock threshold, and compatible mount IDs. Acquisition supports quest, region, and recipe rewards plus vendor mount offers. Restrictions cover combat lockout, dungeon use, blocked worlds, and blocked regions.

Validation follows Aetheriam's `MountConfiguration`, `MountDefinition`, `MountCosmeticDefinition`, and `MountType` implementations. Ground mounts currently require `HORSE`; flying mounts require `PHANTOM`. Speed must be greater than 0 and at most 1.25; storage must be 9–54 slots in multiples of 9; cosmetic ride thresholds are 0–100,000,000 ticks; vendor prices are 1–1,000,000,000; and combat lockout is 0–3,600 seconds. Cosmetic, quest, region, recipe, and vendor references must resolve to configured mount IDs. Bukkit validates particle enum values and whether a selected particle requires data at startup.

Aetheriam automatically supplies a reserved `standard` cosmetic when at least one mount is configured. Duplicate YAML mappings lock the Studio rather than selecting an entry. Unknown fields remain preserved, while unsupported keys inside the modeled mount schema are reported because the runtime loader rejects them. AetherForge generates configuration files only; it does not spawn mounts, award unlocks, or apply restrictions to a running server.


## NPCs & Dialogue Studio

The NPCs & Dialogue Studio edits `npcs.reputation-tracks` and `npcs.definitions`. NPC definitions include display name, Bukkit entity type, spawn location, optional world-time movement schedule, and a dialogue graph with a required starting node. Dialogue choices can route to another node, require reputation or remembered facts, modify reputation, remember a fact, and launch SHOP, CRAFTING, TRAINING, QUEST, or CUSTOM services.

Validation follows Aetheriam's `NpcConfiguration`, `NpcDefinition`, `NpcRules`, and `NpcService` contracts. Reputation bounds must be ordered whole numbers within -10,000 to 10,000. Schedule start ticks are 0–23,999; locations require a world and finite coordinates. Dialogue node and choice IDs use the runtime's lowercase identifier format, next-node references must resolve, and reputation references must point to configured tracks. Remembered keys and values follow the runtime's 64- and 256-character limits. Bukkit remains authoritative for entity-type availability on the target server version.

Duplicate NPC mappings lock the Studio rather than selecting an entry. Unmodeled settings are preserved; the runtime reads its known fields and does not reject additional NPC mapping keys. The editor does not spawn NPCs, run schedules, mutate player reputation or memory, or apply configuration to a running server.


## Dungeons & Instances Studio

The Dungeons & Instances Studio edits `dungeons.definitions`. It supports OPEN dungeons that use an existing world and INSTANCE dungeons that copy a prebuilt template, plus entry spawn and exit locations, player-count bounds, base level, group-level health scaling, checkpoints, and an optional boss encounter.

Validation follows Aetheriam's `DungeonDefinition`, `DungeonCheckpoint`, and `DungeonLevelScaling` contracts. Dungeon IDs and checkpoint IDs use lowercase identifiers; player counts are 1–16; character and base levels are 1–100; health-per-level is 0–1; scaling multipliers must be positive and ordered; checkpoint radii are greater than 0 and at most 32. Instance template folder names are restricted to safe folder names. Boss entity names must use Bukkit enum-name formatting, while Bukkit remains authoritative for actual living/spawnable entity availability. Boss base health multiplied by maximum scale cannot exceed 1,024.

Instance templates must be prebuilt under `plugins/Aetheriam/dungeons/templates/<template-folder>` and contain `level.dat`; AetherForge does not create or package world folders. Duplicate dungeon mappings lock the editor rather than selecting an entry. The editor changes YAML drafts only; it does not create runs, copy worlds, teleport players, or spawn bosses.

## World Environment Studio

The World Environment Studio edits Aetheriam's `world-environment` configuration: shared defaults for persistent building/autosave, day-night cycle and weather cycle; per-world overrides; season length; and opt-in cuboid environmental hazards. World overrides may omit individual values to inherit the configured defaults. The seasonal calendar follows each world's saved in-game time and rotates through Spring, Summer, Autumn and Winter.

Validation follows `WorldEnvironmentConfiguration`, `WorldEnvironmentService`, `WorldEnvironmentRules`, and `WorldHazard`. Season length is 1–365 in-game days. World names are 1–64 characters. Hazard IDs use 2–64 lowercase letters, numbers, underscores, or hyphens. Hazard bounds are inclusive 32-bit block coordinates and must be ordered on each axis. Damage must be finite and greater than 0 through 1,000; intervals are 20–1,000,000 ticks.

Persistent building enables world autosave and the engine's shutdown save; disabling it opts that world out of the explicit save guarantee but does not delete or roll back blocks. Day/night and weather settings are shared world gamerules, not per-player overrides. Hazards are opt-in and empty by default; configured damage is applied through Bukkit's normal damage event. AetherForge does not generate worlds or apply changes to a running server.

Duplicate YAML mappings lock the editor rather than selecting an entry. Unknown and unrelated YAML content remains preserved. The editor generates configuration files only.


## Player Experience Studio, and Character Development Studio

The Player Experience Studio edits Aetheriam's `accessibility` and `hud` defaults. Accessibility supports the bundled `en-US`, `es-ES`, `fr-FR`, and `de-DE` locales plus the first-join tutorial toggle. HUD settings control the default sidebar state and refresh interval; Aetheriam enforces a minimum interval of 20 ticks.

The editor follows Aetheriam's `AccessibilitySettings`, `AccessibilityService`, `LocalizationCatalog`, and `CharacterHudService` implementations. Per-player accessibility choices and HUD visibility remain stored in player persistent data and are not overwritten by server defaults.

**Notification configuration limitation:** Aetheriam currently hard-codes notification history to 10 records per page and shows up to 3 unread records in the offline summary. The runtime does not read `notifications.history-page-size` or `notifications.offline-summary-count` from YAML. AetherForge preserves these values and reports the limitation rather than exposing controls that would have no effect.

Duplicate roots or nested mappings lock the editor instead of choosing a value. Unknown settings and unrelated YAML remain preserved. AetherForge generates configuration files only; it does not apply changes to a running server.

## Presentation Studio

The Presentation Studio edits Aetheriam's `presentation` configuration: global enablement, combat music duration, ambient music by world, the combat track, named event tracks, regional music cuboids, and named sound/particle effects. Music tracks use namespaced sound keys, volume 0–16, and pitch 0.5–2. Regional bounds are inclusive block coordinates and must not be inverted.

Validation follows Aetheriam's `PresentationService`. Combat music duration is 1–3,600 seconds. Effect particle counts are 0–10,000, animation duration is 0–1,200 ticks, and interval is 1–100 ticks. Effect offsets must be finite Java-float values. Bukkit remains authoritative for particle identifiers on the target server version. Reduced-motion player preferences suppress particle effects. Music priority is ambient, location, combat, then event; clearing a higher-priority track resumes the next active track.

Duplicate presentation roots or nested mappings lock the editor rather than choosing a value. Unknown fields remain preserved because the current presentation runtime reads its supported values without rejecting additional keys. AetherForge generates configuration files only; it does not play sounds, spawn particles, or apply settings to a running server.

## Engine & Administration Studio

The Engine & Administration Studio edits Aetheriam's `engine` settings: runtime debug logging, in-game administrator alerts, and debug category filters. Debug categories are matched case-insensitively by `ConsoleDiagnostics`; an empty list enables every category, and the runtime does not enforce a fixed category allowlist. Administrator alerts forward plugin WARNING and SEVERE log records to eligible online administrators with a 30-second cooldown per severity/component.

The Studio also documents the existing `/aadmin` workflow without inventing configuration switches for it. The command supports domain inspection, staged get/set/delete operations, preview validation, discard, publish, rollback, and audit review. Publishing creates a backup, validates the candidate, atomically replaces the configuration when supported, and restores the prior file if post-publication validation fails. Runtime content changes require a server restart. Administrative permissions are separately declared and default to operators.

The shipped `engine.strict-module-dependencies` key is retained but is not exposed as a working setting: the current `ModuleManager` always resolves dependency order and rejects missing dependencies or cycles. AetherForge does not connect to a running server, execute administration commands, grant permissions, or apply configuration changes.


## Integration & Compatibility Studio

The Integration & Compatibility Studio inspects imported `plugin.yml` descriptors in read-only mode. It displays the plugin identity, declared API version, required and optional plugin dependencies, load-order relationships, provided APIs, and Paper-managed libraries. Validation checks the descriptor's required `name`, `version`, and `main` fields; list types for `depend`, `softdepend`, `loadbefore`, `provides`, and `libraries`; and duplicate YAML mappings. The rules follow the PaperMC plugin descriptor documentation and Paper API 1.21.11 metadata.

The maintained Aetheriam deployment baseline is Paper API 1.21.11, Java 21, and SQLite JDBC 3.55.0.0 bundled into the plugin JAR by the Gradle packaging task. Its packaged `plugin.yml` declares API version `1.21.11` and no required or optional external plugin dependencies. SQLite JDBC is a Java library dependency, not a Bukkit/Paper plugin dependency.

This Studio does not invent or add integrations, modify plugin metadata, inspect compiled JAR contents, detect plugins installed on a live server, or claim that a declared dependency has a corresponding runtime integration. It is a descriptor and deployment-baseline review tool only. See [PaperMC's plugin.yml documentation](https://docs.papermc.io/paper/dev/plugin-yml/).


## Security & Moderation Studio

The Security & Moderation Studio provides a read-only review of Aetheriam's moderation-related `plugin.yml` contract and implemented safety behavior. It validates the presence and operator-only defaults of `aetheriam.moderation.manage` and `aetheriam.moderation.alerts`, confirms the `moderation` and `report` commands are declared, and flags descriptor-level permission settings that conflict with the runtime's explicit command-handler checks. Duplicate mappings lock the review rather than selecting one declaration.

The runtime review is based on the maintained Aetheriam `SecurityModerationService` and startup registration:
- Player reports require an online target and a non-empty reason; reasons are sanitized and capped at 300 characters. Reports and audit entries are persisted.
- Staff moderation supports WARN, MUTE, BAN, KICK, UNMUTE, UNBAN, open-report listing, and moderation history. The `/moderation` handler requires `aetheriam.moderation.manage`; MUTE and BAN durations are 1–525,600 minutes.
- Active MUTE/BAN state is loaded on player join and expired through a scheduled database task.
- Chat safeguards detect repeated messages within 10 seconds, more than five messages in a five-second window, and a one-second cooldown.
- Movement alerts are detection-only at more than 12 blocks per tick, with a 1.5-second per-player alert cooldown. Teleports, cross-world movement, vehicles, gliding, and flight are excluded. Alerts are logged, audited, and sent to holders of `aetheriam.moderation.alerts`; they do not automatically punish players.

The service reads `security.chat.blocked-phrases`, but the maintained shipped `config.yml` does not define that setting. AetherForge documents the lookup without treating it as a supported configuration control. The Studio does not invent new settings, change permission defaults, or modify runtime moderation behavior. It generates and validates configuration files only.


## Deployment & Recovery Studio

The Deployment & Recovery Studio is a read-only operational review for the Aetheriam `plugin.yml` descriptor. It checks the operator diagnostics command declaration, its `aetheriam.admin` permission, operator-only permission default, documented command usage, and numeric `major.minor.patch` release identity. Duplicate descriptor mappings lock the review rather than selecting one declaration.

The Studio documents the maintained operational contract from Aetheriam's `DeploymentCompatibility`, `UpdateDeploymentService`, `DiagnosticsCommand`, SQLite backup/restore implementation, and `docs/deployment.md`:
- Java 21 or newer and the validated Paper 1.21.11 line (including later 1.21.x patches) are required. A different Minecraft minor line is not assumed compatible.
- Maintenance restart delays are 60–86,400 seconds. Announcements are sanitized and limited to 200 characters. Active countdowns can be cancelled before backup begins.
- Restart shutdown is gated on successful SQLite backup creation and verification. If backup fails, shutdown is cancelled.
- Backups include integrity/schema verification and a SHA-256 manifest. Restore candidates are staged and re-verified; staging does not replace the live database.
- Database rollback is an offline operator action after the server stops. Keep the previous known-good plugin JAR and checksum outside the live plugins directory.
- Aetheriam does not download or replace its own JAR. A process supervisor, hosting panel, or service manager must start the process again after shutdown.

The Studio does not schedule restarts, create backups, inspect live server state, modify the database, or deploy plugin JARs. It reviews the descriptor and documents source-backed operator procedures only.

## Import & Package Integrity

Configuration import and ZIP export validate every YAML file path as a relative package path. Absolute paths, drive-qualified paths, empty path segments, dot segments, and parent-directory traversal are rejected. Windows separators are normalized to forward slashes before the path is retained.

Import and export also reject case-insensitive path collisions. This prevents two selected files from silently replacing one another in the workspace or producing a ZIP whose entries overwrite on common case-insensitive filesystems. Existing YAML text, comments, duplicate YAML keys, and unrecognized configuration sections remain preserved; this check applies to package paths, not to YAML content.

## Mob Nameplates & Display Studio

The Mob Nameplates & Display Studio is a read-only runtime review shown alongside imported exploration settings. It documents Aetheriam's maintained `MobNameplateService` and `MobNameplateRules`: loaded living mobs (excluding players and armor stands) receive native overhead names showing regional recommended level, display name, and current/maximum health. Mobs outside configured exploration regions use level 1. Existing custom names are used when present; otherwise, the entity type is formatted as a readable name. The display refreshes every 10 ticks and does not spawn additional entities.

The service restores the original custom name and visibility when an entity dies, is removed, its chunk unloads, or the plugin shuts down. The current runtime exposes no mob-nameplate YAML settings, so this Studio intentionally provides no editable controls. Exploration region recommended levels remain editable in World Exploration Studio and are the source of regional nameplate levels.

AetherForge reviews configuration and runtime contracts only; it does not modify loaded entities or apply changes to a running server.


## Open-world PvP & Consent Studio

The Open-world PvP & Consent Studio is a read-only runtime review displayed with the imported combat settings. It documents Aetheriam's maintained `OpenWorldPvpCommand`, `OpenWorldPvpService`, and `OpenWorldPvpPolicy` implementation.

Players manage their own opt-in preference with `/pvp on`, `/pvp off`, `/pvp status`, and `/pvp toggle`. The preference is stored in each player's Minecraft persistent data container, not in YAML. Missing, malformed, or disabled values fail closed. Player-versus-player damage is allowed only when both the attacker and target have opted in. The service attributes player-fired projectile damage to its entity shooter and applies the rule only when the damaged entity and resolved attacker are both players. Its listener runs at HIGHEST priority and ignores events already cancelled by another handler.

The current runtime exposes no server-wide PvP YAML settings. This Studio therefore does not invent global enablement, world restrictions, arenas, cooldowns, or PvP reward controls. It does not change player preferences, combat events, or a running server.
