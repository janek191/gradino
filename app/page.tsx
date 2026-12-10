"use client";

import { useEffect, useState } from "react";
import {
  SCHOOL_TYPES,
  STATES,
  SUBJECTS,
  schoolLabel,
  subjectLabel,
  topicsFor,
} from "@/data/curricula";
import { LearningPicture } from "@/components/LearningPicture";
import { HELP_LABEL, blankSkills } from "@/lib/pedagogy";
import type { Exercise, Feedback, Selection, Skill, TurnRequest, TurnResponse } from "@/lib/types";

const STORAGE_KEY = "gradino-session-v1";

type Step = "setup" | "bias" | "practice" | "done";

type Snapshot = {
  step: Step;
  selection: Selection;
  bias: string;
  skillState: Skill[];
  exercise: Exercise | null;
  feedback: Feedback | null;
  adaptationReason: string;
  recentPrompts: string[];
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
  const [step, setStep] = useState<Step>("setup");
  const [selection, setSelection] = useState<Selection>(initialSelection);
  const [bias, setBias] = useState("");
  const [skillState, setSkillState] = useState<Skill[]>([]);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [adaptationReason, setAdaptationReason] = useState("");
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<TurnRequest | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const saved = JSON.parse(raw) as Snapshot;
        if (saved.selection && saved.step) {
          setStep(saved.step);
          setSelection(saved.selection);
          setBias(saved.bias ?? "");
          setSkillState(saved.skillState ?? []);
          setExercise(saved.exercise ?? null);
          setFeedback(saved.feedback ?? null);
          setAdaptationReason(saved.adaptationReason ?? "");
          setRecentPrompts(saved.recentPrompts ?? []);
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
      skillState,
      exercise,
      feedback,
      adaptationReason,
      recentPrompts,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }, [ready, step, selection, bias, skillState, exercise, feedback, adaptationReason, recentPrompts]);

  const topics = topicsFor(selection.subject, selection.grade);

  async function callApi(payload: TurnRequest) {
    setPending(payload);
    setLoading(true);
    setError(null);
    setStep("practice");
    try {
      const response = await fetch("/api/next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as TurnResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Die Verbindung zu Gemini ist nicht gelungen.");
      }
      setSkillState(data.skillState);
      setExercise(data.exercise);
      setAdaptationReason(data.adaptationReason);
      setRecentPrompts((current) => [...current, data.exercise.prompt].slice(-4));
      setFeedback(data.feedback && payload.lastAnswer ? { ...data.feedback, answer: payload.lastAnswer } : null);
      setAnswer("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Die Verbindung ist fehlgeschlagen.");
    } finally {
      setLoading(false);
    }
  }

  function startPractice() {
    const skills = blankSkills(topics.map((topic) => topic.id));
    setSkillState(skills);
    setExercise(null);
    setFeedback(null);
    setAdaptationReason("");
    setRecentPrompts([]);
    setAnswer("");
    void callApi({
      selection,
      bias,
      skillState: skills,
      lastExercise: null,
      lastAnswer: null,
      recentPrompts: [],
    });
  }

  function submitAnswer() {
    if (!exercise || !answer.trim() || loading) return;
    void callApi({
      selection,
      bias,
      skillState,
      lastExercise: {
        topicId: exercise.topicId,
        prompt: exercise.prompt,
        type: exercise.type,
        choices: exercise.choices,
      },
      lastAnswer: answer.trim(),
      recentPrompts,
    });
  }

  function reset() {
    setStep("setup");
    setBias("");
    setSkillState([]);
    setExercise(null);
    setFeedback(null);
    setAdaptationReason("");
    setRecentPrompts([]);
    setAnswer("");
    setError(null);
    setPending(null);
  }

  if (!ready) {
    return (
      <main className="app">
        <p className="loading">GrAdIno wird geladen …</p>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="header">
        <div className="brand">
          <img className="dino" src="/dino.png" alt="" />
          <img className="word" src="/wordmark.png" alt="GrAdIno" />
        </div>
        <div className="steps">
          <span data-active={step === "setup"}>1 Auswahl</span>
          <span data-active={step === "bias"}>2 Anweisung</span>
          <span data-active={step === "practice" || step === "done"}>3 Übung</span>
        </div>
      </header>

      {step === "setup" ? (
        <section className="panel">
          <p className="eyebrow">Prototyp</p>
          <h1>Wähle, worauf geübt wird.</h1>
          <p className="lede">
            Fach, Klasse, Schulform und Bundesland legen den Beispiel-Lehrplan fest. Danach kannst du eine Priorität
            dazuschreiben. Die nächste Aufgabe passt sich nach jeder Antwort an.
          </p>
          <div className="grid">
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
              Weiter zur Anweisung
            </button>
          </div>
        </section>
      ) : null}

      {step === "bias" ? (
        <section className="panel">
          <p className="eyebrow">
            {selection.bundesland} · {schoolLabel(selection.schoolType)} · Klasse {selection.grade} ·{" "}
            {subjectLabel(selection.subject)}
          </p>
          <h1>Beispiel-Lehrplan</h1>
          <p className="lede">
            Diese Themen sind im Prototyp hinterlegt. Es ist kein amtlicher Lehrplan von {selection.bundesland}.
            Bundesland und Schulform ändern den Anspruch und die Formulierung der Aufgaben.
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
            Anweisung an das Tool
            <textarea
              value={bias}
              maxLength={600}
              placeholder="Zum Beispiel: mehr Alltagsaufgaben. Oder: Schwerpunkt Brüche. Oder: bitte kurze Sätze."
              onChange={(event) => setBias(event.target.value)}
            />
          </label>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setStep("setup")}>
              Zurück
            </button>
            <button type="button" className="primary" onClick={startPractice} disabled={loading}>
              Übung starten
            </button>
          </div>
        </section>
      ) : null}

      {step === "practice" || step === "done" ? (
        <div className="layout">
          <section className="panel">
            {step === "done" ? (
              <>
                <p className="eyebrow">Abschluss</p>
                <h1>Das Lernbild aus dieser Runde</h1>
                <p className="lede">
                  Der Stand bleibt nur in diesem Tab. Mit dem Schließen ist er weg. Eine Einschätzung der KI kann falsch
                  sein.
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
                {feedback ? (
                  <div className="feedback" data-correct={feedback.correct}>
                    <strong>{feedback.correct ? "Das passt." : "Noch nicht ganz."}</strong>
                    <p>Deine Antwort: {feedback.answer}</p>
                    <p>{feedback.comment}</p>
                    <p>KI-Einschätzung, sie kann falsch sein.</p>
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
                    <img src="/dino.png" alt="" />
                    <span>GrAdIno stellt die Aufgabe …</span>
                  </div>
                ) : null}
                {!loading && exercise ? (
                  <>
                    <p className="task" data-band={band(selection.grade)}>
                      {exercise.prompt}
                    </p>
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
                      <button type="button" className="primary" disabled={!answer.trim()} onClick={submitAnswer}>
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
          <LearningPicture subject={selection.subject} grade={selection.grade} skills={skillState} />
        </div>
      ) : null}
    </main>
  );
}
