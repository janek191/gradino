import assert from "node:assert/strict";
import { blankSkills, openingDirective, previewBranches } from "../lib/pedagogy";

const ids = ["a", "b", "c"];
const labels = new Map([
  ["a", "Brüche vergleichen"],
  ["b", "Dezimalzahlen"],
  ["c", "Koordinaten"],
]);

const start = blankSkills(ids);
assert.deepEqual(openingDirective("a"), { topicId: "a", helpLevel: "light", movedOn: false });

const oneWrong = previewBranches(start, ids, "a", "", labels).ifWrong;
assert.equal(oneWrong.directive.topicId, "a");
assert.equal(oneWrong.directive.helpLevel, "hint");
assert.equal(oneWrong.skills[0]?.status, "shaky");
assert.equal(oneWrong.skills[0]?.wrongStreak, 1);

const twoWrong = previewBranches(oneWrong.skills, ids, "a", "", labels).ifWrong;
assert.equal(twoWrong.directive.topicId, "a");
assert.equal(twoWrong.directive.helpLevel, "strong");
assert.equal(twoWrong.skills[0]?.wrongStreak, 2);

const oneRight = previewBranches(start, ids, "a", "", labels).ifCorrect;
assert.equal(oneRight.directive.topicId, "a");
assert.equal(oneRight.directive.helpLevel, "none");
assert.equal(oneRight.directive.movedOn, false);
assert.equal(oneRight.skills[0]?.status, "shaky");

const twoRight = previewBranches(oneRight.skills, ids, "a", "", labels).ifCorrect;
assert.equal(twoRight.directive.topicId, "b");
assert.equal(twoRight.directive.helpLevel, "light");
assert.equal(twoRight.directive.movedOn, true);
assert.equal(twoRight.skills[0]?.status, "secure");

const preferBias = previewBranches(oneRight.skills, ids, "a", "Bitte mehr zu Koordinaten", labels).ifCorrect;
assert.equal(preferBias.directive.topicId, "c");

const secured = twoRight.skills.map((skill) => ({ ...skill, status: "secure" as const, correctStreak: 2 }));
const stay = previewBranches(secured, ids, "a", "", labels).ifCorrect;
assert.equal(stay.directive.topicId, "a");
assert.equal(stay.directive.helpLevel, "none");

console.log("pedagogy ok");
