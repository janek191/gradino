"use client";

import { useEffect, useRef, useState } from "react";
import { subjectLabel, topicsFor, type SubjectId } from "@/data/curricula";
import { boardsFor, type Place, type Rating, type SubjectBoard } from "@/lib/teacher";
import type { Attempt } from "@/lib/types";

const PLACE_TEXT: Record<Place, string> = {
  below: "is below the target line",
  on: "is on the target line",
  above: "is above the target line",
};

const RATING_TEXT: Record<Rating, string> = {
  gut: "Good",
  durchschnitt: "Average",
  schlecht: "Weak",
};

const CHART_HEIGHT = 240;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 36;

export function TeacherBoard({
  attempts,
  grade,
  showTarget = true,
}: {
  attempts: Attempt[];
  grade: number;
  showTarget?: boolean;
}) {
  const boards = boardsFor(attempts, grade);
  const homework = attempts.filter((attempt) => attempt.source !== "self");

  return (
    <div className="teacher">
      <p className="lede">
        {showTarget
          ? "Example group, one member: Guest. The line is a prototype measure for grade and subject, not a school grade. Own practice is not included."
          : "Your homework progress. There is no target line here. Own practice is listed separately and is not part of the homework."}
      </p>
      <section className="panel member">
        <p className="eyebrow">Example group</p>
        <h2>Guest</h2>
        <p className="lede">Grade {grade}. Only the answers in this tab count.</p>
      </section>
      <div className="teacher-list">
        {boards.map((board) => (
          <SubjectChart key={`${board.subject}-${board.grade}`} board={board} showTarget={showTarget} />
        ))}
      </div>
      <section className="panel">
        <h2>Task detail</h2>
        {homework.length === 0 ? <p className="lede">No finished homework task yet.</p> : null}
        <ul className="detail-list">
          {homework.map((attempt, index) => (
            <li key={`${attempt.topicId}-${attempt.at ?? index}`} data-correct={attempt.correct}>
              <strong>{topicName(attempt.topicId)}</strong>
              <span>{attempt.correct ? "Correct" : "Wrong"}</span>
              <small>
                {attempt.tries} {attempt.tries === 1 ? "try" : "tries"} · {attempt.seconds}s
              </small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function topicName(topicId: string): string {
  const match = /^(mathematik|deutsch|englisch|biologie)-(\d+)-/.exec(topicId);
  if (!match) return topicId;
  const subject = match[1] as SubjectId;
  const grade = Number(match[2]);
  return topicsFor(subject, grade).find((topic) => topic.id === topicId)?.label ?? topicId;
}

function SubjectChart({ board, showTarget }: { board: SubjectBoard; showTarget: boolean }) {
  const latest = board.points[board.points.length - 1];
  return (
    <section className="panel">
      <p className="eyebrow">
        {subjectLabel(board.subject)} · Grade {board.grade}
      </p>
      <h2>{subjectLabel(board.subject)}</h2>
      <p className="place" data-place={board.place ?? "empty"}>
        {showTarget && board.place && latest
          ? `Guest ${PLACE_TEXT[board.place]}. Score ${latest.score}, target ${board.target}.`
          : latest
            ? `Score ${latest.score}.`
            : "No finished homework task yet."}
      </p>
      <TrendChart board={board} showTarget={showTarget} />
    </section>
  );
}

function TrendChart({ board, showTarget }: { board: SubjectBoard; showTarget: boolean }) {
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
        {showTarget ? (
          <text x="48" y={targetY - 6} textAnchor="end" className="target-label">
            Target
          </text>
        ) : null}
      </svg>
      <div className="trend-plot">
        <div className="trend-scroll" ref={frame} onScroll={(event) => setScrollLeft(event.currentTarget.scrollLeft)}>
        <svg className="trend" width={plotWidth} height={CHART_HEIGHT} role="img" aria-label={chartLabel(board)}>
          {[0, 50, 100].map((mark) => (
            <line key={mark} x1="0" x2={plotWidth} y1={yFor(mark)} y2={yFor(mark)} className="grid-line" />
          ))}
          {showTarget ? <line x1="0" x2={plotWidth} y1={targetY} y2={targetY} className="target-line" /> : null}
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
            aria-label="Time axis"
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
              {new Date(active.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
            </small>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function chartLabel(board: SubjectBoard): string {
  const name = subjectLabel(board.subject as SubjectId);
  if (!board.place) return `${name}, grade ${board.grade}, no answers yet. Target line at ${board.target}.`;
  return `${name}, grade ${board.grade}. Guest ${PLACE_TEXT[board.place]}. Target line at ${board.target}.`;
}
