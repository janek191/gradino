import { isSchoolType, isState, isSubject, topicsFor, type Topic } from "@/data/curricula";
import { gradeAnswer, revealsSolution } from "@/lib/grade";
import {
  FIRST_SCHEMA,
  GeminiRequestError,
  HINT_SCHEMA,
  SAME_SCHEMA,
  TASK_SCHEMA,
  asExerciseDraft,
  exerciseDraftNote,
  cleanSentence,
  geminiApiKey,
  generateJson,
} from "@/lib/gemini";
import {
  blankSkills,
  directiveFor,
  fallbackReason,
  followUp,
  normalizeSkills,
  openingDirective,
  previewBranches,
  type Directive,
} from "@/lib/pedagogy";
import { firstPrompt, hintPrompt, sameMeaningPrompt, taskPrompt } from "@/lib/prompt";
import type { Exercise, GeminiLogEntry, Selection, TurnRequest, TurnResponse } from "@/lib/types";

export class TurnFailed extends Error {
  logs: GeminiLogEntry[];

  constructor(message: string, logs: GeminiLogEntry[]) {
    super(message);
    this.logs = logs;
  }
}

export async function runTurn(body: TurnRequest): Promise<TurnResponse> {
  const apiKey = geminiApiKey();
  if (!apiKey) {
    throw new TurnFailed("Der Gemini-Schlüssel fehlt in dieser Seitenversion.", []);
  }

  const parsed = parseBody(body);
  if (!parsed.ok) throw new TurnFailed(parsed.error, []);

  const logs: GeminiLogEntry[] = [];
  try {
    const turn = parsed.value.requestedTopicId
      ? await switchTurn(apiKey, parsed.value, logs)
      : parsed.value.lastExercise
        ? await answerTurn(apiKey, parsed.value, logs)
        : await openingTurn(apiKey, parsed.value, logs);
    return { ...turn, logs };
  } catch (error) {
    const message =
      error instanceof GeminiRequestError
        ? error.message
        : error instanceof Error && error.name === "TimeoutError"
          ? "Gemini hat zu lange gebraucht. Versuch es noch einmal."
          : "Die Verbindung zu Gemini ist gerade nicht gelungen. Versuch es noch einmal.";
    const carried = error instanceof GeminiRequestError ? error.logs : logs;
    throw new TurnFailed(message, carried.length > 0 ? carried : logs);
  }
}

type Parsed = {
  selection: Selection;
  bias: string;
  homework: string;
  material: string;
  topics: Topic[];
  skillState: ReturnType<typeof normalizeSkills>;
  misses: number;
  lastExercise: {
    topicId: string;
    prompt: string;
    type: "mc" | "short" | "number";
    choices: string[];
    solution: string;
  } | null;
  lastAnswer: string | null;
  recentPrompts: string[];
  requestedTopicId: string | null;
};

async function openingTurn(apiKey: string, input: Parsed, logs: GeminiLogEntry[]): Promise<Omit<TurnResponse, "logs">> {
  const note = teacherNote(input.homework, input.bias, input.material);
  const lockedTopicId = note ? null : input.topics[0]?.id ?? null;
  const prompt = firstPrompt({
    state: input.selection.bundesland,
    school: input.selection.schoolType,
    grade: input.selection.grade,
    subject: input.selection.subject,
    bias: note,
    topics: input.topics,
    lockedTopicId,
  });

  return attemptTwice(async () => {
    const raw = await generateJson({
      apiKey,
      prompt,
      schema: FIRST_SCHEMA,
      action: "Erste Aufgabe",
      logs,
      maxOutputTokens: 700,
    });
    const draft = readDraft(raw, logs, [], true);
    const topicId = raw && typeof raw === "object" && "topicId" in raw && typeof raw.topicId === "string" ? raw.topicId : "";
    const allowed = new Set(input.topics.map((topic) => topic.id));
    const chosen = lockedTopicId ?? (allowed.has(topicId) ? topicId : "");
    if (!draft || !chosen) return null;

    const directive = { ...openingDirective(chosen), topicId: chosen };
    const topic = input.topics.find((item) => item.id === chosen);
    const reason = cleanSentence(
      raw && typeof raw === "object" && "adaptationReason" in raw ? raw.adaptationReason : "",
      "",
      fallbackReason(topic?.label ?? "dem Thema", "light", null, false),
    );

    return {
      feedback: null,
      skillState: input.skillState,
      adaptationReason: reason,
      stay: false,
      exercise: toExercise(draft, directive, input.selection.grade, null),
    };
  });
}

async function switchTurn(apiKey: string, input: Parsed, logs: GeminiLogEntry[]): Promise<Omit<TurnResponse, "logs">> {
  const topic = input.topics.find((item) => item.id === input.requestedTopicId);
  if (!topic) throw new GeminiRequestError(400, "Dieses Thema gibt es in der Auswahl nicht.");
  const skill = input.skillState.find((item) => item.topicId === topic.id) ?? {
    topicId: topic.id,
    status: "unknown" as const,
    correctStreak: 0,
    wrongStreak: 0,
  };
  const directive = directiveFor(skill);
  const prompt = taskPrompt({
    state: input.selection.bundesland,
    school: input.selection.schoolType,
    grade: input.selection.grade,
    subject: input.selection.subject,
    bias: teacherNote(input.homework, input.bias, input.material),
    topics: input.topics,
    recentPrompts: input.recentPrompts,
    easier: false,
    chosen: true,
    spec: { directive, topicLabel: topic.label },
  });

  let round = 0;
  return attemptTwice(async () => {
    round += 1;
    const raw = await generateJson({
      apiKey,
      prompt,
      schema: TASK_SCHEMA,
      action: "Themenwechsel",
      logs,
      maxOutputTokens: 700,
    });
    const draft = readDraft(raw, logs, input.recentPrompts, round > 1);
    if (!draft) return null;
    const reason = cleanSentence(
      raw && typeof raw === "object" && "adaptationReason" in raw ? raw.adaptationReason : "",
      draft.solution,
      `Du wechselst zu „${topic.label}“.`,
    );
    return {
      feedback: null,
      skillState: input.skillState,
      adaptationReason: reason,
      stay: false,
      exercise: toExercise(draft, directive, input.selection.grade, null),
    };
  });
}

async function answerTurn(apiKey: string, input: Parsed, logs: GeminiLogEntry[]): Promise<Omit<TurnResponse, "logs">> {
  const last = input.lastExercise;
  const answer = input.lastAnswer ?? "";
  if (!last || !answer.trim() || !last.solution) {
    throw new GeminiRequestError(400, "Die Antwort fehlt.");
  }

  const local = gradeAnswer(answer, last.solution, last.type, last.choices);
  let correct = local === true;
  let gradedBy: "local" | "model" = "local";
  if (local === null) {
    correct = await meaningsMatch(apiKey, last.prompt, answer, last.solution, logs);
    gradedBy = "model";
  } else {
    logs.push({
      at: new Date().toISOString(),
      action: "Bewertung",
      model: "lokal",
      ms: 0,
      status: 200,
      ok: true,
      promptChars: 0,
      tokensIn: null,
      tokensOut: null,
      note: correct ? "Passt zur hinterlegten Lösung, ohne Gemini." : "Passt nicht zur hinterlegten Lösung, ohne Gemini.",
    });
  }

  const labels = new Map(input.topics.map((topic) => [topic.id, topic.label]));
  const branches = previewBranches(
    input.skillState,
    input.topics.map((topic) => topic.id),
    last.topicId,
    teacherNote(input.homework, input.bias, input.material),
    labels,
  );
  const action = followUp(correct, input.misses);
  const skills = correct ? branches.ifCorrect.skills : branches.ifWrong.skills;
  const topicLabel = labels.get(last.topicId) ?? "dem Thema";

  if (action === "hint") {
    const hint = await loadHint(apiKey, last.prompt, answer, last.solution, logs);
    return {
      feedback: {
        correct: false,
        gradedBy,
        comment: "Noch nicht ganz. Die Aufgabe bleibt, unter der Frage steht ein Tipp.",
      },
      skillState: skills,
      adaptationReason: `„${topicLabel}“ bleibt diese Aufgabe, mit einem Tipp, weil der erste Versuch noch nicht gepasst hat.`,
      stay: true,
      exercise: {
        ...last,
        hint,
        helpLevel: "hint",
        register: `klasse-${input.selection.grade}`,
      },
    };
  }

  const directive: Directive =
    action === "easier"
      ? { topicId: last.topicId, helpLevel: "strong", movedOn: false }
      : branches.ifCorrect.directive;
  const nextLabel = labels.get(directive.topicId) ?? topicLabel;
  const prompt = taskPrompt({
    state: input.selection.bundesland,
    school: input.selection.schoolType,
    grade: input.selection.grade,
    subject: input.selection.subject,
    bias: teacherNote(input.homework, input.bias, input.material),
    topics: input.topics,
    recentPrompts: input.recentPrompts,
    easier: action === "easier",
    spec: { directive, topicLabel: nextLabel },
  });

  let round = 0;
  return attemptTwice(async () => {
    round += 1;
    const raw = await generateJson({
      apiKey,
      prompt,
      schema: TASK_SCHEMA,
      action: action === "easier" ? "Leichtere Aufgabe" : "Nächste Aufgabe",
      logs,
      maxOutputTokens: 700,
    });
    const draft = readDraft(raw, logs, input.recentPrompts, round > 1);
    if (!draft) return null;
    const reason = cleanSentence(
      raw && typeof raw === "object" && "adaptationReason" in raw ? raw.adaptationReason : "",
      draft.solution,
      fallbackReason(nextLabel, directive.helpLevel, correct, directive.movedOn),
    );
    return {
      feedback: {
        correct,
        gradedBy,
        comment: correct
          ? "Das passt."
          : "Noch nicht ganz. Die nächste Aufgabe ist leichter und hat mehr Hilfe.",
      },
      skillState: skills,
      adaptationReason: reason,
      stay: false,
      exercise: toExercise(draft, directive, input.selection.grade, null),
    };
  });
}

async function meaningsMatch(
  apiKey: string,
  prompt: string,
  answer: string,
  solution: string,
  logs: GeminiLogEntry[],
): Promise<boolean> {
  const raw = await generateJson({
    apiKey,
    prompt: sameMeaningPrompt({ prompt, answer, solution }),
    schema: SAME_SCHEMA,
    action: "Bedeutung prüfen",
    logs,
    maxOutputTokens: 80,
  });
  return Boolean(raw && typeof raw === "object" && "same" in raw && raw.same === true);
}

async function loadHint(
  apiKey: string,
  prompt: string,
  answer: string,
  solution: string,
  logs: GeminiLogEntry[],
): Promise<string> {
  const fallback = "Schau noch einmal genau hin, welcher Schritt als Nächstes kommt. Die Aufgabe bleibt dieselbe.";
  try {
    const raw = await generateJson({
      apiKey,
      prompt: hintPrompt({ prompt, answer, solution }),
      schema: HINT_SCHEMA,
      action: "Tipp",
      logs,
      maxOutputTokens: 180,
    });
    const hint = raw && typeof raw === "object" && "hint" in raw && typeof raw.hint === "string" ? raw.hint.trim() : "";
    if (!hint || revealsSolution(hint, solution)) return fallback;
    return hint.slice(0, 280);
  } catch {
    return fallback;
  }
}

function toExercise(
  draft: { prompt: string; type: Exercise["type"]; choices: string[]; solution: string },
  directive: Directive,
  grade: number,
  hint: string | null,
): Exercise {
  return {
    topicId: directive.topicId,
    prompt: draft.prompt,
    type: draft.type,
    choices: draft.choices,
    solution: draft.solution,
    hint,
    helpLevel: directive.helpLevel,
    register: `klasse-${grade}`,
  };
}

function readDraft(raw: unknown, logs: GeminiLogEntry[], recent: string[], allowRepeat: boolean) {
  const draft = asExerciseDraft(raw);
  if (!draft) {
    logs.push(localNote(exerciseDraftNote(raw)));
    return null;
  }
  if (!allowRepeat && repeats(draft.prompt, recent)) {
    logs.push(localNote("Dieselbe Aufgabe kam noch einmal."));
    return null;
  }
  return draft;
}

function localNote(note: string): GeminiLogEntry {
  return {
    at: new Date().toISOString(),
    action: "Aufgabe prüfen",
    model: "lokal",
    ms: 0,
    status: 200,
    ok: false,
    promptChars: 0,
    tokensIn: null,
    tokensOut: null,
    note,
  };
}

function teacherNote(homework: string, bias: string, material: string): string {
  const content = homework.trim();
  const note = bias.trim();
  const file = material.trim();
  return [
    content ? `Die Hausaufgabe soll enthalten:\n${content}` : "",
    note ? `Priorität:\n${note}` : "",
    file ? `Aus der Datei:\n${file}` : "",
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 2200);
}

function repeats(prompt: string, recent: string[]): boolean {
  const normalized = prompt.replace(/\s+/g, " ").trim().toLowerCase();
  return recent.some((item) => item.replace(/\s+/g, " ").trim().toLowerCase() === normalized);
}

async function attemptTwice<T>(run: () => Promise<T | null>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const value = await run();
      if (value) return value;
    } catch (error) {
      lastError = error;
      const retryable = error instanceof GeminiRequestError && error.status === 502;
      if (!retryable) throw error;
    }
  }
  if (lastError instanceof GeminiRequestError) throw lastError;
  throw new GeminiRequestError(502, "Gemini hat keine lesbare Aufgabe geliefert. Versuch es noch einmal.");
}

function parseBody(body: unknown): { ok: true; value: Parsed } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Die Anfrage ist unvollständig." };
  const selection = "selection" in body ? body.selection : null;
  if (!selection || typeof selection !== "object") return { ok: false, error: "Die Auswahl fehlt." };
  const bundesland = "bundesland" in selection ? selection.bundesland : "";
  const schoolType = "schoolType" in selection ? selection.schoolType : "";
  const grade = "grade" in selection ? selection.grade : 0;
  const subject = "subject" in selection ? selection.subject : "";
  if (!isState(bundesland) || !isSchoolType(schoolType) || !isSubject(subject)) {
    return { ok: false, error: "Bundesland, Schulform oder Fach ist unbekannt." };
  }
  if (typeof grade !== "number" || grade < 1 || grade > 10) {
    return { ok: false, error: "Die Klasse muss zwischen 1 und 10 liegen." };
  }

  const topics = topicsFor(subject, grade);
  const homework = "homework" in body && typeof body.homework === "string" ? body.homework.trim().slice(0, 1200) : "";
  const bias = "bias" in body && typeof body.bias === "string" ? body.bias.trim().slice(0, 600) : "";
  const material = "material" in body && typeof body.material === "string" ? body.material.trim().slice(0, 1200) : "";
  const skillState = normalizeSkills(
    topics.map((topic) => topic.id),
    "skillState" in body ? body.skillState : [],
  );
  const misses =
    "misses" in body && typeof body.misses === "number" && Number.isFinite(body.misses)
      ? Math.max(0, Math.min(5, Math.floor(body.misses)))
      : 0;
  const recentPrompts = Array.isArray("recentPrompts" in body ? body.recentPrompts : null)
    ? (body as { recentPrompts: unknown[] }).recentPrompts
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(-4)
    : [];

  const lastRaw = "lastExercise" in body ? body.lastExercise : null;
  let lastExercise: Parsed["lastExercise"] = null;
  if (lastRaw && typeof lastRaw === "object") {
    const draft = asExerciseDraft(lastRaw);
    const topicId = "topicId" in lastRaw && typeof lastRaw.topicId === "string" ? lastRaw.topicId : "";
    if (!draft || !draft.solution || !topics.some((topic) => topic.id === topicId)) {
      return { ok: false, error: "Die letzte Aufgabe ist unvollständig. Starte die Hausaufgabe neu." };
    }
    lastExercise = { ...draft, topicId };
  }

  const lastAnswer =
    "lastAnswer" in body && typeof body.lastAnswer === "string" ? body.lastAnswer.trim().slice(0, 500) : null;
  const requestedTopicId = requestedTopic(body, topics.map((topic) => topic.id));
  if (requestedTopicId === false) return { ok: false, error: "Dieses Thema gehört nicht zu dieser Auswahl." };

  if (lastExercise && !lastAnswer && !requestedTopicId) return { ok: false, error: "Die Antwort fehlt." };

  return {
    ok: true,
    value: {
      selection: { bundesland, schoolType, grade, subject },
      bias,
      homework,
      material,
      topics,
      skillState: skillState.length > 0 ? skillState : blankSkills(topics.map((topic) => topic.id)),
      misses,
      lastExercise,
      lastAnswer,
      recentPrompts,
      requestedTopicId,
    },
  };
}

function requestedTopic(body: object, topicIds: string[]): string | null | false {
  if (!("requestedTopicId" in body) || typeof body.requestedTopicId !== "string") return null;
  const topicId = body.requestedTopicId.trim();
  if (!topicId) return null;
  return topicIds.includes(topicId) ? topicId : false;
}
