"use client";

import { useEffect, useRef, useState } from "react";
import { subjectLabel, type SubjectId } from "@/data/curricula";
import { boardsFor, type Place, type Rating, type SubjectBoard } from "@/lib/teacher";
import type { Attempt } from "@/lib/types";

const PLACE_TEXT: Record<Place, string> = {
  below: "liegt unter der Ziellinie",
  on: "liegt auf der Ziellinie",
  above: "liegt über der Ziellinie",
};

const RATING_TEXT: Record<Rating, string> = {
  gut: "Gut",
  durchschnitt: "Durchschnittlich",
  schlecht: "Schlecht",
};

const CHART_HEIGHT = 240;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 36;

export function TeacherBoard({ attempts, grade }: { attempts: Attempt[]; grade: number }) {
  const boards = boardsFor(attempts, grade);

  return (
    <div className="teacher">
      <p className="lede">
        Beispielgruppe, ein Mitglied: Gast. Hier siehst du, wo die Lücken liegen, weil die Hausaufgabe das sonst nicht
        zurückmeldet. Die Ziellinie ist ein Prototyp-Maß für Klasse und Fach, keine Note. Jede abgeschlossene Antwort
        in dieser Sitzung verschiebt den Stand.
      </p>
      <section className="panel member">
        <p className="eyebrow">Beispielgruppe</p>
        <h2>Gast</h2>
        <p className="lede">Klasse {grade}. Nur die Antworten aus diesem Tab zählen.</p>
      </section>
      <div className="teacher-list">
        {boards.map((board) => (
          <SubjectChart key={`${board.subject}-${board.grade}`} board={board} />
        ))}
      </div>
    </div>
  );
}

function SubjectChart({ board }: { board: SubjectBoard }) {
  const latest = board.points[board.points.length - 1];
  return (
    <section className="panel">
      <p className="eyebrow">
        {subjectLabel(board.subject)} · Klasse {board.grade}
      </p>
      <h2>{subjectLabel(board.subject)}</h2>
      <p className="place" data-place={board.place ?? "empty"}>
        {board.place && latest
          ? `Gast ${PLACE_TEXT[board.place]}. Stand ${latest.score}, Ziel ${board.target}.`
          : "Noch keine abgeschlossene Aufgabe. Die Ziellinie zeigt schon die Erwartung."}
      </p>
      <TrendChart board={board} />
    </section>
  );
}

function TrendChart({ board }: { board: SubjectBoard }) {
  const frame = useRef<HTMLDivElement>(null);
  const [viewWidth, setViewWidth] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const plotHeight = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;
  const yFor = (score: number) => PLOT_TOP + ((100 - score) / 100) * plotHeight;
  const slot = 150;
  const pad = 28;
  const scrollWidth = Math.max(180, viewWidth);
  const plotWidth = Math.max(scrollWidth, Math.max(board.points.length, 1) * slot + pad);
  const xFor = (index: number) => {
    if (board.points.length <= 1) return plotWidth / 2;
    return pad + (index / (board.points.length - 1)) * (plotWidth - pad * 2);
  };
  const targetY = yFor(board.target);
  const line = board.points.map((point, index) => `${xFor(index)},${yFor(point.score)}`).join(" ");
  const active = hover !== null ? board.points[hover] : null;
  const activeX = hover !== null ? xFor(hover) : 0;
  const activeY = active ? yFor(active.score) : 0;
  const tipX = activeX - scrollLeft;
  const overflow = plotWidth > viewWidth + 4;
  const showTip = Boolean(active) && tipX > 20 && tipX < viewWidth - 20;

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const measure = () => setViewWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    node.scrollLeft = node.scrollWidth;
    setScrollLeft(node.scrollLeft);
  }, [board.points.length, plotWidth]);

  return (
    <div className="trend-frame">
      <svg className="trend-y" viewBox={`0 0 52 ${CHART_HEIGHT}`} aria-hidden="true">
        {[0, 50, 100].map((mark) => (
          <text key={mark} x="48" y={yFor(mark) + 4} textAnchor="end">
            {mark}
          </text>
        ))}
        <text x="48" y={targetY - 6} textAnchor="end" className="target-label">
          Ziel
        </text>
      </svg>
      <div className="trend-plot">
        <div className="trend-scroll" ref={frame} onScroll={(event) => setScrollLeft(event.currentTarget.scrollLeft)}>
        <svg className="trend" width={plotWidth} height={CHART_HEIGHT} role="img" aria-label={chartLabel(board)}>
          {[0, 50, 100].map((mark) => (
            <line key={mark} x1="0" x2={plotWidth} y1={yFor(mark)} y2={yFor(mark)} className="grid-line" />
          ))}
          <line x1="0" x2={plotWidth} y1={targetY} y2={targetY} className="target-line" />
          {line ? <polyline points={line} className="score-line" /> : null}
          {board.points.map((point, index) => (
            <g key={`${point.at}-${index}`}>
              <text x={xFor(index)} y={CHART_HEIGHT - 12} textAnchor="middle">
                {new Date(point.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
              </text>
              <circle
                className="score-hit"
                cx={xFor(index)}
                cy={yFor(point.score)}
                r="12"
                fill="transparent"
                tabIndex={0}
                aria-label={`${point.topicLabel}, ${RATING_TEXT[point.rating]}`}
                onMouseEnter={() => setHover(index)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(null)}
                onClick={() => setHover((current) => (current === index ? null : index))}
              />
              <circle cx={xFor(index)} cy={yFor(point.score)} r="5" className="score-dot" data-rating={point.rating} />
            </g>
          ))}
        </svg>
        </div>
        {overflow ? (
          <input
            className="time-scroll"
            type="range"
            min={0}
            max={Math.max(0, plotWidth - viewWidth)}
            value={Math.min(scrollLeft, Math.max(0, plotWidth - viewWidth))}
            aria-label="Zeitachse"
            onChange={(event) => {
              const next = Number(event.target.value);
              if (frame.current) frame.current.scrollLeft = next;
              setScrollLeft(next);
            }}
          />
        ) : null}
        {showTip && active ? (
          <div
            className="trend-tip"
            data-rating={active.rating}
            style={{
              left: Math.min(Math.max(tipX, 90), Math.max(90, viewWidth - 90)),
              top: activeY,
              transform: activeY > 78 ? "translate(-50%, calc(-100% - 14px))" : "translate(-50%, 16px)",
            }}
          >
            <strong>{active.topicLabel}</strong>
            <span>{RATING_TEXT[active.rating]}</span>
            <small>
              {new Date(active.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
            </small>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function chartLabel(board: SubjectBoard): string {
  const name = subjectLabel(board.subject as SubjectId);
  if (!board.place) return `${name}, Klasse ${board.grade}, noch ohne Antworten. Ziellinie bei ${board.target}.`;
  return `${name}, Klasse ${board.grade}. Gast ${PLACE_TEXT[board.place]}. Ziellinie bei ${board.target}.`;
}
