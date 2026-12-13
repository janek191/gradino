import { isSchoolType, isState, isSubject, topicsFor } from "@/data/curricula";
import { GeminiRequestError, geminiApiKey, generateJson } from "@/lib/gemini";
import { insightLines } from "@/lib/insight";
import { insightPrompt } from "@/lib/prompt";
import { TurnFailed } from "@/lib/turn";
import type { Attempt, GeminiLogEntry, Insight, Selection } from "@/lib/types";

const INSIGHT_SCHEMA = {
  type: "OBJECT",
  properties: {
    strengths: { type: "STRING" },
    weaknesses: { type: "STRING" },
    pace: { type: "STRING" },
  },
  required: ["strengths", "weaknesses", "pace"],
};

export async function runInsight(selection: Selection, attempts: Attempt[]): Promise<{ insight: Insight; logs: GeminiLogEntry[] }> {
  const apiKey = geminiApiKey();
  if (!apiKey) throw new TurnFailed("The Gemini key is missing in this version of the page.", []);

  const parsed = parseInsight({ selection, attempts });
  if (!parsed.ok) throw new TurnFailed(parsed.error, []);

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
      action: "Learning picture",
      logs,
      maxOutputTokens: 220,
    });
    const insight = asInsight(raw);
    if (!insight) throw new TurnFailed("Gemini did not return a readable learning picture.", logs);
    return { insight, logs };
  } catch (error) {
    if (error instanceof TurnFailed) throw error;
    const message = error instanceof GeminiRequestError ? error.message : "The learning picture did not come through just now.";
    const carried = error instanceof GeminiRequestError ? error.logs : logs;
    throw new TurnFailed(message, carried);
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
  if (!body || typeof body !== "object") return { ok: false, error: "The request is incomplete." };
  const selection = "selection" in body ? body.selection : null;
  if (!selection || typeof selection !== "object") return { ok: false, error: "The selection is missing." };
  const bundesland = "bundesland" in selection ? selection.bundesland : "";
  const schoolType = "schoolType" in selection ? selection.schoolType : "";
  const grade = "grade" in selection ? selection.grade : 0;
  const subject = "subject" in selection ? selection.subject : "";
  if (!isState(bundesland) || !isSchoolType(schoolType) || !isSubject(subject)) {
    return { ok: false, error: "The selection is not valid." };
  }
  if (typeof grade !== "number" || grade < 1 || grade > 10) {
    return { ok: false, error: "The grade is missing." };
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
  if (attempts.length === 0) return { ok: false, error: "No finished task yet." };
  return {
    ok: true,
    selection: { bundesland, schoolType, grade, subject },
    topics,
    attempts,
  };
}
