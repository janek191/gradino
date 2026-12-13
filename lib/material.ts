import {
  GeminiRequestError,
  geminiApiKey,
  germanGeminiError,
  parseModelJson,
} from "@/lib/gemini";
import type { GeminiLogEntry } from "@/lib/types";

const MAX_BYTES = 8 * 1024 * 1024;

const FILE_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
  },
  required: ["summary"],
};

const ALLOWED = new Map<string, string>([
  ["application/pdf", "application/pdf"],
  ["image/png", "image/png"],
  ["image/jpeg", "image/jpeg"],
  ["image/webp", "image/webp"],
  ["text/plain", "text/plain"],
]);

export function fileMime(file: File): string | null {
  const fromType = ALLOWED.get(file.type);
  if (fromType) return fromType;
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".txt")) return "text/plain";
  return null;
}

export async function readTeacherFile(file: File): Promise<{ summary: string; logs: GeminiLogEntry[] }> {
  const logs: GeminiLogEntry[] = [];
  const mime = fileMime(file);
  if (!mime) {
    throw new GeminiRequestError(400, "Diese Dateiart geht nicht. Nimm PDF, PNG, JPG, WEBP oder TXT.", logs);
  }
  if (file.size > MAX_BYTES) {
    throw new GeminiRequestError(400, "Die Datei ist größer als 8 MB.", logs);
  }
  const apiKey = geminiApiKey();
  if (!apiKey) throw new GeminiRequestError(401, germanGeminiError(401, null), logs);

  const uploaded = await uploadFile(apiKey, file, mime, logs);
  const summary = await summarizeFile(apiKey, uploaded.uri, uploaded.mime, file.name, logs);
  return { summary, logs };
}

async function uploadFile(
  apiKey: string,
  file: File,
  mime: string,
  logs: GeminiLogEntry[],
): Promise<{ uri: string; mime: string }> {
  const started = Date.now();
  let start: Response;
  try {
    start = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(file.size),
        "X-Goog-Upload-Header-Content-Type": mime,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: file.name.slice(0, 80) } }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new GeminiRequestError(504, "Die Datei kam nicht bei Gemini an. Versuch es noch einmal.", logs);
  }
  if (!start.ok) {
    const payload = await start.json().catch(() => null);
    logs.push(log("Datei hochladen", start.status, false, germanGeminiError(start.status, payload), Date.now() - started));
    throw new GeminiRequestError(start.status, germanGeminiError(start.status, payload), logs);
  }
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!uploadUrl) {
    throw new GeminiRequestError(502, "Gemini hat keine Upload-Adresse geliefert.", logs);
  }

  let uploaded: Response;
  try {
    uploaded = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Content-Length": String(file.size),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
      },
      body: file,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new GeminiRequestError(504, "Die Datei kam nicht bei Gemini an. Versuch es noch einmal.", logs);
  }
  const payload = (await uploaded.json().catch(() => null)) as {
    file?: { uri?: string; mimeType?: string };
  } | null;
  const uri = payload?.file?.uri;
  if (!uploaded.ok || !uri) {
    logs.push(log("Datei hochladen", uploaded.status, false, "Upload ohne Datei-Adresse.", Date.now() - started));
    throw new GeminiRequestError(uploaded.status || 502, "Gemini hat die Datei nicht angenommen.", logs);
  }
  logs.push(log("Datei hochladen", uploaded.status, true, file.name, Date.now() - started));
  return { uri, mime: payload?.file?.mimeType || mime };
}

async function summarizeFile(
  apiKey: string,
  uri: string,
  mime: string,
  name: string,
  logs: GeminiLogEntry[],
): Promise<string> {
  const model = process.env.NEXT_PUBLIC_GEMINI_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const started = Date.now();
  const prompt = [
    "Lies diese Datei einer Lehrkraft für die nächste individuelle Hausaufgabe.",
    "Fasse auf Deutsch in höchstens 120 Wörtern zusammen: Themen, Aufgabenart, Niveau und Priorität.",
    "Nenne keine Schülernamen und keine Schülerantworten.",
    "Wenn die Datei keine Aufgaben oder keinen Lehrstoff enthält, sag das in einem Satz.",
    `Dateiname: ${name}`,
  ].join("\n");
  let response: Response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ file_data: { mime_type: mime, file_uri: uri } }, { text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 500,
          responseMimeType: "application/json",
          responseSchema: FILE_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(40_000),
    });
  } catch {
    throw new GeminiRequestError(504, "Gemini hat die Datei zu lange gelesen. Versuch es noch einmal.", logs);
  }
  const payload = (await response.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    error?: { message?: string };
  } | null;
  if (!response.ok) {
    logs.push(log("Datei lesen", response.status, false, germanGeminiError(response.status, payload), Date.now() - started));
    throw new GeminiRequestError(response.status, germanGeminiError(response.status, payload), logs);
  }
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  const parsed = parseModelJson(text);
  const summary =
    parsed && typeof parsed === "object" && "summary" in parsed && typeof parsed.summary === "string"
      ? parsed.summary.trim()
      : "";
  if (!summary) {
    logs.push(log("Datei lesen", 200, false, "Keine lesbare Zusammenfassung.", Date.now() - started));
    throw new GeminiRequestError(502, "Gemini hat die Datei nicht lesbar zusammengefasst.", logs);
  }
  logs.push(log("Datei lesen", 200, true, name, Date.now() - started));
  return summary.slice(0, 1200);
}

function log(action: string, status: number, ok: boolean, note: string, ms: number): GeminiLogEntry {
  return {
    at: new Date().toISOString(),
    action,
    model: process.env.NEXT_PUBLIC_GEMINI_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    ms,
    status,
    ok,
    promptChars: 0,
    tokensIn: null,
    tokensOut: null,
    note: note.slice(0, 220),
  };
}
