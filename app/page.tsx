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

type Step = "setup" | "bias" | "practice" | "done" | "teacher";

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
  const [step, setStep] = useState<Step>("setup");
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
      const message = caught instanceof Error ? caught.message : "Die Verbindung ist fehlgeschlagen.";
      setError(
        message.includes("keine lesbare Aufgabe")
          ? "Die nächste Aufgabe kam nicht an. Deine Antwort bleibt stehen. Versuch es noch einmal."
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
      setFileError(caught instanceof Error ? caught.message : "Die Datei ließ sich nicht lesen.");
    } finally {
      setFileBusy(false);
    }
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

  const today = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const pageTitle =
    step === "setup"
      ? "Fach und Klasse"
      : step === "bias"
        ? "Inhalt"
        : step === "done"
          ? "Lernbild"
          : step === "teacher"
            ? "Lehrer-Dashboard"
            : "Hausaufgabe";
  const roundRunning = Boolean(exercise);

  if (!ready) {
    return (
      <main className="shell">
        <p className="loading">GrAdIno wird geladen …</p>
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
          <h1>Team-Zugang</h1>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!passwordMatches(doorPassword)) {
                setDoorError("Das Passwort stimmt nicht.");
                return;
              }
              localStorage.setItem(DOOR_KEY, "1");
              setUnlocked(true);
            }}
          >
            <p className="lede">Gib das Passwort ein, das du von Janek bekommen hast. Danach bleibt es in diesem Browser gespeichert.</p>
            <label className="field">
              Passwort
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
                Weiter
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
          <p>So geht's</p>
          <ol>
            <li>Fach und Klasse wählen.</li>
            <li>Aufschreiben, was die Hausaufgabe enthalten soll. Eine Datei geht auch.</li>
            <li>In der Hausaufgabe antworten. Rechts ein Thema anklicken, um zu wechseln.</li>
            <li>Unter Lehrkraft siehst du, wo die Lücken liegen. Die Hausaufgabe meldet das sonst nicht zurück.</li>
          </ol>
          <p className="fine">
            Wer weniger kann, bekommt mehr Hilfe in der Aufgabe. Nicht jedes Kind hat Nachhilfe oder Unterstützung zu
            Hause. Deine Sitzung bleibt in diesem Browser. Das Team sieht sie nicht.
          </p>
        </div>
        <nav className="side-nav" aria-label="Bereiche">
          <button type="button" className="nav-btn" data-active={step === "setup"} onClick={() => setStep("setup")}>
            <NavIcon name="book" />
            Fach
          </button>
          <button type="button" className="nav-btn" data-active={step === "bias"} onClick={() => setStep("bias")}>
            <NavIcon name="note" />
            Inhalt
          </button>
          <button
            type="button"
            className="nav-btn"
            data-active={step === "practice" || step === "done"}
            disabled={!roundRunning}
            onClick={() => roundRunning && setStep("practice")}
          >
            <NavIcon name="practice" />
            Hausaufgabe
          </button>
          <button type="button" className="nav-btn" data-active={step === "teacher"} onClick={() => setStep("teacher")}>
            <NavIcon name="board" />
            Lehrkraft
          </button>
        </nav>
        <button type="button" className="nav-btn tool" data-open={logOpen} onClick={() => setLogOpen((open) => !open)}>
          <NavIcon name="log" />
          Protokoll
        </button>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">{today}</p>
            <h1>{pageTitle}</h1>
          </div>
          <div className="account">
            <div>
              <strong>Gast</strong>
              <span>Klasse {selection.grade}</span>
            </div>
            <span className="avatar" aria-hidden="true">
              G
            </span>
          </div>
        </header>

      {step === "setup" ? (
        <section className="panel">
          <p className="lede">
            Die nächste Hausaufgabe wird individuell. Zuerst die Klasse. Ab Klasse 5 kommt die Schulform dazu. Danach
            kannst du eine Priorität dazuschreiben.
          </p>
          <div className="form-grid">
            <div>
              <strong>Klasse</strong>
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
                <strong>Schulform</strong>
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
              Bundesland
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
              <strong>Fach</strong>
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
            Nutze keine echten Namen oder Antworten aus der Schule. Im kostenlosen Gemini-Tarif kann Google Eingaben
            zur Produktverbesserung nutzen. Aufgaben und Einschätzungen können falsch sein.
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => setStep("bias")}>
              Weiter zum Inhalt
            </button>
          </div>
        </section>
      ) : null}

      {step === "bias" ? (
        <section className="panel">
          <p className="eyebrow">
            {selection.bundesland}
            {selection.grade >= 5 ? ` · ${schoolLabel(selection.schoolType)}` : ""} · Klasse {selection.grade} ·{" "}
            {subjectLabel(selection.subject)}
          </p>
          <p className="lede">
            Diese Themen sind im Prototyp hinterlegt. Es ist kein amtlicher Lehrplan von {selection.bundesland}.
            {selection.grade >= 5
              ? "Bundesland und Schulform ändern den Anspruch und die Formulierung der Aufgaben."
              : "Das Bundesland ändert die Formulierung. Klasse 1–4 folgt dem Grundschulniveau."}
          </p>
          <div className="topics">
            {topics.map((topic) => (
              <span className="topic" key={topic.id}>
                {topic.label}
              </span>
            ))}
          </div>
          {selection.grade <= 4 ? (
            <p className="note">Klasse 1–4 folgt dem Grundschulniveau. Die Schulform prägt den Anspruch ab Klasse 5.</p>
          ) : null}
          {selection.subject === "biologie" && selection.grade <= 4 ? (
            <p className="note">Biologie ist in diesen Klassen als altersgemäße Naturthemen gefasst.</p>
          ) : null}
          {selection.subject === "englisch" && selection.grade <= 2 ? (
            <p className="note">Englisch in Klasse 1–2 sind einzelne Wörter und sehr kurze Aufgaben.</p>
          ) : null}
          <label className="field" style={{ marginTop: 22 }}>
            Was die Hausaufgabe enthalten soll
            <textarea
              value={homework}
              maxLength={1200}
              placeholder="Zum Beispiel: Brüche vergleichen und kürzen. Zwei Aufgaben aus dem Alltag. Keine Textaufgaben über eine Seite."
              onChange={(event) => setHomework(event.target.value)}
            />
          </label>
          <label className="field" style={{ marginTop: 22 }}>
            Priorität, optional
            <textarea
              value={bias}
              maxLength={600}
              placeholder="Zum Beispiel: kurze Sätze. Oder: erst das Vergleichen, dann das Kürzen."
              onChange={(event) => setBias(event.target.value)}
            />
          </label>
          <div className="file-box">
            <label className="secondary file-pick">
              {fileBusy ? "Gemini liest …" : "Datei lesen lassen"}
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
              PDF, Bild oder Textdatei bis 8 MB. Gemini liest Themen und Priorität. Keine echten Schülerdaten.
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
                  Datei entfernen
                </button>
              </div>
            ) : null}
            {fileError ? <p className="feedback" data-correct="false">{fileError}</p> : null}
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setStep("setup")}>
              Zurück
            </button>
            <button type="button" className="primary" onClick={startPractice} disabled={loading || fileBusy}>
              Hausaufgabe starten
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
                  Rechts stehen Zeit, Treffer und die Formulierung von Gemini. Der Stand bleibt nur in diesem Tab. Eine
                  Einschätzung kann falsch sein.
                </p>
                <div className="actions">
                  <button type="button" className="primary" onClick={reset}>
                    Neue Auswahl
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="eyebrow">
                  Klasse {selection.grade} · {subjectLabel(selection.subject)}
                </p>
                <p className="note">
                  Wer weniger kann, bekommt mehr Hilfe in der Aufgabe. Nicht jedes Kind hat Nachhilfe oder jemanden zu
                  Hause.
                </p>
                {feedback ? (
                  <div className="feedback" data-correct={feedback.correct}>
                    <strong>{feedback.correct ? "Das passt." : "Noch nicht ganz."}</strong>
                    <p>Deine Antwort: {feedback.answer}</p>
                    <p>{feedback.comment}</p>
                    {feedback.gradedBy === "model" ? <p>Bei einem freien Text kann die Einschätzung danebenliegen.</p> : null}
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
                        Nochmal versuchen
                      </button>
                    </div>
                  </div>
                ) : null}
                {loading ? (
                  <div className="loading">
                    <img src={publicPath("/dino.png")} alt="" />
                    <span>{exercise ? "GrAdIno schaut sich die Antwort an …" : "GrAdIno stellt die Aufgabe …"}</span>
                  </div>
                ) : null}
                {exercise ? (
                  <>
                    <p className="task" data-band={band(selection.grade)}>
                      {exercise.prompt}
                    </p>
                    {exercise.hint ? <p className="tip">Tipp: {exercise.hint}</p> : null}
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
                        Deine Antwort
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
                        Antwort prüfen
                      </button>
                      <button type="button" className="quiet" onClick={() => setStep("done")}>
                        Beenden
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
            onSelect={jumpToTopic}
          />
        </div>
      ) : null}

      {step === "teacher" ? <TeacherBoard attempts={attempts} grade={selection.grade} /> : null}

      {logOpen ? (
      <section className="log-panel">
        <div className="log-head">
          <p className="eyebrow">Gemini-Protokoll</p>
          <button type="button" className="quiet" onClick={() => setLogOpen(false)}>
            Zuklappen
          </button>
        </div>
        {logs.length === 0 ? (
            <p className="lede">Noch kein Aufruf. Hier erscheinen Modell, Dauer, Status und was Gemini geliefert hat.</p>
          ) : (
            <div className="log-list">
              {logs.map((entry, index) => (
                <article className="log-row" data-ok={entry.ok} key={`${entry.at}-${entry.action}-${index}`}>
                  <header>
                    <strong>{entry.action}</strong>
                    <span>{entry.ok ? "ok" : "Fehler"}</span>
                    <span>{entry.ms} ms</span>
                    <span>{entry.model}</span>
                  </header>
                  <p>{entry.note}</p>
                  <small>
                    {new Date(entry.at).toLocaleTimeString("de-DE")}
                    {entry.status ? ` · HTTP ${entry.status}` : ""}
                    {entry.tokensIn !== null ? ` · ${entry.tokensIn} Token rein` : ""}
                    {entry.tokensOut !== null ? ` · ${entry.tokensOut} Token raus` : ""}
                    {entry.promptChars ? ` · ${entry.promptChars} Zeichen Prompt` : ""}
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

function NavIcon({ name }: { name: "book" | "note" | "practice" | "log" | "board" }) {
  const path = {
    book: "M5 4.5h11a2 2 0 0 1 2 2V20H7.5A2.5 2.5 0 0 0 5 22.5V4.5Z M5 4.5A2.5 2.5 0 0 1 7.5 2H18v16",
    note: "M8 3.5h8l4 4V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z M16 3.5V8h4 M9 13h6 M9 17h4",
    practice: "M8 12.5 11 15.5 16.5 9 M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
    log: "M5 6h14 M5 12h14 M5 18h8",
    board: "M4 16l5-6 4 3 7-8 M4 20h16",
  }[name];
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
