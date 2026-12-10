import type { Attempt } from "@/lib/types";

export type TopicReading = {
  topicId: string;
  attempts: number;
  correct: number;
  medianSeconds: number;
};

export type SessionReading = {
  topics: TopicReading[];
  strengths: string[];
  weaknesses: string[];
  pace: string;
};

export function readSession(attempts: Attempt[], labels: Map<string, string>): SessionReading {
  const grouped = new Map<string, Attempt[]>();
  for (const attempt of attempts) {
    const bucket = grouped.get(attempt.topicId) ?? [];
    bucket.push(attempt);
    grouped.set(attempt.topicId, bucket);
  }

  const topics = [...grouped.entries()].map(([topicId, rows]) => ({
    topicId,
    attempts: rows.length,
    correct: rows.filter((row) => row.correct).length,
    medianSeconds: median(rows.map((row) => row.seconds)),
  }));

  if (attempts.length === 0) {
    return {
      topics,
      strengths: ["Noch keine klare Stärke. Dafür fehlt eine abgeschlossene Aufgabe."],
      weaknesses: ["Noch keine Schwäche sichtbar. Dafür fehlt eine abgeschlossene Aufgabe."],
      pace: "Noch keine abgeschlossene Aufgabe.",
    };
  }

  const overall = median(attempts.map((attempt) => attempt.seconds));
  const strengths = topics
    .filter((topic) => topic.correct > 0 && topic.correct >= topic.attempts - topic.correct)
    .map((topic) => {
      const label = labels.get(topic.topicId) ?? "einem Thema";
      return `${label}: ${topic.correct} von ${topic.attempts} richtig, im Mittel ${topic.medianSeconds} Sekunden.`;
    });
  const weaknesses = topics
    .filter((topic) => topic.correct < topic.attempts || topic.medianSeconds > overall * 1.5)
    .map((topic) => {
      const label = labels.get(topic.topicId) ?? "einem Thema";
      const wrong = topic.attempts - topic.correct;
      const slow = topic.medianSeconds > overall * 1.5 ? ", auffällig langsam" : "";
      return `${label}: ${wrong} von ${topic.attempts} noch nicht richtig${slow}, im Mittel ${topic.medianSeconds} Sekunden.`;
    });

  const last = attempts[attempts.length - 1];
  const lastLabel = labels.get(last?.topicId ?? "") ?? "der letzten Aufgabe";
  let pace = `Im Mittel ${overall} Sekunden. Die letzte Aufgabe (${lastLabel}) hat ${last?.seconds ?? overall} Sekunden gebraucht.`;
  if (last && attempts.length > 1 && last.seconds > overall * 1.5) {
    pace += " Das war langsamer als der eigene Schnitt.";
  } else if (last && attempts.length > 1 && last.seconds * 1.5 < overall) {
    pace += " Das war schneller als der eigene Schnitt.";
  }

  return {
    topics,
    strengths: strengths.length > 0 ? strengths : ["Noch keine klare Stärke in dieser Runde."],
    weaknesses: weaknesses.length > 0 ? weaknesses : ["Noch keine klare Schwäche in dieser Runde."],
    pace,
  };
}

export function insightLines(attempts: Attempt[], labels: Map<string, string>): string[] {
  const reading = readSession(attempts, labels);
  if (attempts.length === 0) return ["Keine abgeschlossene Aufgabe."];
  return reading.topics.map((topic) => {
    const label = labels.get(topic.topicId) ?? topic.topicId;
    const wrong = topic.attempts - topic.correct;
    const tries = attempts.filter((attempt) => attempt.topicId === topic.topicId);
    const second = tries.filter((attempt) => attempt.tries > 1).length;
    return `- ${label}: ${topic.attempts} Aufgaben, ${topic.correct} richtig, ${wrong} falsch, Median ${topic.medianSeconds} Sekunden, ${second} davon mit zweitem Versuch.`;
  });
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}
