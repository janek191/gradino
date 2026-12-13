import { SUBJECTS, topicsFor, type SubjectId } from "@/data/curricula";
import type { Attempt } from "@/lib/types";

export type Place = "below" | "on" | "above";
export type Rating = "gut" | "durchschnitt" | "schlecht";

export type ScorePoint = {
  at: string;
  score: number;
  topicId: string;
  topicLabel: string;
  rating: Rating;
};

export type SubjectBoard = {
  subject: SubjectId;
  grade: number;
  target: number;
  points: ScorePoint[];
  place: Place | null;
};

const SUBJECT_SHIFT: Record<SubjectId, number> = {
  mathematik: 3,
  deutsch: 0,
  englisch: -2,
  biologie: 1,
};

export function targetFor(grade: number, subject: SubjectId): number {
  return clamp(60 + grade + SUBJECT_SHIFT[subject], 58, 82);
}

export function placeAgainst(score: number, target: number): Place {
  if (score > target + 4) return "above";
  if (score < target - 4) return "below";
  return "on";
}

export function boardsFor(attempts: Attempt[], grade: number): SubjectBoard[] {
  const grouped = new Map<string, Attempt[]>();
  for (const attempt of attempts) {
    const parsed = parseTopic(attempt.topicId);
    if (!parsed) continue;
    const key = `${parsed.subject}-${parsed.grade}`;
    grouped.set(key, [...(grouped.get(key) ?? []), attempt]);
  }

  const rows: SubjectBoard[] = SUBJECTS.map((subject) =>
    board(subject.id, grade, grouped.get(`${subject.id}-${grade}`) ?? []),
  );
  grouped.forEach((list, key) => {
    if (rows.some((row) => `${row.subject}-${row.grade}` === key)) return;
    const parsed = parseTopic(list[0]?.topicId ?? "");
    if (!parsed) return;
    rows.push(board(parsed.subject, parsed.grade, list));
  });
  return rows;
}

function board(subject: SubjectId, grade: number, attempts: Attempt[]): SubjectBoard {
  const target = targetFor(grade, subject);
  const points = scorePath(attempts, subject, grade);
  const latest = points[points.length - 1];
  return {
    subject,
    grade,
    target,
    points,
    place: latest ? placeAgainst(latest.score, target) : null,
  };
}

function scorePath(attempts: Attempt[], subject: SubjectId, grade: number): ScorePoint[] {
  let score = 50;
  const pace = grade <= 2 ? 20 : grade <= 4 ? 30 : grade <= 7 ? 40 : 50;
  const labels = new Map(topicsFor(subject, grade).map((topic) => [topic.id, topic.label]));
  return attempts.map((attempt, index) => {
    let delta = attempt.correct ? (attempt.tries <= 1 ? 14 : 6) : -12;
    const slow = attempt.seconds > pace * 1.5;
    if (slow) delta -= 4;
    else if (attempt.correct && attempt.seconds <= pace * 0.6) delta += 3;
    score = clamp(score + delta, 8, 98);
    return {
      at: attempt.at ?? syntheticTime(index, attempts.length),
      score,
      topicId: attempt.topicId,
      topicLabel: labels.get(attempt.topicId) ?? "Topic",
      rating: rate(attempt, slow),
    };
  });
}

function rate(attempt: Attempt, slow: boolean): Rating {
  if (!attempt.correct) return "schlecht";
  if (attempt.tries > 1 || slow) return "durchschnitt";
  return "gut";
}

function syntheticTime(index: number, total: number): string {
  const end = Date.now();
  return new Date(end - (total - 1 - index) * 120_000).toISOString();
}

function parseTopic(topicId: string): { subject: SubjectId; grade: number } | null {
  const match = /^(mathematik|deutsch|englisch|biologie)-(\d+)-/.exec(topicId);
  if (!match) return null;
  const grade = Number(match[2]);
  if (grade < 1 || grade > 10) return null;
  return { subject: match[1] as SubjectId, grade };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
