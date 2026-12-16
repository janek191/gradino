"use client";

import { useEffect, useMemo, useState } from "react";
import { SUBJECTS, subjectLabel, topicsFor, type SubjectId } from "@/data/curricula";

const STORAGE_KEY = "gradino-calendar-v1";

type Reminder = "none" | "morning" | "day-before";

export type Plan = {
  id: string;
  date: string;
  subject: SubjectId;
  grade: number;
  topicIds: string[];
  title: string;
  reminder: Reminder;
  done: boolean;
};

const REMINDER_LABEL: Record<Reminder, string> = {
  none: "No reminder",
  morning: "Morning of the due day",
  "day-before": "The day before",
};

function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseIso(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function addDays(value: string, days: number): string {
  const date = parseIso(value);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

function loadPlans(): Plan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Plan[]) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.date === "string" && typeof item.title === "string") : [];
  } catch {
    return [];
  }
}

export function CalendarBoard({
  mode,
  grade,
  subject,
  onStart,
}: {
  mode: "teacher" | "student";
  grade: number;
  subject: SubjectId;
  onStart?: (plan: Plan) => void;
}) {
  const today = isoDate(new Date());
  const [plans, setPlans] = useState<Plan[]>([]);
  const [ready, setReady] = useState(false);
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(today);
  const [planGrade, setPlanGrade] = useState(grade);
  const [planSubject, setPlanSubject] = useState<SubjectId>(subject);
  const [picked, setPicked] = useState<string[]>([]);
  const [reminder, setReminder] = useState<Reminder>("morning");
  const areaTopics = topicsFor(planSubject, planGrade);

  useEffect(() => {
    setPlans(loadPlans());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  }, [plans, ready]);

  const monthLabel = cursor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const cells = useMemo(() => buildMonth(cursor), [cursor]);
  const byDate = useMemo(() => {
    const map = new Map<string, Plan[]>();
    for (const plan of plans) {
      const list = map.get(plan.date) ?? [];
      list.push(plan);
      map.set(plan.date, list);
    }
    return map;
  }, [plans]);

  const selectedPlans = (byDate.get(selected) ?? []).slice().sort(sortPlans);
  const openPlans = plans.filter((plan) => !plan.done).slice().sort(sortPlans);
  const reminders = openPlans.filter((plan) => isReminding(plan, today));

  function addPlan() {
    const topics = areaTopics.filter((topic) => picked.includes(topic.id));
    if (topics.length === 0) return;
    setPlans((current) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        date: selected,
        subject: planSubject,
        grade: planGrade,
        topicIds: topics.map((topic) => topic.id),
        title: topics.map((topic) => topic.label).join(", ").slice(0, 180),
        reminder,
        done: false,
      },
      ...current,
    ]);
    setPicked([]);
  }

  return (
    <div className="calendar-page">
      <p className="lede">
        {mode === "teacher"
          ? "Choose the day, then the areas that homework should cover. The same plan shows up for the student in this browser."
          : "These are the homework tasks your teacher planned. You can open them. You cannot change the plan."}
      </p>
      {reminders.length > 0 ? (
        <section className="reminders" aria-label="Reminders">
          {reminders.map((plan) => (
            <article key={plan.id}>
              <strong>{plan.date === today ? "Due today" : "Reminder"}</strong>
              <span>
                {subjectLabel(plan.subject)} · {plan.title}
              </span>
              <small>{formatDay(plan.date)}</small>
            </article>
          ))}
        </section>
      ) : null}
      <div className="calendar-layout">
        <section className="panel month-panel">
          <div className="month-bar">
            <button type="button" className="quiet" onClick={() => setCursor(shiftMonth(cursor, -1))} aria-label="Previous month">
              ←
            </button>
            <h2>{monthLabel}</h2>
            <button type="button" className="quiet" onClick={() => setCursor(shiftMonth(cursor, 1))} aria-label="Next month">
              →
            </button>
          </div>
          <div className="weekday-row" aria-hidden="true">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="month-grid">
            {cells.map((day, index) => {
              const count = day ? (byDate.get(day) ?? []).filter((plan) => !plan.done).length : 0;
              return (
                <button
                  key={day ?? `empty-${index}`}
                  type="button"
                  className="day-cell"
                  disabled={!day}
                  data-today={day === today}
                  data-selected={day === selected}
                  data-busy={count > 0}
                  onClick={() => day && setSelected(day)}
                >
                  {day ? <span>{parseIso(day).getDate()}</span> : null}
                  {count > 0 ? <small>{count}</small> : null}
                </button>
              );
            })}
          </div>
        </section>
        <section className="panel plan-panel">
          <h2>{formatDay(selected)}</h2>
          {mode === "teacher" ? (
            <form
              className="plan-form"
              onSubmit={(event) => {
                event.preventDefault();
                addPlan();
              }}
            >
              <div className="plan-row">
                <label className="field">
                  Grade
                  <select value={planGrade} onChange={(event) => { setPlanGrade(Number(event.target.value)); setPicked([]); }}>
                    {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Subject
                  <select
                    value={planSubject}
                    onChange={(event) => {
                      setPlanSubject(event.target.value as SubjectId);
                      setPicked([]);
                    }}
                  >
                    {SUBJECTS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <fieldset className="area-pick">
                <legend>Areas for this day</legend>
                {areaTopics.map((topic) => (
                  <label key={topic.id}>
                    <input
                      type="checkbox"
                      checked={picked.includes(topic.id)}
                      onChange={() =>
                        setPicked((current) =>
                          current.includes(topic.id) ? current.filter((id) => id !== topic.id) : [...current, topic.id],
                        )
                      }
                    />
                    {topic.label}
                  </label>
                ))}
              </fieldset>
              <label className="field">
                Reminder
                <select value={reminder} onChange={(event) => setReminder(event.target.value as Reminder)}>
                  <option value="morning">Morning of the due day</option>
                  <option value="day-before">The day before</option>
                  <option value="none">No reminder</option>
                </select>
              </label>
              <button type="submit" className="primary" disabled={picked.length === 0}>
                Add to this day
              </button>
            </form>
          ) : null}
          <ul className="todo-list">
            {selectedPlans.length === 0 ? <li className="todo-empty">Nothing planned for this day.</li> : null}
            {selectedPlans.map((plan) => (
              <li key={plan.id} className="todo" data-done={plan.done}>
                <span>
                  <strong>{plan.title}</strong>
                  <small>
                    Grade {plan.grade || ""} · {subjectLabel(plan.subject)} · {REMINDER_LABEL[plan.reminder]}
                  </small>
                </span>
                {mode === "teacher" ? (
                  <button type="button" className="quiet" onClick={() => setPlans((current) => current.filter((item) => item.id !== plan.id))}>
                    Remove
                  </button>
                ) : (
                  <button type="button" className="primary" onClick={() => onStart?.(plan)}>
                    Start
                  </button>
                )}
              </li>
            ))}
          </ul>
          {openPlans.length > 0 ? (
            <div className="upcoming">
              <h3>Open homework</h3>
              <ul className="todo-list">
                {openPlans.map((plan) => (
                  <li key={`open-${plan.id}`} className="todo">
                    <button type="button" className="todo-jump" onClick={() => jumpTo(plan.date, setCursor, setSelected)}>
                      <strong>{plan.title}</strong>
                      <small>
                        {formatDay(plan.date)} · {subjectLabel(plan.subject)}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function jumpTo(date: string, setCursor: (date: Date) => void, setSelected: (date: string) => void) {
  setSelected(date);
  setCursor(parseIso(date));
}

function sortPlans(left: Plan, right: Plan): number {
  if (left.done !== right.done) return left.done ? 1 : -1;
  return left.date.localeCompare(right.date) || left.title.localeCompare(right.title);
}

function isReminding(plan: Plan, today: string): boolean {
  if (plan.reminder === "morning") return plan.date === today;
  if (plan.reminder === "day-before") return plan.date === addDays(today, 1);
  return false;
}

function formatDay(value: string): string {
  return parseIso(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function shiftMonth(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function buildMonth(cursor: Date): Array<string | null> {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: Array<string | null> = Array.from({ length: startOffset }, () => null);
  for (let day = 1; day <= days; day += 1) {
    cells.push(isoDate(new Date(cursor.getFullYear(), cursor.getMonth(), day)));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
