import assert from "node:assert/strict";
import { asExerciseDraft } from "../lib/gemini";
import { gradeAnswer } from "../lib/grade";
import { readSession } from "../lib/insight";
import { blankSkills, followUp, openingDirective, previewBranches } from "../lib/pedagogy";
import { passwordMatches } from "../lib/team";
import { boardsFor, placeAgainst, targetFor } from "../lib/teacher";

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

assert.equal(followUp(false, 0), "hint");
assert.equal(followUp(false, 1), "easier");
assert.equal(followUp(true, 1), "next");

assert.equal(gradeAnswer("8", "8,0", "number", []), true);
assert.equal(gradeAnswer("8.0", "8", "number", []), true);
assert.equal(gradeAnswer("1/2", "0,5", "number", []), true);
assert.equal(gradeAnswer("0.375", "3/8", "number", []), true);
assert.equal(gradeAnswer("12 cm", "12", "number", []), true);
assert.equal(gradeAnswer("12", "13", "number", []), false);
assert.equal(gradeAnswer("50%", "0,5", "number", []), true);
assert.equal(gradeAnswer("50", "50%", "number", []), true);
assert.equal(gradeAnswer("drei Achtel", "drei Achtel", "mc", ["drei Fünftel", "drei Achtel", "fünf Achtel"]), true);
assert.equal(gradeAnswer("drei Fünftel", "drei Achtel", "mc", ["drei Fünftel", "drei Achtel", "fünf Achtel"]), false);
assert.equal(gradeAnswer("Blau", "blau", "short", []), true);

const pointed = asExerciseDraft({
  prompt: "Wie viel Geld hast du zusammen?",
  type: "mc",
  choices: ["5 Euro", "7 Euro", "8 Euro"],
  solution: "7 Euro.",
});
assert.equal(pointed?.solution, "7 Euro");
const bare = asExerciseDraft({
  prompt: "Wie viel Geld hast du zusammen?",
  type: "mc",
  choices: ["5 Euro", "7 Euro", "8 Euro"],
  solution: "7",
});
assert.equal(bare?.solution, "7 Euro");

assert.ok(targetFor(10, "mathematik") > targetFor(2, "mathematik"));
assert.equal(placeAgainst(80, 65), "above");
assert.equal(placeAgainst(65, 65), "on");
assert.equal(placeAgainst(40, 65), "below");
const mathBoard = boardsFor(
  [
    { topicId: "mathematik-2-1", correct: false, seconds: 40, tries: 2, at: "2026-12-10T10:00:00.000Z" },
    { topicId: "mathematik-2-1", correct: true, seconds: 8, tries: 1, at: "2026-12-10T10:02:00.000Z" },
  ],
  2,
).find((board) => board.subject === "mathematik" && board.grade === 2);
assert.equal(mathBoard?.points.length, 2);
assert.ok((mathBoard?.points[1]?.score ?? 0) > (mathBoard?.points[0]?.score ?? 0));
assert.equal(mathBoard?.points[0]?.at, "2026-12-10T10:00:00.000Z");
assert.equal(mathBoard?.points[0]?.topicLabel, "Zahlen bis 100");
assert.equal(mathBoard?.points[0]?.rating, "schlecht");
assert.equal(mathBoard?.points[1]?.rating, "gut");

const empty = readSession([], labels);
assert.match(empty.pace, /Noch keine abgeschlossene Aufgabe/);

const reading = readSession(
  [
    { topicId: "a", correct: true, seconds: 12, tries: 1 },
    { topicId: "a", correct: true, seconds: 10, tries: 1 },
    { topicId: "b", correct: false, seconds: 40, tries: 2 },
  ],
  labels,
);
assert.equal(reading.topics[0]?.medianSeconds, 11);
assert.match(reading.strengths.join(" "), /Brüche vergleichen/);
assert.match(reading.weaknesses.join(" "), /Dezimalzahlen/);
assert.match(reading.pace, /40 Sekunden/);
assert.match(reading.pace, /langsamer/);

assert.equal(passwordMatches("GrAdIno"), true);
assert.equal(passwordMatches("  GrAdIno  "), true);
assert.equal(passwordMatches("falsch"), false);

console.log("pedagogy ok");
