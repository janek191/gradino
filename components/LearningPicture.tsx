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
  allowIds,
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
  allowIds?: string[];
  onSelect: (topicId: string) => void;
}) {
  const topics = topicsFor(subject, grade).filter((topic) => !allowIds?.length || allowIds.includes(topic.id));
  const labels = new Map(topics.map((topic) => [topic.id, topic.label]));
  const byId = new Map(skills.map((skill) => [skill.topicId, skill.status]));
  const reading = readSession(attempts, labels);
  const byTopic = new Map(reading.topics.map((topic) => [topic.topicId, topic]));

  return (
    <section className="panel">
      <p className="eyebrow">Learning picture</p>
      <h2 style={{ margin: "8px 0 0", fontSize: "1.3rem" }}>What is visible so far</h2>
      <p className="lede">A click changes the topic. This picture only exists so the next homework can change.</p>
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
                  {row ? ` · ${row.correct} of ${row.attempts} correct · ${row.medianSeconds} s` : ""}
                </small>
              </div>
            </button>
          );
        })}
      </div>
      <div className="reading">
        <p>
          <strong>Strengths</strong>
          {reading.strengths.join(" ")}
        </p>
        <p>
          <strong>Weaknesses</strong>
          {reading.weaknesses.join(" ")}
        </p>
        <p>
          <strong>Time</strong>
          {reading.pace}
        </p>
        <p>
          <strong>Gemini</strong>
          {insightState === "loading"
            ? "Gemini is writing the picture…"
            : insightState === "error"
              ? "Gemini could not write it just now. The numbers above stay."
              : insight
                ? `${insight.strengths} ${insight.weaknesses} ${insight.pace}`
                : "The wording arrives after the first finished task."}
        </p>
      </div>
    </section>
  );
}
