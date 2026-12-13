"use client";

import { useEffect, useMemo, useState } from "react";
import { SUBJECTS, subjectLabel, type SubjectId } from "@/data/curricula";

const STORAGE_KEY = "gradino-calendar-v1";

type Reminder = "none" | "morning" | "day-before";

type Plan = {
  id: string;
  date: string;
  subject: SubjectId;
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

export function CalendarBoard({ subject }: { subject: SubjectId }) {
  const today = isoDate(new Date());
  const [plans, setPlans] = useState<Plan[]>([]);
  const [ready, setReady] = useState(false);
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(today);
  const [title, setTitle] = useState("");
  const [planSubject, setPlanSubject] = useState<SubjectId>(subject);
  const [reminder, setReminder] = useState<Reminder>("morning");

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
    const nextTitle = title.trim();
    if (!nextTitle) return;
    setPlans((current) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        date: selected,
        subject: planSubject,
        title: nextTitle.slice(0, 180),
        reminder,
        done: false,
      },
      ...current,
    ]);
    setTitle("");
  }

  return (
    <div className="calendar-page">
      <p className="lede">
        Planned homework stays in this browser. A reminder shows here on the morning of the due day, or the day before.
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
          <form
            className="plan-form"
            onSubmit={(event) => {
              event.preventDefault();
              addPlan();
            }}
          >
            <label className="field">
              Homework
              <input
                value={title}
                maxLength={180}
                placeholder="What this homework should contain"
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <div className="plan-row">
              <label className="field">
                Subject
                <select value={planSubject} onChange={(event) => setPlanSubject(event.target.value as SubjectId)}>
                  {SUBJECTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Reminder
                <select value={reminder} onChange={(event) => setReminder(event.target.value as Reminder)}>
                  <option value="morning">Morning of the due day</option>
                  <option value="day-before">The day before</option>
                  <option value="none">No reminder</option>
                </select>
              </label>
            </div>
            <button type="submit" className="primary" disabled={title.trim().length === 0}>
              Add to this day
            </button>
          </form>
          <ul className="todo-list">
            {selectedPlans.length === 0 ? <li className="todo-empty">Nothing planned for this day.</li> : null}
            {selectedPlans.map((plan) => (
              <li key={plan.id} className="todo" data-done={plan.done}>
                <label>
                  <input
                    type="checkbox"
                    checked={plan.done}
                    onChange={() =>
                      setPlans((current) =>
                        current.map((item) => (item.id === plan.id ? { ...item, done: !item.done } : item)),
                      )
                    }
                  />
                  <span>
                    <strong>{plan.title}</strong>
                    <small>
                      {subjectLabel(plan.subject)} · {REMINDER_LABEL[plan.reminder]}
                    </small>
                  </span>
                </label>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => setPlans((current) => current.filter((item) => item.id !== plan.id))}
                >
                  Remove
                </button>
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
