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
      strengths: ["No clear strength yet. That needs one finished task."],
      weaknesses: ["No weakness visible yet. That needs one finished task."],
      pace: "No finished task yet.",
    };
  }

  const overall = median(attempts.map((attempt) => attempt.seconds));
  const strengths = topics
    .filter((topic) => topic.correct > 0 && topic.correct >= topic.attempts - topic.correct)
    .map((topic) => {
      const label = labels.get(topic.topicId) ?? "a topic";
      return `${label}: ${topic.correct} of ${topic.attempts} correct, about ${topic.medianSeconds} seconds.`;
    });
  const weaknesses = topics
    .filter((topic) => topic.correct < topic.attempts || topic.medianSeconds > overall * 1.5)
    .map((topic) => {
      const label = labels.get(topic.topicId) ?? "a topic";
      const wrong = topic.attempts - topic.correct;
      const slow = topic.medianSeconds > overall * 1.5 ? ", noticeably slow" : "";
      return `${label}: ${wrong} of ${topic.attempts} not correct yet${slow}, about ${topic.medianSeconds} seconds.`;
    });

  const last = attempts[attempts.length - 1];
  const lastLabel = labels.get(last?.topicId ?? "") ?? "the last task";
  let pace = `About ${overall} seconds on average. The last task (${lastLabel}) took ${last?.seconds ?? overall} seconds.`;
  if (last && attempts.length > 1 && last.seconds > overall * 1.5) {
    pace += " That was slower than this student’s own average.";
  } else if (last && attempts.length > 1 && last.seconds * 1.5 < overall) {
    pace += " That was faster than this student’s own average.";
  }

  return {
    topics,
    strengths: strengths.length > 0 ? strengths : ["No clear strength in this round yet."],
    weaknesses: weaknesses.length > 0 ? weaknesses : ["No clear weakness in this round yet."],
    pace,
  };
}

export function insightLines(attempts: Attempt[], labels: Map<string, string>): string[] {
  const reading = readSession(attempts, labels);
  if (attempts.length === 0) return ["No finished task."];
  return reading.topics.map((topic) => {
    const label = labels.get(topic.topicId) ?? topic.topicId;
    const wrong = topic.attempts - topic.correct;
    const tries = attempts.filter((attempt) => attempt.topicId === topic.topicId);
    const second = tries.filter((attempt) => attempt.tries > 1).length;
    return `- ${label}: ${topic.attempts} tasks, ${topic.correct} correct, ${wrong} wrong, median ${topic.medianSeconds} seconds, ${second} of them on a second try.`;
  });
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}
