import { numbersEquivalent } from "@/lib/grade";
import type { ExerciseType, GeminiLogEntry } from "@/lib/types";

const EXERCISE_SCHEMA = {
  type: "OBJECT",
  properties: {
    prompt: { type: "STRING" },
    type: { type: "STRING", enum: ["mc", "short", "number"] },
    choices: { type: "ARRAY", items: { type: "STRING" } },
    solution: { type: "STRING" },
  },
  required: ["prompt", "type", "choices", "solution"],
};

export const FIRST_SCHEMA = {
  type: "OBJECT",
  properties: {
    topicId: { type: "STRING" },
    prompt: { type: "STRING" },
    type: { type: "STRING", enum: ["mc", "short", "number"] },
    choices: { type: "ARRAY", items: { type: "STRING" } },
    solution: { type: "STRING" },
    adaptationReason: { type: "STRING" },
  },
  required: ["topicId", "prompt", "type", "choices", "solution", "adaptationReason"],
};

export const HINT_SCHEMA = {
  type: "OBJECT",
  properties: {
    hint: { type: "STRING" },
  },
  required: ["hint"],
};

export const SAME_SCHEMA = {
  type: "OBJECT",
  properties: {
    same: { type: "BOOLEAN" },
  },
  required: ["same"],
};

export const TASK_SCHEMA = {
  type: "OBJECT",
  properties: {
    ...EXERCISE_SCHEMA.properties,
    adaptationReason: { type: "STRING" },
  },
  required: [...EXERCISE_SCHEMA.required, "adaptationReason"],
};

export class GeminiRequestError extends Error {
  status: number;
  logs: GeminiLogEntry[];

  constructor(status: number, message: string, logs: GeminiLogEntry[] = []) {
    super(message);
    this.status = status;
    this.logs = logs;
  }
}

const FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

export function geminiApiKey(): string {
  return process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.GEMINI_API_KEY || "";
}

function modelUnavailable(status: number): boolean {
  return status === 404 || status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export function germanGeminiError(status: number, body: unknown): string {
  const blob = JSON.stringify(body ?? "").toLowerCase();
  if (status === 429 || blob.includes("resource_exhausted") || blob.includes("quota")) {
    return "Das kostenlose Limit bei Gemini ist erreicht. Warte einen Moment oder prüfe das Kontingent in Google AI Studio. Jede Aufgabe verbraucht eine Anfrage.";
  }
  if (status === 503 || blob.includes("high demand") || blob.includes("unavailable")) {
    return "Gemini ist gerade überlastet. Warte einen Moment und versuch es noch einmal.";
  }
  if (status === 404 || blob.includes("not_found") || blob.includes("is not found")) {
    return "Keines der Modelle hat geantwortet. Der Betreiber kann GEMINI_MODEL prüfen.";
  }
  if (status === 401 || status === 403 || blob.includes("api key") || blob.includes("api_key")) {
    return "Der Gemini-Schlüssel wurde abgelehnt.";
  }
  return "Die Verbindung zu Gemini ist gerade nicht gelungen. Versuch es noch einmal.";
}

export async function generateJson(input: {
  apiKey: string;
  prompt: string;
  schema: object;
  action: string;
  logs: GeminiLogEntry[];
  maxOutputTokens?: number;
}): Promise<unknown> {
  const primary = process.env.NEXT_PUBLIC_GEMINI_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const models = [primary, ...FALLBACK_MODELS.filter((model) => model !== primary)];
  const plan = [
    { model: models[0], waitMs: 0 },
    { model: models[0], waitMs: 600 },
    ...models.slice(1).map((model) => ({ model, waitMs: 300 })),
  ];
  let lastError = new GeminiRequestError(503, germanGeminiError(503, null), input.logs);

  for (const [index, step] of plan.entries()) {
    if (index > 0) {
      if (!modelUnavailable(lastError.status)) break;
      if (step.waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, step.waitMs));
      }
    }
    try {
      return await callOnce(input, step.model, step.model !== primary);
    } catch (error) {
      if (!(error instanceof GeminiRequestError)) throw error;
      lastError = error;
      if (!modelUnavailable(error.status)) throw error;
    }
  }
  throw lastError;
}

async function callOnce(
  input: {
    apiKey: string;
    prompt: string;
    schema: object;
    action: string;
    logs: GeminiLogEntry[];
    maxOutputTokens?: number;
  },
  model: string,
  replacement: boolean,
): Promise<unknown> {
  const started = Date.now();
  const generationConfig: Record<string, unknown> = {
    temperature: 0.4,
    maxOutputTokens: input.maxOutputTokens ?? 700,
    responseMimeType: "application/json",
    responseSchema: input.schema,
  };

  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": input.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: input.prompt }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    const note = error instanceof Error && error.name === "TimeoutError" ? "Zeitlimit von 20 Sekunden." : "Netzwerkfehler.";
    input.logs.push(entry(input, model, Date.now() - started, 0, false, note));
    throw new GeminiRequestError(504, "Gemini hat zu lange gebraucht. Versuch es noch einmal.", input.logs);
  }

  const payload = (await response.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    error?: { message?: string };
  } | null;
  const usage = payload?.usageMetadata;
  const ms = Date.now() - started;

  if (!response.ok) {
    const apiNote = payload?.error?.message?.slice(0, 220) ?? "";
    const note = apiNote || germanGeminiError(response.status, payload);
    input.logs.push(entry(input, model, ms, response.status, false, note, usage));
    throw new GeminiRequestError(response.status, germanGeminiError(response.status, payload), input.logs);
  }

  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  const parsed = parseModelJson(text);
  if (parsed === null) {
    input.logs.push(entry(input, model, ms, 200, false, "Antwort kam an, war aber kein lesbares JSON.", usage));
    throw new GeminiRequestError(502, "Gemini hat keine lesbare Aufgabe geliefert. Versuch es noch einmal.", input.logs);
  }
  input.logs.push(
    entry(
      input,
      model,
      ms,
      200,
      true,
      replacement ? "Ersatzmodell. Das vorherige Modell hat nicht geantwortet." : "Antwort ist da.",
      usage,
    ),
  );
  return parsed;
}

function entry(
  input: { action: string; prompt: string },
  model: string,
  ms: number,
  status: number,
  ok: boolean,
  note: string,
  usage?: { promptTokenCount?: number; candidatesTokenCount?: number },
): GeminiLogEntry {
  return {
    at: new Date().toISOString(),
    action: input.action,
    model,
    ms,
    status,
    ok,
    promptChars: input.prompt.length,
    tokensIn: usage?.promptTokenCount ?? null,
    tokensOut: usage?.candidatesTokenCount ?? null,
    note,
  };
}

export function parseModelJson(text: string): unknown | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

function tidy(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.“”"„'`]/g, "")
    .replace(/[?!.,;:]+$/g, "")
    .replace(/\s+/g, " ");
}

function uniqueChoices(raw: unknown[]): string[] {
  const choices: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const choice = item.trim();
    if (!choice || choices.some((existing) => tidy(existing) === tidy(choice))) continue;
    choices.push(choice);
    if (choices.length === 4) break;
  }
  return choices;
}

function matchingChoice(choices: string[], solution: string): string | null {
  const exact = choices.find((choice) => tidy(choice) === tidy(solution));
  if (exact) return exact;
  const numeric = choices.filter((choice) => numbersEquivalent(choice, solution) === true);
  return numeric.length === 1 ? numeric[0] : null;
}

export function exerciseDraftNote(value: unknown): string {
  if (!value || typeof value !== "object") return "Die Antwort war kein Aufgabenobjekt.";
  const prompt = "prompt" in value && typeof value.prompt === "string" ? value.prompt.trim() : "";
  const solution = "solution" in value && typeof value.solution === "string" ? value.solution.trim() : "";
  const type = "type" in value ? value.type : "";
  const choices = uniqueChoices("choices" in value && Array.isArray(value.choices) ? value.choices : []);
  if (prompt.length < 8) return "Der Aufgabentext war zu kurz.";
  if (!solution) return "Es fehlte die Lösung.";
  if ((type === "mc" || choices.length >= 3) && choices.length < 3) return "Es waren zu wenige Wahlmöglichkeiten.";
  if ((type === "mc" || choices.length >= 3) && !matchingChoice(choices, solution)) {
    return "Die Lösung passte zu keiner Wahlmöglichkeit.";
  }
  return "Die Aufgabe ließ sich nicht verwenden.";
}

export function asExerciseDraft(
  value: unknown,
): { prompt: string; type: ExerciseType; choices: string[]; solution: string } | null {
  if (!value || typeof value !== "object") return null;
  const prompt = "prompt" in value && typeof value.prompt === "string" ? value.prompt.trim() : "";
  const rawType = "type" in value ? value.type : "";
  const choices = uniqueChoices("choices" in value && Array.isArray(value.choices) ? value.choices : []);
  let solution = "solution" in value && typeof value.solution === "string" ? value.solution.trim() : "";
  if (prompt.length < 8 || prompt.length > 900) return null;
  if (!solution || solution.length > 200) return null;
  const type: ExerciseType | "" =
    rawType === "mc" || rawType === "short" || rawType === "number"
      ? rawType
      : choices.length >= 3
        ? "mc"
        : numbersEquivalent(solution, solution) === true
          ? "number"
          : "";
  if (!type) return null;
  if (type === "mc") {
    const match = matchingChoice(choices, solution);
    if (choices.length < 3 || !match) return null;
    solution = match;
  } else if (type === "number" && numbersEquivalent(solution, solution) !== true) {
    return null;
  }
  return { prompt, type, choices: type === "mc" ? choices : [], solution };
}

export function cleanSentence(value: unknown, solution: string, fallback: string): string {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (!text) return fallback;
  if (leaksSolution(text, solution)) return fallback;
  return text.slice(0, 280);
}

export function leaksSolution(text: string, solution: string): boolean {
  const needle = solution.trim().toLowerCase();
  if (needle.length < 3) return false;
  return text.toLowerCase().includes(needle);
}

export function parseNumber(value: string): number | null {
  const cleaned = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function numbersMatch(answer: string, solution: string): boolean | null {
  const given = parseNumber(answer);
  const expected = parseNumber(solution);
  if (given === null || expected === null) return null;
  const tolerance = 1e-6 * Math.max(1, Math.abs(expected));
  return Math.abs(given - expected) <= tolerance;
}

export function choiceMatches(answer: string, solution: string, choices: string[]): boolean | null {
  const expected = solution.trim().toLowerCase();
  if (!expected || !choices.some((choice) => choice.trim().toLowerCase() === expected)) return null;
  return answer.trim().toLowerCase() === expected;
}
