import { topicsFor, type SubjectId } from "@/data/curricula";
import { readSession } from "@/lib/insight";
import { STATUS_LABEL } from "@/lib/pedagogy";
import type { Attempt, Insight, Skill } from "@/lib/types";

export function LearningPicture({
  subject,
  grade,
  skills,
  attempts,
  insight,
  insightState,
  currentTopicId,
  busy,
  onSelect,
}: {
  subject: SubjectId;
  grade: number;
  skills: Skill[];
  attempts: Attempt[];
  insight: Insight | null;
  insightState: "idle" | "loading" | "ready" | "error";
  currentTopicId: string | null;
  busy: boolean;
  onSelect: (topicId: string) => void;
}) {
  const topics = topicsFor(subject, grade);
  const labels = new Map(topics.map((topic) => [topic.id, topic.label]));
  const byId = new Map(skills.map((skill) => [skill.topicId, skill.status]));
  const reading = readSession(attempts, labels);
  const byTopic = new Map(reading.topics.map((topic) => [topic.topicId, topic]));

  return (
    <section className="panel">
      <p className="eyebrow">Lernbild</p>
      <h2 style={{ margin: "8px 0 0", fontSize: "1.3rem" }}>Was bisher sichtbar ist</h2>
      <p className="lede">Ein Klick wechselt das Thema. Das Bild dient nur dazu, die nächste Hausaufgabe anzupassen.</p>
      <div className="skills">
        {topics.map((topic) => {
          const status = byId.get(topic.id) ?? "unknown";
          const row = byTopic.get(topic.id);
          const current = topic.id === currentTopicId;
          return (
            <button
              className="skill"
              type="button"
              key={topic.id}
              data-current={current}
              disabled={busy}
              aria-current={current ? "true" : undefined}
              onClick={() => {
                if (!current) onSelect(topic.id);
              }}
            >
              <span className="dot" data-status={status} />
              <div>
                {topic.label}
                <small>
                  {STATUS_LABEL[status]}
                  {row ? ` · ${row.correct} von ${row.attempts} richtig · ${row.medianSeconds} s` : ""}
                </small>
              </div>
            </button>
          );
        })}
      </div>
      <div className="reading">
        <p>
          <strong>Stärken</strong>
          {reading.strengths.join(" ")}
        </p>
        <p>
          <strong>Schwächen</strong>
          {reading.weaknesses.join(" ")}
        </p>
        <p>
          <strong>Zeit</strong>
          {reading.pace}
        </p>
        <p>
          <strong>Gemini</strong>
          {insightState === "loading"
            ? "Gemini schreibt die Einschätzung …"
            : insightState === "error"
              ? "Gemini konnte das gerade nicht formulieren. Die Zahlen oben bleiben."
              : insight
                ? `${insight.strengths} ${insight.weaknesses} ${insight.pace}`
                : "Die Formulierung kommt nach der ersten abgeschlossenen Aufgabe."}
        </p>
      </div>
    </section>
  );
}
