import { topicsFor, type SubjectId } from "@/data/curricula";
import { STATUS_LABEL } from "@/lib/pedagogy";
import type { Skill } from "@/lib/types";

export function LearningPicture({
  subject,
  grade,
  skills,
}: {
  subject: SubjectId;
  grade: number;
  skills: Skill[];
}) {
  const topics = topicsFor(subject, grade);
  const byId = new Map(skills.map((skill) => [skill.topicId, skill.status]));

  return (
    <section className="panel">
      <p className="eyebrow">Lernbild</p>
      <h2 style={{ margin: "8px 0 0", fontSize: "1.3rem" }}>Was bisher sichtbar ist</h2>
      <div className="skills">
        {topics.map((topic) => {
          const status = byId.get(topic.id) ?? "unknown";
          return (
            <div className="skill" key={topic.id}>
              <span className="dot" data-status={status} />
              <div>
                {topic.label}
                <small>{STATUS_LABEL[status]}</small>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
