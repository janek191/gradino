import type { SchoolTypeId, StateName, SubjectId } from "@/data/curricula";

export type HelpLevel = "none" | "light" | "hint" | "strong";
export type SkillStatus = "unknown" | "shaky" | "secure";
export type ExerciseType = "mc" | "short" | "number";

export type Skill = {
  topicId: string;
  status: SkillStatus;
  correctStreak: number;
  wrongStreak: number;
};

export type Exercise = {
  topicId: string;
  prompt: string;
  type: ExerciseType;
  choices: string[];
  solution: string;
  hint: string | null;
  helpLevel: HelpLevel;
  register: string;
};

export type Feedback = {
  correct: boolean;
  comment: string;
  answer: string;
  gradedBy: "local" | "model";
};

export type Selection = {
  bundesland: StateName;
  schoolType: SchoolTypeId;
  grade: number;
  subject: SubjectId;
};

export type GeminiLogEntry = {
  at: string;
  action: string;
  model: string;
  ms: number;
  status: number;
  ok: boolean;
  promptChars: number;
  tokensIn: number | null;
  tokensOut: number | null;
  note: string;
};

export type TurnResponse = {
  feedback: { correct: boolean; comment: string; gradedBy: "local" | "model" } | null;
  skillState: Skill[];
  adaptationReason: string;
  exercise: Exercise;
  stay: boolean;
  logs: GeminiLogEntry[];
};

export type Attempt = {
  topicId: string;
  correct: boolean;
  seconds: number;
  tries: number;
  at?: string;
  source?: "homework" | "self";
};

export type Insight = {
  strengths: string;
  weaknesses: string;
  pace: string;
};

export type TurnRequest = {
  selection: Selection;
  bias: string;
  homework?: string;
  material?: string;
  skillState: Skill[];
  misses: number;
  lastExercise: Pick<Exercise, "topicId" | "prompt" | "type" | "choices" | "solution"> | null;
  lastAnswer: string | null;
  recentPrompts: string[];
  requestedTopicId?: string | null;
};
