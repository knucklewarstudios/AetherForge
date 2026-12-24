import {describe,expect,it} from "vitest";
import {validateSocialCommunityConfiguration} from "./social-community-validation";
describe("social and community configuration validation",()=>{
 it("accepts shipped party, guild, and social settings",()=>{
  expect(validateSocialCommunityConfiguration("party:\n  maximum-members: 5\n  invitation-lifetime-seconds: 300\n  reward-radius: 48.0\n  enemy-damage-per-additional-member: 0.15\nguilds:\n  maximum-members: 50\n  invitation-lifetime-seconds: 300\nsocial:\n  invitation-lifetime-seconds: 300\n")).toEqual([]);
 });
 it("validates runtime capacity and invitation bounds",()=>{
  const issues=validateSocialCommunityConfiguration("party:\n  maximum-members: 1\n  invitation-lifetime-seconds: 5\nguilds:\n  maximum-members: 501\nsocial:\n  invitation-lifetime-seconds: 86401\n");
  expect(issues.map(x=>x.code)).toEqual(expect.arrayContaining(["party-maximum-members","party-invitation-lifetime-seconds","guilds-maximum-members","social-invitation-lifetime-seconds"]));
 });
 it("locks duplicate root and nested mappings",()=>{
  expect(validateSocialCommunityConfiguration("party: {}\nparty: {}\n")[0]?.code).toBe("party-duplicate-root");
  expect(validateSocialCommunityConfiguration("guilds:\n  maximum-members: 50\n  maximum-members: 40\n")[0]?.code).toBe("guilds-duplicate-nested");
 });
 it("rejects unknown keys while preserving other valid community settings",()=>{
  expect(validateSocialCommunityConfiguration("social:\n  mail-enabled: true\n")[0]?.code).toBe("social-unknown-key");
 });
 it("allows omitted optional sections",()=>expect(validateSocialCommunityConfiguration("party: {}\n")).toEqual([]));
});
