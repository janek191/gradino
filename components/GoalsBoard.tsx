"use client";

import { useEffect, useState } from "react";
import { SUBJECTS, subjectLabel, topicsFor, type SubjectId } from "@/data/curricula";

const STORAGE_KEY = "gradino-goals-v1";

export type Goal = {
  id: string;
  subject: SubjectId;
  grade: number;
  topicIds: string[];
  title: string;
};

export function GoalsBoard({
  grade,
  subject,
  onStart,
}: {
  grade: number;
  subject: SubjectId;
  onStart: (goal: Goal) => void;
}) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [ready, setReady] = useState(false);
  const [goalGrade, setGoalGrade] = useState(grade);
  const [goalSubject, setGoalSubject] = useState<SubjectId>(subject);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const areas = topicsFor(goalSubject, goalGrade);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Goal[]) : [];
      setGoals(Array.isArray(parsed) ? parsed : []);
    } catch {
      setGoals([]);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  }, [goals, ready]);

  return (
    <div className="goals-page">
      <p className="own-banner">This is your own practice. It is not part of the homework.</p>
      <section className="panel">
        <h2>Set a goal</h2>
        <form
          className="plan-form"
          onSubmit={(event) => {
            event.preventDefault();
            const topics = areas.filter((topic) => picked.includes(topic.id));
            const name = title.trim() || topics.map((topic) => topic.label).join(", ");
            if (!name || topics.length === 0) return;
            setGoals((current) => [
              {
                id: `${Date.now()}`,
                subject: goalSubject,
                grade: goalGrade,
                topicIds: topics.map((topic) => topic.id),
                title: name.slice(0, 160),
              },
              ...current,
            ]);
            setTitle("");
            setPicked([]);
          }}
        >
          <label className="field">
            Goal
            <input value={title} maxLength={160} placeholder="What you want to get better at" onChange={(event) => setTitle(event.target.value)} />
          </label>
          <div className="plan-row">
            <label className="field">
              Grade
              <select value={goalGrade} onChange={(event) => { setGoalGrade(Number(event.target.value)); setPicked([]); }}>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Subject
              <select value={goalSubject} onChange={(event) => { setGoalSubject(event.target.value as SubjectId); setPicked([]); }}>
                {SUBJECTS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="area-pick">
            <legend>Areas</legend>
            {areas.map((topic) => (
              <label key={topic.id}>
                <input
                  type="checkbox"
                  checked={picked.includes(topic.id)}
                  onChange={() => setPicked((current) => current.includes(topic.id) ? current.filter((id) => id !== topic.id) : [...current, topic.id])}
                />
                {topic.label}
              </label>
            ))}
          </fieldset>
          <button type="submit" className="primary" disabled={picked.length === 0}>
            Save goal
          </button>
        </form>
      </section>
      <ul className="todo-list">
        {goals.length === 0 ? <li className="todo-empty">No own goals yet.</li> : null}
        {goals.map((goal) => (
          <li key={goal.id} className="todo">
            <span>
              <strong>{goal.title}</strong>
              <small>
                {subjectLabel(goal.subject)} · grade {goal.grade} · not homework
              </small>
            </span>
            <button type="button" className="primary" onClick={() => onStart(goal)}>
              Practise
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
