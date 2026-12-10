import type { ExerciseType } from "@/lib/types";

export type GradeResult = boolean | null;

function close(left: number, right: number): boolean {
  const tolerance = 1e-4 * Math.max(1, Math.abs(left), Math.abs(right));
  return Math.abs(left - right) <= tolerance;
}

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[.“”"„'`]/g, "")
    .replace(/[?!.,;:]+$/g, "")
    .replace(/\s+/g, " ");
}

function numericForms(raw: string): number[] {
  const forms = new Set<number>();
  const source = raw.trim().toLowerCase();
  const pieces = [source];
  const fraction = source.match(/-?\d+\s*\/\s*-?\d+/);
  if (fraction) pieces.push(fraction[0]);
  const percent = source.match(/-?\d+(?:[.,]\d+)?\s*(?:%|prozent)/);
  if (percent) pieces.push(percent[0]);
  const plain = source.match(/-?\d+(?:[.,]\d+)?/);
  if (plain) pieces.push(plain[0]);

  for (const piece of pieces) {
    const parsed = parsePiece(piece);
    if (parsed === null) continue;
    forms.add(parsed.value);
    if (parsed.percent) {
      forms.add(parsed.value / 100);
      forms.add(parsed.value);
    }
  }
  return [...forms];
}

function parsePiece(piece: string): { value: number; percent: boolean } | null {
  let text = piece.trim().toLowerCase().replace(/\s+/g, "");
  text = text.replace(/^(=|ca\.?|etwa|ungefähr|ungefaehr)/, "");
  const percent = text.includes("%") || text.includes("prozent");
  text = text.replace(/%|prozent|euro|eur|€|cm|mm|km|kg|mg|ml|stück|stueck|m|g|l/g, "");
  const fraction = text.match(/^(-?\d+)\/(-?\d+)$/);
  if (fraction) {
    const denominator = Number(fraction[2]);
    if (denominator === 0) return null;
    return { value: Number(fraction[1]) / denominator, percent };
  }
  text = text.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? { value, percent } : null;
}

export function numbersEquivalent(answer: string, solution: string): boolean | null {
  const left = numericForms(answer);
  const right = numericForms(solution);
  if (left.length === 0 || right.length === 0) return null;
  return left.some((given) => right.some((expected) => close(given, expected)));
}

function textEquivalent(answer: string, solution: string): boolean {
  const given = normalizeText(answer);
  const expected = normalizeText(solution);
  if (!given || !expected) return false;
  if (given === expected) return true;
  if (expected.length < 5 || given.length < 5) return false;
  return given.includes(expected) || expected.includes(given);
}

export function gradeAnswer(
  answer: string,
  solution: string,
  type: ExerciseType,
  choices: string[],
): GradeResult {
  const given = answer.trim();
  const expected = solution.trim();
  if (!given || !expected) return null;

  if (type === "mc") {
    const selected = choices.find((choice) => normalizeText(choice) === normalizeText(given));
    if (!selected) return false;
    return normalizeText(selected) === normalizeText(expected) || numbersEquivalent(selected, expected) === true;
  }

  if (textEquivalent(given, expected)) return true;

  const numeric = numbersEquivalent(given, expected);
  if (type === "number") {
    if (numeric === true) return true;
    if (numericForms(given).length > 0 && numericForms(expected).length > 0) return false;
    return false;
  }

  if (numeric === true) return true;
  if (numeric === false && numericForms(given).length > 0 && numericForms(expected).length > 0 && !textEquivalent(given, expected)) {
    return false;
  }
  return null;
}

export function revealsSolution(text: string, solution: string): boolean {
  const haystack = text.toLowerCase();
  const needle = solution.trim().toLowerCase();
  if (needle.length >= 3 && haystack.includes(needle)) return true;
  const expected = numericForms(solution);
  if (expected.length === 0) return false;
  const found = numericForms(text);
  return found.some((value) => expected.some((target) => close(value, target)));
}
