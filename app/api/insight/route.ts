import { NextResponse } from "next/server";
import { isSchoolType, isState, isSubject, topicsFor } from "@/data/curricula";
import { GeminiRequestError, generateJson } from "@/lib/gemini";
import { insightLines } from "@/lib/insight";
import { insightPrompt } from "@/lib/prompt";
import type { Attempt, GeminiLogEntry, Insight, Selection } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INSIGHT_SCHEMA = {
  type: "OBJECT",
  properties: {
    strengths: { type: "STRING" },
    weaknesses: { type: "STRING" },
    pace: { type: "STRING" },
  },
  required: ["strengths", "weaknesses", "pace"],
};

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

  const parsed = parseInsight(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const labels = new Map(parsed.topics.map((topic) => [topic.id, topic.label]));
  const logs: GeminiLogEntry[] = [];
  try {
    const raw = await generateJson({
      apiKey,
      prompt: insightPrompt({
        grade: parsed.selection.grade,
        subject: parsed.selection.subject,
        lines: insightLines(parsed.attempts, labels),
      }),
      schema: INSIGHT_SCHEMA,
      action: "Lernbild",
      logs,
      maxOutputTokens: 220,
    });
    const insight = asInsight(raw);
    if (!insight) {
      return NextResponse.json({ error: "Gemini hat keine lesbare Einschätzung geliefert.", logs }, { status: 502 });
    }
    return NextResponse.json({ insight, logs });
  } catch (error) {
    const message = error instanceof GeminiRequestError ? error.message : "Die Einschätzung ist gerade nicht gelungen.";
    const carried = error instanceof GeminiRequestError ? error.logs : logs;
    return NextResponse.json({ error: message, logs: carried }, { status: 502 });
  }
}

function asInsight(value: unknown): Insight | null {
  if (!value || typeof value !== "object") return null;
  const strengths = sentence("strengths" in value ? value.strengths : "");
  const weaknesses = sentence("weaknesses" in value ? value.weaknesses : "");
  const pace = sentence("pace" in value ? value.pace : "");
  if (!strengths || !weaknesses || !pace) return null;
  return { strengths, weaknesses, pace };
}

function sentence(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < 8 || text.length > 360) return "";
  return text;
}

function parseInsight(body: unknown):
  | { ok: true; selection: Selection; topics: ReturnType<typeof topicsFor>; attempts: Attempt[] }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Die Anfrage ist unvollständig." };
  const selection = "selection" in body ? body.selection : null;
  if (!selection || typeof selection !== "object") return { ok: false, error: "Die Auswahl fehlt." };
  const bundesland = "bundesland" in selection ? selection.bundesland : "";
  const schoolType = "schoolType" in selection ? selection.schoolType : "";
  const grade = "grade" in selection ? selection.grade : 0;
  const subject = "subject" in selection ? selection.subject : "";
  if (!isState(bundesland) || !isSchoolType(schoolType) || !isSubject(subject)) {
    return { ok: false, error: "Die Auswahl ist ungültig." };
  }
  if (typeof grade !== "number" || grade < 1 || grade > 10) {
    return { ok: false, error: "Die Klassenstufe fehlt." };
  }
  const topics = topicsFor(subject, grade);
  const allowed = new Set(topics.map((topic) => topic.id));
  const rawAttempts = "attempts" in body && Array.isArray(body.attempts) ? body.attempts : [];
  const attempts: Attempt[] = [];
  for (const row of rawAttempts.slice(0, 30)) {
    if (!row || typeof row !== "object") continue;
    const topicId = "topicId" in row && typeof row.topicId === "string" ? row.topicId : "";
    const seconds = "seconds" in row && typeof row.seconds === "number" ? row.seconds : 0;
    const tries = "tries" in row && typeof row.tries === "number" ? row.tries : 0;
    const correct = "correct" in row && row.correct === true;
    if (!allowed.has(topicId) || !Number.isFinite(seconds) || !Number.isFinite(tries)) continue;
    attempts.push({
      topicId,
      correct,
      seconds: Math.max(1, Math.min(600, Math.round(seconds))),
      tries: Math.max(1, Math.min(2, Math.round(tries))),
    });
  }
  if (attempts.length === 0) return { ok: false, error: "Noch keine abgeschlossene Aufgabe." };
  return {
    ok: true,
    selection: { bundesland, schoolType, grade, subject },
    topics,
    attempts,
  };
}
