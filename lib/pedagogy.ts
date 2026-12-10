import type { HelpLevel, Skill, SkillStatus } from "@/lib/types";

export type Directive = {
  topicId: string;
  helpLevel: HelpLevel;
  movedOn: boolean;
};

export type Branch = {
  skills: Skill[];
  directive: Directive;
};

function clampCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(9, Math.max(0, Math.floor(value)));
}

function asStatus(value: unknown): SkillStatus {
  if (value === "shaky" || value === "secure") return value;
  return "unknown";
}

export function blankSkills(topicIds: string[]): Skill[] {
  return topicIds.map((topicId) => ({
    topicId,
    status: "unknown",
    correctStreak: 0,
    wrongStreak: 0,
  }));
}

export function normalizeSkills(topicIds: string[], incoming: unknown): Skill[] {
  const rows = Array.isArray(incoming) ? incoming : [];
  const byId = new Map<string, Skill>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const topicId = "topicId" in row && typeof row.topicId === "string" ? row.topicId : "";
    if (!topicIds.includes(topicId)) continue;
    byId.set(topicId, {
      topicId,
      status: asStatus("status" in row ? row.status : undefined),
      correctStreak: clampCount("correctStreak" in row ? row.correctStreak : 0),
      wrongStreak: clampCount("wrongStreak" in row ? row.wrongStreak : 0),
    });
  }
  return topicIds.map(
    (topicId) =>
      byId.get(topicId) ?? {
        topicId,
        status: "unknown",
        correctStreak: 0,
        wrongStreak: 0,
      },
  );
}

export function followUp(correct: boolean, missesOnExercise: number): "hint" | "easier" | "next" {
  if (!correct && missesOnExercise < 1) return "hint";
  if (!correct) return "easier";
  return "next";
}

export function openingDirective(topicId: string): Directive {
  return { topicId, helpLevel: "light", movedOn: false };
}

export function directiveFor(skill: Skill): Directive {
  return { topicId: skill.topicId, helpLevel: helpFor(skill), movedOn: false };
}

export function previewBranches(
  skills: Skill[],
  topicIds: string[],
  lastTopicId: string,
  bias: string,
  topicLabels: Map<string, string>,
): { ifCorrect: Branch; ifWrong: Branch } {
  return {
    ifCorrect: project(skills, topicIds, lastTopicId, true, bias, topicLabels),
    ifWrong: project(skills, topicIds, lastTopicId, false, bias, topicLabels),
  };
}

function project(
  skills: Skill[],
  topicIds: string[],
  lastTopicId: string,
  correct: boolean,
  bias: string,
  topicLabels: Map<string, string>,
): Branch {
  const next = skills.map((skill) => ({ ...skill }));
  const current = next.find((skill) => skill.topicId === lastTopicId) ?? next[0];
  if (!current) {
    return {
      skills: next,
      directive: { topicId: topicIds[0] ?? "", helpLevel: "light", movedOn: false },
    };
  }

  if (correct) {
    current.correctStreak += 1;
    current.wrongStreak = 0;
    current.status = current.correctStreak >= 2 ? "secure" : "shaky";
  } else {
    current.correctStreak = 0;
    current.wrongStreak += 1;
    current.status = "shaky";
  }

  let topicId = current.topicId;
  let movedOn = false;
  if (correct && current.status === "secure") {
    const target = pickNextTopic(next, current.topicId, bias, topicLabels);
    if (target.topicId !== current.topicId) {
      topicId = target.topicId;
      movedOn = true;
    }
  }

  const target = next.find((skill) => skill.topicId === topicId) ?? current;
  return {
    skills: next,
    directive: {
      topicId,
      helpLevel: helpFor(target),
      movedOn,
    },
  };
}

function pickNextTopic(
  skills: Skill[],
  avoid: string,
  bias: string,
  topicLabels: Map<string, string>,
): Skill {
  const open = skills.filter((skill) => skill.topicId !== avoid && skill.status !== "secure");
  const shaky = open.filter((skill) => skill.status === "shaky");
  const unknown = open.filter((skill) => skill.status === "unknown");
  const pool = shaky.length > 0 ? shaky : unknown;
  if (pool.length === 0) {
    return skills.find((skill) => skill.topicId === avoid) ?? skills[0];
  }
  const preferred = pool.find((skill) => biasMentions(topicLabels.get(skill.topicId) ?? "", bias));
  return preferred ?? pool[0];
}

function biasMentions(label: string, bias: string): boolean {
  const haystack = bias.toLowerCase();
  if (!haystack.trim()) return false;
  return label
    .toLowerCase()
    .split(/[^a-zäöüß0-9]+/i)
    .filter((word) => word.length > 3)
    .some((word) => haystack.includes(word));
}

function helpFor(skill: Skill): HelpLevel {
  if (skill.wrongStreak >= 2) return "strong";
  if (skill.wrongStreak === 1) return "hint";
  if (skill.status === "secure" || skill.correctStreak >= 1) return "none";
  return "light";
}

export const HELP_LABEL: Record<HelpLevel, string> = {
  none: "Ohne extra Hilfe",
  light: "Kleine Einstiegshilfe",
  hint: "Mit Hinweis",
  strong: "Mehr Führung",
};

export const STATUS_LABEL: Record<SkillStatus, string> = {
  unknown: "Noch nicht geübt",
  shaky: "Unsicher",
  secure: "Sicher",
};

export function fallbackReason(
  topicLabel: string,
  help: HelpLevel,
  correct: boolean | null,
  movedOn: boolean,
): string {
  const helpText: Record<HelpLevel, string> = {
    none: "ohne extra Hilfe",
    light: "mit einer kleinen Einstiegshilfe",
    hint: "mit einem Hinweis",
    strong: "mit mehr Führung und einem Beispiel",
  };
  const helpPhrase = helpText[help];
  if (correct === null) {
    return `Wir starten bei „${topicLabel}“, ${helpPhrase}.`;
  }
  if (!correct) {
    return `„${topicLabel}“ bleibt dran, ${helpPhrase}, weil die letzte Antwort noch nicht gepasst hat.`;
  }
  if (movedOn) {
    return `Als Nächstes kommt „${topicLabel}“, ${helpPhrase}.`;
  }
  return `„${topicLabel}“ bleibt dran, ${helpPhrase}.`;
}
