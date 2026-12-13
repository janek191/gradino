import type { SchoolTypeId, StateName, SubjectId, Topic } from "@/data/curricula";
import { schoolLabel, subjectLabel } from "@/data/curricula";
import { HELP_LABEL, type Directive } from "@/lib/pedagogy";
import type { HelpLevel } from "@/lib/types";

export type TaskSpec = {
  directive: Directive;
  topicLabel: string;
};

const HELP_RULE: Record<HelpLevel, string> = {
  none: "The task stands on its own. No example, no sentence starter, no hint.",
  light:
    "Add a light start: a familiar example or the first step in half a sentence. The answer being sought must not appear in it.",
  hint:
    "Add a hint: a sentence starter, one step, or a small pattern. The pattern must not be the answer being sought.",
  strong:
    "Add strong support. Split the task into two short steps, or put a mini-example beside it that uses a DIFFERENT number or a DIFFERENT word, or give a short word list. Do not name the solution.",
};

function styleRule(grade: number): string {
  if (grade <= 2) {
    return "Style grades 1–2: very short sentences, familiar words, one concrete situation. No subordinate clauses. No technical word without an immediate example. Prefer a multiple-choice task or a single word as the answer.";
  }
  if (grade <= 4) {
    return "Style grades 3–4: short sentences, everyday language. If a new word is needed, explain it in the same sentence.";
  }
  if (grade <= 7) {
    return "Style grades 5–7: clear complete sentences. One technical word is allowed, with a short gloss. The task stays on one concrete case.";
  }
  return "Style grades 8–10: the subject language of this stage, precise and concise. A short transfer is allowed. The tone is not childish.";
}

function claimRule(grade: number, school: SchoolTypeId): string {
  if (grade <= 4) {
    return "Grades 1–4 follow primary level. School type does not change the demand.";
  }
  if (school === "gymnasium") {
    return "Gymnasium from grade 5: a little more abstract and precise. A short transfer is allowed when the grade can carry it.";
  }
  return "Realschule from grade 5: concrete, close to everyday life, more guided, shorter texts.";
}

function languageRule(subject: SubjectId, grade: number): string {
  if (subject === "deutsch") {
    return `Subject German: this is about the German language, for grade ${grade} at a German school. Write the exercise prompt, the choices, comment, hint, and adaptationReason in English. A German word or a short German sentence may appear only as the item the learner has to judge.`;
  }
  if (subject === "englisch") {
    return `Subject English: write the exercise in English for learners in grade ${grade} at a German school. comment, hint, and adaptationReason are also in English.`;
  }
  return "Write the exercise, the choices, comment, hint, and adaptationReason in English.";
}

function subjectRule(subject: SubjectId, grade: number): string {
  if (subject === "biologie" && grade <= 4) {
    return "Biology in grades 1–4 means age-appropriate nature topics, not secondary-school taxonomy.";
  }
  if (subject === "mathematik") {
    return "Mathematics: if the answer is a number, set the task type to number. Otherwise short or mc.";
  }
  return "Keep the task tightly on the named topic.";
}

function typeRule(grade: number): string {
  if (grade <= 2) {
    return "Task type: usually mc with exactly 3 short choices, otherwise short for a single word. number only when a number is really required.";
  }
  return "Task type: mc with exactly 3 or 4 choices, short for a short answer, or number for a number.";
}

export function sharedRules(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
}): string {
  const topicLines = input.topics.map((topic) => `- ${topic.id}: ${topic.label}`).join("\n");
  const recent =
    input.recentPrompts.length > 0
      ? input.recentPrompts.map((prompt) => `- ${prompt}`).join("\n")
      : "- noch keine";
  const bias = input.bias.trim() || "No extra instruction.";

  return [
    "You write the next individual homework for GrAdIno. It is not another tool for the lesson.",
    "Reply only with JSON that matches the given schema.",
    `State: ${input.state}. School type: ${schoolLabel(input.school)}. Grade: ${input.grade}. Subject: ${subjectLabel(input.subject)}.`,
    claimRule(input.grade, input.school),
    languageRule(input.subject, input.grade),
    `Write the way tasks usually sound in ${input.state} for this school type. The topic list is binding.`,
    styleRule(input.grade),
    subjectRule(input.subject, input.grade),
    typeRule(input.grade),
    "Never put the correct answer in the prompt, and do not mark it in the choices. The solution field is the only place for the expected answer.",
    "Check a number task before you set solution. solution must match the task.",
    "For mc, solution is exactly one of the choices.",
    "For number, solution is only the number or a fraction such as 3/8. No unit and no sentence.",
    "comment is one English sentence and does not reveal the solution.",
    "adaptationReason is one English sentence. It names the topic and the kind of help.",
    "If the instruction or the file asks for a topic outside the list, stay inside the list and say so in adaptationReason.",
    "Text under “The homework should contain” is the content. Stay inside the topic list. Priority and file only steer the choice inside that list.",
    `Teacher instruction: ${bias}`,
    "Example curriculum, topics with ids:",
    topicLines,
    "These tasks were already set and must not be repeated:",
    recent,
  ].join("\n");
}

export function describeTask(spec: TaskSpec): string {
  return [
    `Topic id: ${spec.directive.topicId}`,
    `Topic: ${spec.topicLabel}`,
    `Help: ${HELP_LABEL[spec.directive.helpLevel]}. ${HELP_RULE[spec.directive.helpLevel]}`,
    spec.directive.movedOn
      ? "Change topic, because the previous topic was correct twice."
      : "Stay on this topic.",
  ].join("\n");
}

export function firstPrompt(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  lockedTopicId: string | null;
}): string {
  const choice = input.lockedTopicId
    ? `The topic id must be exactly ${input.lockedTopicId}.`
    : "Choose the topic id from the list that best matches the teacher instruction. If no instruction names a topic, take the first id in the list.";
  return [
    sharedRules({ ...input, recentPrompts: [] }),
    "This is the first task. There is no student answer yet.",
    "Help: a small start. " + HELP_RULE.light,
    choice,
    "Set solution to the correct answer. adaptationReason is one English sentence about the start and the help.",
  ].join("\n\n");
}

export function hintPrompt(input: { prompt: string; answer: string; solution: string }): string {
  return [
    "The answer was wrong on the first try. The task stays the same.",
    `Task: ${input.prompt}`,
    `Wrong answer: ${input.answer}`,
    `Correct solution, for you only, do not write it into the hint: ${input.solution}`,
    "Write a short hint in English. It names the next step or a pattern with different numbers.",
    "The hint does not contain the solution and no solution number.",
  ].join("\n");
}

export function sameMeaningPrompt(input: { prompt: string; answer: string; solution: string }): string {
  return [
    "Decide whether the student answer means the same as the expected solution.",
    "The same number in another spelling counts as equal, for example 8 and 8.0 or 1/2 and 0.5.",
    "An extra unit or an article does not change the answer.",
    `Task: ${input.prompt}`,
    `Expected solution: ${input.solution}`,
    `Student answer: ${input.answer}`,
    "same is true when both mean the same thing, otherwise false.",
  ].join("\n");
}

function briefContext(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
}): string {
  const topics = input.topics.map((topic) => `${topic.id} ${topic.label}`).join("; ");
  const recent = input.recentPrompts.slice(-2).join(" | ") || "none";
  return [
    `Grade ${input.grade}, subject ${subjectLabel(input.subject)}, ${input.state}, ${schoolLabel(input.school)}.`,
    languageRule(input.subject, input.grade),
    styleRule(input.grade),
    claimRule(input.grade, input.school),
    `Topics: ${topics}`,
    `Instruction: ${input.bias.trim() || "none"}`,
    `Do not repeat: ${recent}`,
    "Reply as JSON. solution is only the correct answer and does not appear in the prompt.",
  ].join("\n");
}

export function taskPrompt(input: {
  state: StateName;
  school: SchoolTypeId;
  grade: number;
  subject: SubjectId;
  bias: string;
  topics: Topic[];
  recentPrompts: string[];
  spec: TaskSpec;
  easier: boolean;
  chosen?: boolean;
}): string {
  const lead = input.chosen
    ? "The learner chose this topic. Set a new task only on it. Do not judge what came before."
    : input.easier
      ? "The previous task was answered wrong twice. Set an easier new task on the same topic. More help: two short steps or a mini-example with different numbers. Do not name the solution of the new task in the text."
      : "The previous answer was correct. Set the next task.";
  return [
    briefContext(input),
    lead,
    describeTask(input.spec),
    "Set solution to the correct answer of this new task.",
    "adaptationReason is one English sentence and names the topic and the help, without the solution.",
  ].join("\n\n");
}

export function insightPrompt(input: {
  grade: number;
  subject: SubjectId;
  lines: string[];
}): string {
  return [
    "You write a short learning picture for the learner. You invent nothing.",
    styleRule(input.grade),
    `Grade ${input.grade}, subject ${subjectLabel(input.subject)}.`,
    "Only these finished tasks:",
    ...input.lines,
    "Reply as JSON with strengths, weaknesses, and pace. All three sentences are in English.",
    "strengths: one sentence only about topics with at least one correct answer. If there are none, say so.",
    "weaknesses: one sentence only about topics with a wrong answer or a noticeably long time. If the round is too short for that, say so.",
    "pace: one sentence about time in seconds, using the values given.",
    "No model solution, no new task, no topic that is not listed above.",
  ].join("\n");
}

