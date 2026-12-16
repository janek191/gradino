"use client";

import { useEffect, useRef, useState } from "react";
import {
  SCHOOL_TYPES,
  STATES,
  SUBJECTS,
  schoolLabel,
  subjectLabel,
  topicsFor,
} from "@/data/curricula";
import { CalendarBoard, type Plan } from "@/components/CalendarBoard";
import { GoalsBoard, type Goal } from "@/components/GoalsBoard";
import { LearningPicture } from "@/components/LearningPicture";
import { TeacherBoard } from "@/components/TeacherBoard";
import { runInsight } from "@/lib/insight-call";
import { readTeacherFile } from "@/lib/material";
import { HELP_LABEL, blankSkills } from "@/lib/pedagogy";
import { publicPath } from "@/lib/public-path";
import { passwordMatches } from "@/lib/team";
import { GeminiRequestError } from "@/lib/gemini";
import { TurnFailed, runTurn } from "@/lib/turn";
import type { Attempt, Exercise, Feedback, GeminiLogEntry, Insight, Selection, Skill, TurnRequest } from "@/lib/types";

const STORAGE_KEY = "gradino-session-v2";
const DOOR_KEY = "gradino-team-ok";

type Step = "setup" | "bias" | "practice" | "done" | "teacher" | "calendar" | "progress" | "goals";
type Role = "teacher" | "student";

type Snapshot = {
  step: Step;
  selection: Selection;
  bias: string;
  homework: string;
  material: string;
  fileName: string;
  skillState: Skill[];
  exercise: Exercise | null;
  feedback: Feedback | null;
  adaptationReason: string;
  recentPrompts: string[];
  misses: number;
  attempts: Attempt[];
  insight: Insight | null;
};

const initialSelection: Selection = {
  bundesland: "Bayern",
  schoolType: "gymnasium",
  grade: 5,
  subject: "mathematik",
};

function band(grade: number): "1" | "2" | "3" | "4" {
  if (grade <= 2) return "1";
  if (grade <= 4) return "2";
  if (grade <= 7) return "3";
  return "4";
}

export default function HomePage() {
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [doorPassword, setDoorPassword] = useState("");
  const [doorError, setDoorError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("calendar");
  const [role, setRole] = useState<Role>("student");
  const [workKind, setWorkKind] = useState<"homework" | "self">("homework");
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const [selection, setSelection] = useState<Selection>(initialSelection);
  const [bias, setBias] = useState("");
  const [homework, setHomework] = useState("");
  const [material, setMaterial] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [skillState, setSkillState] = useState<Skill[]>([]);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [adaptationReason, setAdaptationReason] = useState("");
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<TurnRequest | null>(null);
  const [logs, setLogs] = useState<GeminiLogEntry[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [insight, setInsight] = useState<Insight | null>(null);
  const [insightState, setInsightState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const shownAt = useRef(Date.now());
  const seenPrompt = useRef("");
  const pendingSeconds = useRef<number | null>(null);
  const insightTicket = useRef(0);

  useEffect(() => {
    setUnlocked(localStorage.getItem(DOOR_KEY) === "1");
    const storedRole = sessionStorage.getItem("gradino-role");
    if (storedRole === "teacher" || storedRole === "student") setRole(storedRole);
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const saved = JSON.parse(raw) as Snapshot;
        if (saved.selection && saved.step) {
          const restored = saved.step as Step | "home";
          setStep(restored === "home" ? (saved.exercise ? "practice" : "setup") : restored);
          setSelection(saved.selection);
          setBias(saved.bias ?? "");
          setHomework(saved.homework ?? "");
          setMaterial(saved.material ?? "");
          setFileName(saved.fileName ?? "");
          setSkillState(saved.skillState ?? []);
          setExercise(saved.exercise ?? null);
          setFeedback(saved.feedback ?? null);
          setAdaptationReason(saved.adaptationReason ?? "");
          setRecentPrompts(saved.recentPrompts ?? []);
          setMisses(saved.misses ?? 0);
          setAttempts(saved.attempts ?? []);
          setInsight(saved.insight ?? null);
          setInsightState(saved.insight ? "ready" : "idle");
        }
      } catch {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    setStep((current) => {
      if (role === "teacher" && current !== "calendar" && current !== "teacher") return "calendar";
      if (role === "student" && (current === "teacher" || current === "setup" || current === "bias")) return "calendar";
      return current;
    });
  }, [ready, role]);

  useEffect(() => {
    if (!ready) return;
    const snapshot: Snapshot = {
      step,
      selection,
      bias,
      homework,
      material,
      fileName,
      skillState,
      exercise,
      feedback,
      adaptationReason,
      recentPrompts,
      misses,
      attempts,
      insight,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [ready, step, selection, bias, homework, material, fileName, skillState, exercise, feedback, adaptationReason, recentPrompts, misses, attempts, insight]);

  useEffect(() => {
    if (!exercise?.prompt || seenPrompt.current === exercise.prompt) return;
    seenPrompt.current = exercise.prompt;
    shownAt.current = Date.now();
  }, [exercise?.prompt]);

  const topics = topicsFor(selection.subject, selection.grade);

  async function refreshInsight(next: Attempt[]) {
    const ticket = ++insightTicket.current;
    setInsightState("loading");
    try {
      const data = await runInsight(selection, next);
      if (ticket !== insightTicket.current) return;
      if (data.logs.length > 0) {
        setLogs((current) => [...data.logs].reverse().concat(current).slice(0, 40));
      }
      setInsight(data.insight);
      setInsightState("ready");
    } catch (caught) {
      if (ticket !== insightTicket.current) return;
      if (caught instanceof TurnFailed && caught.logs.length > 0) {
        setLogs((current) => [...caught.logs].reverse().concat(current).slice(0, 40));
      }
      setInsightState("error");
    }
  }

  async function callApi(payload: TurnRequest) {
    setPending(payload);
    setLoading(true);
    setError(null);
    if (payload.lastAnswer) setFeedback(null);
    setStep("practice");
    try {
      const data = await runTurn(payload);
      if (data.logs?.length) {
        setLogs((current) => [...data.logs].reverse().concat(current).slice(0, 40));
      }
      setSkillState(data.skillState);
      setExercise(data.exercise);
      setAdaptationReason(data.adaptationReason);
      setMisses(data.stay ? payload.misses + 1 : 0);
      if (!data.stay && payload.lastExercise && data.feedback && pendingSeconds.current) {
        const nextAttempts = [
          ...attempts,
          {
            topicId: payload.lastExercise.topicId,
            correct: data.feedback.correct,
            seconds: pendingSeconds.current,
            tries: payload.misses + 1,
            at: new Date().toISOString(),
            source: workKind,
          },
        ].slice(-30);
        setAttempts(nextAttempts);
        void refreshInsight(nextAttempts);
      }
      if (!data.stay) {
        setRecentPrompts((current) => [...current, data.exercise.prompt].slice(-4));
      }
      setFeedback(
        data.feedback && payload.lastAnswer ? { ...data.feedback, answer: payload.lastAnswer } : null,
      );
      setAnswer("");
    } catch (caught) {
      if (caught instanceof TurnFailed && caught.logs.length > 0) {
        setLogs((current) => [...caught.logs].reverse().concat(current).slice(0, 40));
      }
      const message = caught instanceof Error ? caught.message : "The connection failed.";
      setError(
        message.includes("readable task")
          ? "The next task did not arrive. Your answer stays. Try again."
          : message,
      );
    } finally {
      setLoading(false);
    }
  }

  async function onTeacherFile(file: File | undefined) {
    if (!file) return;
    setFileBusy(true);
    setFileError(null);
    try {
      const result = await readTeacherFile(file);
      setMaterial(result.summary);
      setFileName(file.name);
      if (result.logs.length > 0) {
        setLogs((current) => [...result.logs].reverse().concat(current).slice(0, 40));
      }
    } catch (caught) {
      setMaterial("");
      setFileName("");
      if ((caught instanceof TurnFailed || caught instanceof GeminiRequestError) && caught.logs.length > 0) {
        setLogs((current) => [...caught.logs].reverse().concat(current).slice(0, 40));
      }
      setFileError(caught instanceof Error ? caught.message : "The file could not be read.");
    } finally {
      setFileBusy(false);
    }
  }

  function useRole(next: Role) {
    setRole(next);
    sessionStorage.setItem("gradino-role", next);
    setStep(next === "teacher" ? "calendar" : "calendar");
  }

  function beginWork(kind: "homework" | "self", nextGrade: number, nextSubject: Selection["subject"], topicIds: string[], label: string) {
    const ids = topicIds.length > 0 ? topicIds : topicsFor(nextSubject, nextGrade).map((topic) => topic.id);
    setWorkKind(kind);
    setFocusIds(ids);
    setSelection((current) => ({ ...current, grade: nextGrade, subject: nextSubject }));
    setHomework(label);
    const skills = blankSkills(ids);
    setSkillState(skills);
    setExercise(null);
    setFeedback(null);
    setAdaptationReason("");
    setRecentPrompts([]);
    setMisses(0);
    setAnswer("");
    setError(null);
    pendingSeconds.current = null;
    void callApi({
      selection: { ...selection, grade: nextGrade, subject: nextSubject },
      bias: "",
      homework: label,
      material: "",
      skillState: skills,
      misses: 0,
      lastExercise: null,
      lastAnswer: null,
      recentPrompts: [],
      requestedTopicId: ids[0],
    });
  }

  function startPlan(plan: Plan) {
    beginWork("homework", plan.grade || selection.grade, plan.subject, plan.topicIds ?? [], plan.title);
  }

  function startGoal(goal: Goal) {
    beginWork("self", goal.grade, goal.subject, goal.topicIds, goal.title);
  }

  function startPractice() {
    const skills = blankSkills(topics.map((topic) => topic.id));
    setSkillState(skills);
    setExercise(null);
    setFeedback(null);
    setAdaptationReason("");
    setRecentPrompts([]);
    setMisses(0);
    setAnswer("");
    setAttempts([]);
    setInsight(null);
    setInsightState("idle");
    insightTicket.current += 1;
    pendingSeconds.current = null;
    void callApi({
      selection,
      bias,
      homework,
      material,
      skillState: skills,
      misses: 0,
      lastExercise: null,
      lastAnswer: null,
      recentPrompts: [],
    });
  }

  function jumpToTopic(topicId: string) {
    if (!exercise || loading || topicId === exercise.topicId) return;
    pendingSeconds.current = null;
    void callApi({
      selection,
      bias,
      homework,
      material,
      skillState,
      misses: 0,
      lastExercise: null,
      lastAnswer: null,
      recentPrompts,
      requestedTopicId: topicId,
    });
  }

  function submitAnswer() {
    if (!exercise || !answer.trim() || loading) return;
    pendingSeconds.current = Math.max(1, Math.min(600, Math.round((Date.now() - shownAt.current) / 1000)));
    void callApi({
      selection,
      bias,
      homework,
      material,
      skillState,
      misses,
      lastExercise: {
        topicId: exercise.topicId,
        prompt: exercise.prompt,
        type: exercise.type,
        choices: exercise.choices,
        solution: exercise.solution,
      },
      lastAnswer: answer.trim(),
      recentPrompts,
    });
  }

  function reset() {
    setStep("setup");
    setBias("");
    setHomework("");
    setMaterial("");
    setFileName("");
    setFileError(null);
    setSkillState([]);
    setExercise(null);
    setFeedback(null);
    setAdaptationReason("");
    setRecentPrompts([]);
    setMisses(0);
    setAnswer("");
    setError(null);
    setPending(null);
    setAttempts([]);
    setInsight(null);
    setInsightState("idle");
    insightTicket.current += 1;
    pendingSeconds.current = null;
  }

  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const pageTitle =
    step === "setup"
      ? "Subject and grade"
      : step === "bias"
        ? "Content"
        : step === "done"
          ? "Learning picture"
          : step === "teacher"
            ? "Teacher view"
            : step === "calendar"
              ? "Calendar"
              : "Homework";
  const roundRunning = Boolean(exercise);

  if (!ready) {
    return (
      <main className="shell">
        <p className="loading">GrAdIno is loading…</p>
      </main>
    );
  }

  if (!unlocked) {
    return (
      <main className="gate">
        <section className="panel gate-card">
          <div className="brand">
            <img className="dino" src={publicPath("/dino.png")} alt="" />
            <img className="word" src={publicPath("/wordmark.png")} alt="GrAdIno" />
          </div>
          <h1>Team access</h1>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!passwordMatches(doorPassword)) {
                setDoorError("That password is not right.");
                return;
              }
              localStorage.setItem(DOOR_KEY, "1");
              setUnlocked(true);
            }}
          >
            <p className="lede">Enter the password you got from Janek. After that it stays in this browser.</p>
            <label className="field">
              Password
              <input
                type="password"
                value={doorPassword}
                autoComplete="current-password"
                onChange={(event) => setDoorPassword(event.target.value)}
              />
            </label>
            {doorError ? (
              <p className="feedback" data-correct="false">
                {doorError}
              </p>
            ) : null}
            <div className="actions">
              <button type="submit" className="primary" disabled={doorPassword.trim().length === 0}>
                Continue
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="dino" src={publicPath("/dino.png")} alt="" />
          <img className="word" src={publicPath("/wordmark.png")} alt="GrAdIno" />
        </div>
        <div className="how">
          <p>How it works</p>
          <ol>
            <li>Choose subject and grade.</li>
            <li>Write what the homework should contain. A file works too.</li>
            <li>Answer the homework. Click a topic on the right to switch.</li>
            <li>Under Teacher you see where the gaps are. Homework does not report that back on its own.</li>
            <li>Calendar keeps planned homework and reminders in this browser.</li>
          </ol>
          <p className="fine">
            A learner who can do less gets more help inside the task. Not every child has tutoring or help at home.
            Your session stays in this browser. The team does not see it.
          </p>
        </div>
        <nav className="side-nav" aria-label="Sections">
          <button type="button" className="nav-btn" data-active={step === "calendar"} onClick={() => setStep("calendar")}>
            <NavIcon name="calendar" />
            Calendar
          </button>
          {role === "teacher" ? (
            <button type="button" className="nav-btn" data-active={step === "teacher"} onClick={() => setStep("teacher")}>
              <NavIcon name="board" />
              Results
            </button>
          ) : (
            <>
              <button
                type="button"
                className="nav-btn"
                data-active={step === "practice" || step === "done"}
                disabled={!roundRunning}
                onClick={() => roundRunning && setStep("practice")}
              >
                <NavIcon name="practice" />
                Homework
              </button>
              <button type="button" className="nav-btn" data-active={step === "progress"} onClick={() => setStep("progress")}>
                <NavIcon name="board" />
                Progress
              </button>
              <button type="button" className="nav-btn" data-active={step === "goals"} onClick={() => setStep("goals")}>
                <NavIcon name="note" />
                My goals
              </button>
            </>
          )}
        </nav>
        <button type="button" className="nav-btn tool" data-open={logOpen} onClick={() => setLogOpen((open) => !open)}>
          <NavIcon name="log" />
          Log
        </button>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">{today}</p>
            <h1>{pageTitle}</h1>
          </div>
          <div className="account">
            <div className="role-switch" role="group" aria-label="Teacher or student">
              <button type="button" data-active={role === "teacher"} onClick={() => useRole("teacher")}>
                Teacher
              </button>
              <button type="button" data-active={role === "student"} onClick={() => useRole("student")}>
                Student
              </button>
            </div>
            <span className="avatar" aria-hidden="true">
              {role === "teacher" ? "T" : "S"}
            </span>
          </div>
        </header>

      {step === "setup" ? (
        <section className="panel">
          <p className="lede">
            The next homework is individual. First the grade. From grade 5 the school type is added. Then you can say
            what the homework should contain.
          </p>
          <div className="form-grid">
            <div>
              <strong>Grade</strong>
              <div className="grades" style={{ marginTop: 8 }}>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((grade) => (
                  <button
                    key={grade}
                    type="button"
                    className="grade"
                    data-active={selection.grade === grade}
                    onClick={() => setSelection((current) => ({ ...current, grade }))}
                  >
                    {grade}
                  </button>
                ))}
              </div>
            </div>
            {selection.grade >= 5 ? (
              <div>
                <strong>School type</strong>
                <div className="choices" style={{ marginTop: 8 }}>
                  {SCHOOL_TYPES.map((school) => (
                    <button
                      key={school.id}
                      type="button"
                      className="choice"
                      data-active={selection.schoolType === school.id}
                      onClick={() => setSelection((current) => ({ ...current, schoolType: school.id }))}
                    >
                      {school.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <label className="field">
              State
              <select
                value={selection.bundesland}
                onChange={(event) =>
                  setSelection((current) => ({
                    ...current,
                    bundesland: event.target.value as Selection["bundesland"],
                  }))
                }
              >
                {STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <strong>Subject</strong>
              <div className="choices" style={{ marginTop: 8 }}>
                {SUBJECTS.map((subject) => (
                  <button
                    key={subject.id}
                    type="button"
                    className="choice"
                    data-active={selection.subject === subject.id}
                    onClick={() => setSelection((current) => ({ ...current, subject: subject.id }))}
                  >
                    {subject.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="warning">
            Do not use real names or answers from school. On the free Gemini tier, Google may use inputs to improve its
            products. Tasks and judgements can be wrong.
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => setStep("bias")}>
              Continue to content
            </button>
          </div>
        </section>
      ) : null}

      {step === "bias" ? (
        <section className="panel">
          <p className="eyebrow">
            {selection.bundesland}
            {selection.grade >= 5 ? ` · ${schoolLabel(selection.schoolType)}` : ""} · Grade {selection.grade} ·{" "}
            {subjectLabel(selection.subject)}
          </p>
          <p className="lede">
            These topics are built into the prototype. This is not an official {selection.bundesland} syllabus.
            {selection.grade >= 5
              ? " State and school type change the demand and the wording of the tasks."
              : " The state changes the wording. Grades 1–4 follow primary level."}
          </p>
          <div className="topics">
            {topics.map((topic) => (
              <span className="topic" key={topic.id}>
                {topic.label}
              </span>
            ))}
          </div>
          {selection.grade <= 4 ? (
            <p className="note">Grades 1–4 follow primary level. School type shapes the demand from grade 5.</p>
          ) : null}
          {selection.subject === "biologie" && selection.grade <= 4 ? (
            <p className="note">Biology in these grades is age-appropriate nature, not secondary-school biology.</p>
          ) : null}
          {selection.subject === "englisch" && selection.grade <= 2 ? (
            <p className="note">English in grades 1–2 is single words and very short tasks.</p>
          ) : null}
          <label className="field" style={{ marginTop: 22 }}>
            What the homework should contain
            <textarea
              value={homework}
              maxLength={1200}
              placeholder="For example: compare and simplify fractions. Two everyday tasks. No word problems longer than a page."
              onChange={(event) => setHomework(event.target.value)}
            />
          </label>
          <label className="field" style={{ marginTop: 22 }}>
            Priority, optional
            <textarea
              value={bias}
              maxLength={600}
              placeholder="For example: short sentences. Or: compare first, then simplify."
              onChange={(event) => setBias(event.target.value)}
            />
          </label>
          <div className="file-box">
            <label className="secondary file-pick">
              {fileBusy ? "Gemini is reading…" : "Have a file read"}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain"
                disabled={fileBusy}
                onChange={(event) => {
                  const chosen = event.target.files?.[0];
                  event.target.value = "";
                  void onTeacherFile(chosen);
                }}
              />
            </label>
            <p className="fine">
              PDF, image, or text up to 8 MB. Gemini reads topics and priority. No real pupil data.
            </p>
            {fileName && material ? (
              <div className="file-read">
                <strong>{fileName}</strong>
                <p>{material}</p>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    setMaterial("");
                    setFileName("");
                    setFileError(null);
                  }}
                >
                  Remove file
                </button>
              </div>
            ) : null}
            {fileError ? <p className="feedback" data-correct="false">{fileError}</p> : null}
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setStep("setup")}>
              Back
            </button>
            <button type="button" className="primary" onClick={startPractice} disabled={loading || fileBusy}>
              Start homework
            </button>
          </div>
        </section>
      ) : null}

      {step === "practice" || step === "done" ? (
        <div className="layout">
          <section className="panel">
            {step === "done" ? (
              <>
                <p className="lede">
                  On the right are time, hits, and Gemini’s wording. The record stays in this tab only. A judgement can be
                  wrong.
                </p>
                <div className="actions">
                  <button type="button" className="primary" onClick={reset}>
                    New selection
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="eyebrow">
                  Grade {selection.grade} · {subjectLabel(selection.subject)}
                </p>
                <p className="note">
                  A learner who can do less gets more help inside the task. Not every child has tutoring or someone at home.
                </p>
                {workKind === "self" ? (
                  <p className="own-banner">This is your own practice. It is not part of the homework.</p>
                ) : null}
                {feedback ? (
                  <div className="feedback" data-correct={feedback.correct}>
                    <strong>{feedback.correct ? "That fits." : "Not quite."}</strong>
                    <p>Your answer: {feedback.answer}</p>
                    <p>{feedback.comment}</p>
                    {feedback.gradedBy === "model" ? <p>On a free-text answer the judgement can be off.</p> : null}
                  </div>
                ) : null}
                {error ? (
                  <div className="error">
                    <p>{error}</p>
                    <div className="actions">
                      <button
                        type="button"
                        className="primary"
                        disabled={loading || !pending}
                        onClick={() => pending && void callApi(pending)}
                      >
                        Try again
                      </button>
                    </div>
                  </div>
                ) : null}
                {loading ? (
                  <div className="loading">
                    <img src={publicPath("/dino.png")} alt="" />
                    <span>{exercise ? "GrAdIno is looking at the answer…" : "GrAdIno is setting the task…"}</span>
                  </div>
                ) : null}
                {exercise ? (
                  <>
                    <p className="task" data-band={band(selection.grade)}>
                      {exercise.prompt}
                    </p>
                    {exercise.hint ? <p className="tip">Hint: {exercise.hint}</p> : null}
                    <span className="help">{HELP_LABEL[exercise.helpLevel]}</span>
                    {exercise.type === "mc" ? (
                      <div>
                        {exercise.choices.map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            className="option"
                            data-active={answer === choice}
                            onClick={() => setAnswer(choice)}
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <label className="field" style={{ marginTop: 16 }}>
                        Your answer
                        <input
                          type="text"
                          inputMode={exercise.type === "number" ? "decimal" : "text"}
                          value={answer}
                          onChange={(event) => setAnswer(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") submitAnswer();
                          }}
                        />
                      </label>
                    )}
                    {adaptationReason ? <p className="reason">{adaptationReason}</p> : null}
                    <div className="actions">
                      <button type="button" className="primary" disabled={loading || !answer.trim()} onClick={submitAnswer}>
                        Check answer
                      </button>
                      <button type="button" className="quiet" onClick={() => setStep("done")}>
                        Finish
                      </button>
                    </div>
                  </>
                ) : null}
              </>
            )}
          </section>
          <LearningPicture
            subject={selection.subject}
            grade={selection.grade}
            skills={skillState}
            attempts={attempts}
            insight={insight}
            insightState={insightState}
            currentTopicId={exercise?.topicId ?? null}
            busy={loading}
            allowIds={focusIds}
            onSelect={jumpToTopic}
          />
        </div>
      ) : null}

      {step === "teacher" && role === "teacher" ? (
        <TeacherBoard attempts={attempts.filter((attempt) => attempt.source !== "self")} grade={selection.grade} />
      ) : null}
      {step === "progress" && role === "student" ? (
        <TeacherBoard
          attempts={attempts.filter((attempt) => attempt.source !== "self")}
          grade={selection.grade}
          showTarget={false}
        />
      ) : null}
      {step === "goals" && role === "student" ? (
        <GoalsBoard grade={selection.grade} subject={selection.subject} onStart={startGoal} />
      ) : null}
      {step === "calendar" ? (
        <CalendarBoard
          mode={role}
          grade={selection.grade}
          subject={selection.subject}
          onStart={role === "student" ? startPlan : undefined}
        />
      ) : null}

      {logOpen ? (
      <section className="log-panel">
        <div className="log-head">
          <p className="eyebrow">Gemini log</p>
          <button type="button" className="quiet" onClick={() => setLogOpen(false)}>
            Collapse
          </button>
        </div>
        {logs.length === 0 ? (
            <p className="lede">No call yet. Model, duration, status, and what Gemini returned show up here.</p>
          ) : (
            <div className="log-list">
              {logs.map((entry, index) => (
                <article className="log-row" data-ok={entry.ok} key={`${entry.at}-${entry.action}-${index}`}>
                  <header>
                    <strong>{entry.action}</strong>
                    <span>{entry.ok ? "ok" : "Error"}</span>
                    <span>{entry.ms} ms</span>
                    <span>{entry.model}</span>
                  </header>
                  <p>{entry.note}</p>
                  <small>
                    {new Date(entry.at).toLocaleTimeString("en-GB")}
                    {entry.status ? ` · HTTP ${entry.status}` : ""}
                    {entry.tokensIn !== null ? ` · ${entry.tokensIn} tokens in` : ""}
                    {entry.tokensOut !== null ? ` · ${entry.tokensOut} tokens out` : ""}
                    {entry.promptChars ? ` · ${entry.promptChars} prompt characters` : ""}
                  </small>
                </article>
              ))}
            </div>
          )}
      </section>
      ) : null}
        </div>
    </main>
  );
}

function NavIcon({ name }: { name: "book" | "note" | "practice" | "log" | "board" | "calendar" }) {
  const path = {
    book: "M5 4.5h11a2 2 0 0 1 2 2V20H7.5A2.5 2.5 0 0 0 5 22.5V4.5Z M5 4.5A2.5 2.5 0 0 1 7.5 2H18v16",
    note: "M8 3.5h8l4 4V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z M16 3.5V8h4 M9 13h6 M9 17h4",
    practice: "M8 12.5 11 15.5 16.5 9 M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
    log: "M5 6h14 M5 12h14 M5 18h8",
    board: "M4 16l5-6 4 3 7-8 M4 20h16",
    calendar: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z",
  }[name];
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
