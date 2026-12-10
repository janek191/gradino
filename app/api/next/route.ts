import { NextResponse } from "next/server";
import { isSchoolType, isState, isSubject, topicsFor, type Topic } from "@/data/curricula";
import {
  FIRST_SCHEMA,
  GeminiRequestError,
  NEXT_SCHEMA,
  asExerciseDraft,
  choiceMatches,
  cleanSentence,
  generateJson,
  numbersMatch,
} from "@/lib/gemini";
import {
  blankSkills,
  fallbackReason,
  normalizeSkills,
  openingDirective,
  previewBranches,
  type Directive,
} from "@/lib/pedagogy";
import { firstPrompt, nextPrompt } from "@/lib/prompt";
import type { Exercise, Selection, TurnResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Der API-Schlüssel fehlt in .env.local." }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Die Anfrage ist unleserlich." }, { status: 400 });
  }

  const parsed = parseBody(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const turn = parsed.value.lastExercise
      ? await answerTurn(apiKey, parsed.value)
      : await openingTurn(apiKey, parsed.value);
    return NextResponse.json(turn);
  } catch (error) {
    const message =
      error instanceof GeminiRequestError
        ? error.message
        : error instanceof Error && error.name === "TimeoutError"
          ? "Gemini hat zu lange gebraucht. Versuch es noch einmal."
          : "Die Verbindung zu Gemini ist gerade nicht gelungen. Versuch es noch einmal.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

type Parsed = {
  selection: Selection;
  bias: string;
  topics: Topic[];
  skillState: ReturnType<typeof normalizeSkills>;
  lastExercise: { topicId: string; prompt: string; type: "mc" | "short" | "number"; choices: string[] } | null;
  lastAnswer: string | null;
  recentPrompts: string[];
};

async function openingTurn(apiKey: string, input: Parsed): Promise<TurnResponse> {
  const lockedTopicId = input.bias.trim() ? null : input.topics[0]?.id ?? null;
  const prompt = firstPrompt({
    state: input.selection.bundesland,
    school: input.selection.schoolType,
    grade: input.selection.grade,
    subject: input.selection.subject,
    bias: input.bias,
    topics: input.topics,
    lockedTopicId,
  });

  return attemptTwice(async () => {
    const raw = await generateJson(MODEL, apiKey, prompt, FIRST_SCHEMA);
    const draft = asExerciseDraft(raw);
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
      exercise: toExercise(draft, directive, input.selection.grade),
    };
  });
}

async function answerTurn(apiKey: string, input: Parsed): Promise<TurnResponse> {
  const last = input.lastExercise;
  const answer = input.lastAnswer ?? "";
  if (!last || !answer.trim()) {
    throw new GeminiRequestError(400, "Die Antwort fehlt.");
  }

  const labels = new Map(input.topics.map((topic) => [topic.id, topic.label]));
  const branches = previewBranches(input.skillState, input.topics.map((topic) => topic.id), last.topicId, input.bias, labels);
  const prompt = nextPrompt({
    state: input.selection.bundesland,
    school: input.selection.schoolType,
    grade: input.selection.grade,
    subject: input.selection.subject,
    bias: input.bias,
    topics: input.topics,
    recentPrompts: input.recentPrompts,
    lastPrompt: last.prompt,
    lastType: last.type,
    lastChoices: last.choices,
    lastAnswer: answer,
    ifCorrect: {
      directive: branches.ifCorrect.directive,
      topicLabel: labels.get(branches.ifCorrect.directive.topicId) ?? "",
    },
    ifWrong: {
      directive: branches.ifWrong.directive,
      topicLabel: labels.get(branches.ifWrong.directive.topicId) ?? "",
    },
  });

  return attemptTwice(async () => {
    const raw = await generateJson(MODEL, apiKey, prompt, NEXT_SCHEMA);
    if (!raw || typeof raw !== "object") return null;

    const solution = "solution" in raw && typeof raw.solution === "string" ? raw.solution : "";
    let correct = "correct" in raw && raw.correct === true;
    const modelCorrect = correct;
    const numeric = last.type === "number" ? numbersMatch(answer, solution) : null;
    const choice = last.type === "mc" ? choiceMatches(answer, solution, last.choices) : null;
    if (numeric !== null) correct = numeric;
    if (choice !== null) correct = choice;

    const branch = correct ? branches.ifCorrect : branches.ifWrong;
    const draft = asExerciseDraft(
      correct && "whenCorrect" in raw ? raw.whenCorrect : "whenWrong" in raw ? raw.whenWrong : null,
    );
    if (!draft || repeats(draft.prompt, input.recentPrompts)) return null;

    const overridden = numeric !== null ? numeric !== modelCorrect : choice !== null ? choice !== modelCorrect : false;
  const modelComment = correct
    ? "commentIfCorrect" in raw
      ? raw.commentIfCorrect
      : ""
    : "commentIfWrong" in raw
      ? raw.commentIfWrong
      : "";
  const safeComment = correct
    ? "Das passt."
    : "Das passt so nicht. Die nächste Aufgabe hilft dir weiter.";
  const comment = cleanSentence(overridden ? safeComment : modelComment, solution, safeComment);
  const modelReason = correct
    ? "reasonIfCorrect" in raw
      ? raw.reasonIfCorrect
      : ""
    : "reasonIfWrong" in raw
      ? raw.reasonIfWrong
      : "";
  const topicLabel = labels.get(branch.directive.topicId) ?? "dem Thema";
  const adaptationReason = cleanSentence(
    modelReason,
    solution,
    fallbackReason(topicLabel, branch.directive.helpLevel, correct, branch.directive.movedOn),
  );

    return {
      feedback: { correct, comment },
      skillState: branch.skills,
      adaptationReason,
      exercise: toExercise(draft, branch.directive, input.selection.grade),
    };
  });
}

function toExercise(
  draft: { prompt: string; type: Exercise["type"]; choices: string[] },
  directive: Directive,
  grade: number,
): Exercise {
  return {
    topicId: directive.topicId,
    prompt: draft.prompt,
    type: draft.type,
    choices: draft.choices,
    helpLevel: directive.helpLevel,
    register: `klasse-${grade}`,
  };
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
      const retryable = error instanceof GeminiRequestError && (error.status === 502 || error.status === 503);
      if (!retryable) throw error;
      if (error.status === 503 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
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
  const bias = "bias" in body && typeof body.bias === "string" ? body.bias.trim().slice(0, 600) : "";
  const skillState = normalizeSkills(
    topics.map((topic) => topic.id),
    "skillState" in body ? body.skillState : [],
  );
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
    if (!draft || !topics.some((topic) => topic.id === topicId)) {
      return { ok: false, error: "Die letzte Aufgabe ist unvollständig." };
    }
    lastExercise = { ...draft, topicId };
  }

  const lastAnswer =
    "lastAnswer" in body && typeof body.lastAnswer === "string" ? body.lastAnswer.trim().slice(0, 500) : null;

  if (lastExercise && !lastAnswer) return { ok: false, error: "Die Antwort fehlt." };

  return {
    ok: true,
    value: {
      selection: { bundesland, schoolType, grade, subject },
      bias,
      topics,
      skillState: skillState.length > 0 ? skillState : blankSkills(topics.map((topic) => topic.id)),
      lastExercise,
      lastAnswer,
      recentPrompts,
    },
  };
}
