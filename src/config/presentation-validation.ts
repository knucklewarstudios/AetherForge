import { isMap, isScalar, parseDocument } from "yaml";
import type { ValidationIssue } from "./engine";

type Mapping = Record<string, unknown>;
const mapping = (value: unknown): value is Mapping => value !== null && typeof value === "object" && !Array.isArray(value);
const issue = (code: string, message: string, severity: ValidationIssue["severity"] = "error"): ValidationIssue =>
  ({ severity, code, section: "presentation", message });
const SOUND_KEY = /^[a-z0-9._-]+:[a-z0-9/._-]+$/;
function finite(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }
function duplicates(node: unknown, path: string, found: string[]): void {
  if (!isMap(node)) return;
  const seen = new Set<string>();
  for (const pair of node.items) {
    const key = isScalar(pair.key) ? String(pair.key.value) : "";
    if (key && seen.has(key)) found.push(path ? path + "." + key : key);
    if (key) seen.add(key);
    duplicates(pair.value, path && key ? path + "." + key : key || path, found);
  }
}
function track(raw: unknown, path: string, issues: ValidationIssue[]): void {
  if (!mapping(raw)) { issues.push(issue("presentation-track-map", path + " must be a mapping.")); return; }
  if (typeof raw.sound !== "string" || !SOUND_KEY.test(raw.sound)) issues.push(issue("presentation-track-sound", path + ".sound must be a valid namespaced sound key."));
  const volume = raw.volume ?? 1, pitch = raw.pitch ?? 1;
  if (!finite(volume) || volume < 0 || volume > 16) issues.push(issue("presentation-volume", path + ".volume must be a finite number from 0 to 16."));
  if (!finite(pitch) || pitch < 0.5 || pitch > 2) issues.push(issue("presentation-pitch", path + ".pitch must be a finite number from 0.5 to 2."));
}
function trackMap(raw: unknown, path: string, issues: ValidationIssue[]): void {
  if (raw === undefined) return;
  if (!mapping(raw)) { issues.push(issue("presentation-track-collection", path + " must be a mapping.")); return; }
  for (const [id, value] of Object.entries(raw)) track(value, path + "." + id, issues);
}
export function validatePresentationConfiguration(content: string): ValidationIssue[] {
  const document = parseDocument(content, { uniqueKeys: false, prettyErrors: true, strict: false });
  if (document.errors.length || !isMap(document.contents)) return [];
  const roots = document.contents.items.filter(pair => isScalar(pair.key) && String(pair.key.value) === "presentation");
  if (roots.length > 1) return [issue("presentation-duplicate-root", "The presentation mapping appears more than once. Resolve duplicate roots manually before editing.")];
  if (!roots.length) return [];
  const repeated: string[] = [];
  duplicates(roots[0]?.value, "presentation", repeated);
  if (repeated.length) return [issue("presentation-duplicate-nested", "Duplicate YAML mapping key(s): " + [...new Set(repeated)].join(", ") + ". Resolve duplicates manually before editing.")];
  const raw = roots[0]?.value?.toJSON?.() as unknown;
  if (!mapping(raw)) return [issue("presentation-root", "presentation must be a mapping.")];
  const issues: ValidationIssue[] = [];
  if (raw.enabled !== undefined && typeof raw.enabled !== "boolean") issues.push(issue("presentation-enabled", "presentation.enabled must be true or false."));
  if (raw["combat-duration-seconds"] !== undefined && (!Number.isSafeInteger(raw["combat-duration-seconds"]) || Number(raw["combat-duration-seconds"]) < 1 || Number(raw["combat-duration-seconds"]) > 3600))
    issues.push(issue("presentation-combat-duration", "presentation.combat-duration-seconds must be a whole number from 1 to 3600."));
  const music = raw.music;
  if (music !== undefined && !mapping(music)) issues.push(issue("presentation-music", "presentation.music must be a mapping."));
  if (mapping(music)) {
    trackMap(music.ambient, "presentation.music.ambient", issues);
    trackMap(music.events, "presentation.music.events", issues);
    if (music.combat !== undefined) track(music.combat, "presentation.music.combat", issues);
    if (music.locations !== undefined) {
      if (!mapping(music.locations)) issues.push(issue("presentation-locations", "presentation.music.locations must be a mapping."));
      else for (const [id, region] of Object.entries(music.locations)) {
        const path = "presentation.music.locations." + id;
        if (!mapping(region)) { issues.push(issue("presentation-location-map", path + " must be a mapping.")); continue; }
        if (typeof region.world !== "string" || !region.world.trim()) issues.push(issue("presentation-location-world", path + ".world is required."));
        for (const key of ["min-x", "max-x", "min-y", "max-y", "min-z", "max-z"]) {
          const value = region[key];
          if (value !== undefined && (!Number.isSafeInteger(value) || Number(value) < -2147483648 || Number(value) > 2147483647))
            issues.push(issue("presentation-location-bound", path + "." + key + " must be a 32-bit whole number."));
        }
        for (const axis of ["x", "y", "z"]) {
          const min = region["min-" + axis], max = region["max-" + axis];
          if (typeof min === "number" && typeof max === "number" && min > max)
            issues.push(issue("presentation-location-order", path + " has inverted " + axis + " bounds."));
        }
        track(region, path, issues);
      }
    }
  }
  if (raw.effects !== undefined) {
    if (!mapping(raw.effects)) issues.push(issue("presentation-effects", "presentation.effects must be a mapping."));
    else for (const [id, effect] of Object.entries(raw.effects)) {
      const path = "presentation.effects." + id;
      if (!mapping(effect)) { issues.push(issue("presentation-effect-map", path + " must be a mapping.")); continue; }
      if (effect.sound !== undefined && effect.sound !== null && effect.sound !== "") {
        if (typeof effect.sound !== "string" || !SOUND_KEY.test(effect.sound)) issues.push(issue("presentation-effect-sound", path + ".sound must be a valid namespaced sound key."));
        const volume = effect.volume ?? 1, pitch = effect.pitch ?? 1;
        if (!finite(volume) || volume < 0 || volume > 16) issues.push(issue("presentation-effect-volume", path + ".volume must be a finite number from 0 to 16."));
        if (!finite(pitch) || pitch < 0.5 || pitch > 2) issues.push(issue("presentation-effect-pitch", path + ".pitch must be a finite number from 0.5 to 2."));
      }
      if (effect.particle !== undefined && (typeof effect.particle !== "string" || !effect.particle.trim()))
        issues.push(issue("presentation-effect-particle", path + ".particle must be a non-empty Bukkit particle name."));
      if (effect.count !== undefined && (!Number.isSafeInteger(effect.count) || Number(effect.count) < 0 || Number(effect.count) > 10000))
        issues.push(issue("presentation-effect-count", path + ".count must be a whole number from 0 to 10,000."));
      if (effect["duration-ticks"] !== undefined && (!Number.isSafeInteger(effect["duration-ticks"]) || Number(effect["duration-ticks"]) < 0 || Number(effect["duration-ticks"]) > 1200))
        issues.push(issue("presentation-effect-duration", path + ".duration-ticks must be a whole number from 0 to 1200."));
      if (effect["interval-ticks"] !== undefined && (!Number.isSafeInteger(effect["interval-ticks"]) || Number(effect["interval-ticks"]) < 1 || Number(effect["interval-ticks"]) > 100))
        issues.push(issue("presentation-effect-interval", path + ".interval-ticks must be a whole number from 1 to 100."));
      for (const key of ["offset-x", "offset-y", "offset-z", "extra"]) if (effect[key] !== undefined && (!finite(effect[key]) || Math.abs(Number(effect[key])) > 3.402823466e38))
        issues.push(issue("presentation-effect-offset", path + "." + key + " must be a finite number representable as a Java float."));
      if (effect.particle !== undefined) issues.push(issue("presentation-particle-runtime-check", path + ".particle is checked against the target Bukkit version at server startup.", "info"));
    }
  }
  return issues;
}
