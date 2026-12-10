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
  helpLevel: HelpLevel;
  register: string;
};

export type Feedback = {
  correct: boolean;
  comment: string;
  answer: string;
};

export type Selection = {
  bundesland: StateName;
  schoolType: SchoolTypeId;
  grade: number;
  subject: SubjectId;
};

export type TurnResponse = {
  feedback: { correct: boolean; comment: string } | null;
  skillState: Skill[];
  adaptationReason: string;
  exercise: Exercise;
};

export type TurnRequest = {
  selection: Selection;
  bias: string;
  skillState: Skill[];
  lastExercise: Pick<Exercise, "topicId" | "prompt" | "type" | "choices"> | null;
  lastAnswer: string | null;
  recentPrompts: string[];
};
