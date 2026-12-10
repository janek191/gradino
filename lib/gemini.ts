import type { ExerciseType } from "@/lib/types";

const EXERCISE_SCHEMA = {
  type: "OBJECT",
  properties: {
    prompt: { type: "STRING" },
    type: { type: "STRING", enum: ["mc", "short", "number"] },
    choices: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["prompt", "type", "choices"],
};

export const FIRST_SCHEMA = {
  type: "OBJECT",
  properties: {
    topicId: { type: "STRING" },
    prompt: { type: "STRING" },
    type: { type: "STRING", enum: ["mc", "short", "number"] },
    choices: { type: "ARRAY", items: { type: "STRING" } },
    adaptationReason: { type: "STRING" },
  },
  required: ["topicId", "prompt", "type", "choices", "adaptationReason"],
};

export const NEXT_SCHEMA = {
  type: "OBJECT",
  properties: {
    correct: { type: "BOOLEAN" },
    commentIfCorrect: { type: "STRING" },
    commentIfWrong: { type: "STRING" },
    solution: { type: "STRING" },
    whenCorrect: EXERCISE_SCHEMA,
    whenWrong: EXERCISE_SCHEMA,
    reasonIfCorrect: { type: "STRING" },
    reasonIfWrong: { type: "STRING" },
  },
  required: [
    "correct",
    "commentIfCorrect",
    "commentIfWrong",
    "solution",
    "whenCorrect",
    "whenWrong",
    "reasonIfCorrect",
    "reasonIfWrong",
  ],
};

export class GeminiRequestError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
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
    return "Das Modell ist unter diesem Namen nicht erreichbar. In .env.local kann GEMINI_MODEL geändert werden.";
  }
  if (status === 401 || status === 403 || blob.includes("api key") || blob.includes("api_key")) {
    return "Der Gemini-Schlüssel wurde abgelehnt. Prüfe GEMINI_API_KEY in .env.local.";
  }
  return "Die Verbindung zu Gemini ist gerade nicht gelungen. Versuch es noch einmal.";
}

export async function generateJson(model: string, apiKey: string, prompt: string, schema: object): Promise<unknown> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.6,
          responseMimeType: "application/json",
          responseSchema: schema,
        },
      }),
      signal: AbortSignal.timeout(45_000),
    },
  );

  const payload = (await response.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    error?: unknown;
  } | null;

  if (!response.ok) {
    console.error("Gemini HTTP", response.status);
    throw new GeminiRequestError(response.status, germanGeminiError(response.status, payload));
  }

  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  const parsed = parseModelJson(text);
  if (parsed === null) {
    throw new GeminiRequestError(502, "Gemini hat keine lesbare Aufgabe geliefert. Versuch es noch einmal.");
  }
  return parsed;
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

export function asExerciseDraft(value: unknown): { prompt: string; type: ExerciseType; choices: string[] } | null {
  if (!value || typeof value !== "object") return null;
  const prompt = "prompt" in value && typeof value.prompt === "string" ? value.prompt.trim() : "";
  const type = "type" in value ? value.type : "";
  const rawChoices = "choices" in value && Array.isArray(value.choices) ? value.choices : [];
  if (prompt.length < 8 || prompt.length > 900) return null;
  if (type !== "mc" && type !== "short" && type !== "number") return null;
  const choices = rawChoices
    .filter((choice): choice is string => typeof choice === "string")
    .map((choice) => choice.trim())
    .filter(Boolean)
    .slice(0, 4);
  if (type === "mc" && (choices.length < 3 || new Set(choices).size !== choices.length)) return null;
  return { prompt, type, choices: type === "mc" ? choices : [] };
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
