import { describe, expect, it } from "vitest";
import { validateDungeonConfiguration } from "./dungeon-validation";
const valid=`dungeons:
  definitions:
    crypt:
      name: The Sunken Crypt
      mode: INSTANCE
      template-folder: crypt-template
      minimum-players: 1
      maximum-players: 5
      base-level: 20
      health-per-level: 0.02
      minimum-scale: 0.5
      maximum-scale: 3
      spawn: { x: 0.5, y: 65, z: 0.5 }
      exit: { world: world, x: 0.5, y: 80, z: 0.5 }
      checkpoints:
        entrance: { name: Entrance, x: 4.5, y: 65, z: 0.5, radius: 2.5 }
      boss:
        enabled: true
        id: crypt-warden
        entity-type: WITHER_SKELETON
        name: Crypt Warden
        x: 32.5
        y: 48
        z: 0.5
        base-health: 200
`;
describe("dungeon configuration validation",()=>{
 it("accepts a valid instance dungeon",()=>expect(validateDungeonConfiguration(valid)).toEqual([]));
 it("accepts open-world dungeons without instance templates",()=>expect(validateDungeonConfiguration(valid.replace("mode: INSTANCE\n      template-folder: crypt-template","mode: OPEN\n      open-world: world"))).toEqual([]));
 it("detects duplicate top-level mappings",()=>expect(validateDungeonConfiguration(valid+"\ndungeons: {}\n").some(x=>x.code==="dungeons-duplicate-root")).toBe(true));
 it("rejects unsafe template folder names",()=>expect(validateDungeonConfiguration(valid.replace("crypt-template","../outside")).some(x=>x.code==="dungeons-template")).toBe(true));
 it("rejects party sizes outside runtime bounds",()=>expect(validateDungeonConfiguration(valid.replace("maximum-players: 5","maximum-players: 17")).some(x=>x.code==="dungeons-party-size")).toBe(true));
 it("rejects invalid checkpoint radius",()=>expect(validateDungeonConfiguration(valid.replace("radius: 2.5","radius: 33")).some(x=>x.code==="dungeons-checkpoint-radius")).toBe(true));
 it("rejects boss health that exceeds scaled runtime cap",()=>expect(validateDungeonConfiguration(valid.replace("base-health: 200","base-health: 400")).some(x=>x.code==="dungeons-boss-health")).toBe(true));
 it("rejects missing dialogue? no; ignores unrelated sections",()=>expect(validateDungeonConfiguration(valid+"\nquests: {}\n")).toEqual([]));
});
