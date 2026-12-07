import { useEffect, useState } from "react";

// The services, the same picture as the PPTX: Graph on top, the API to the left, Entra to the right, the calendar app
// at the bottom. Each chapter says which arrows are done (white), not yet (dimmed) and its own (Frozen Blue, with a red
// cross until "What we need" shows how), and which labels answer it. Arrows to Entra point both ways: a request, and a
// token back.

// optional: only drawn when a chapter asks for it (the digest and its database, from chapter 4).
type Box = { x: number; y: number; label: string[]; optional?: boolean; database?: boolean };
const boxes: Record<string, Box> = {
  graph: { x: 500, y: 75, label: ["Microsoft", "Graph API"] },
  api: { x: 170, y: 290, label: ["Kick-Ass", "Calendar API"] },
  entra: { x: 830, y: 290, label: ["Entra"] },
  web: { x: 500, y: 500, label: ["Kick-Ass", "Calendar"] },
  digest: { x: 170, y: 500, label: ["Kick-Ass", "Calendar Digest"], optional: true },
  // Left of the digest, outside the usual picture: the diagram widens to the left when it's there.
  sql: { x: -100, y: 500, label: ["SQL"], optional: true, database: true },
};
const widenedLeft = -180;
const boxWidth = 240;
const boxHeight = 90;

// answered: what the arrow turns into once "What we need" is shown (chapter 3: the API to Entra turns white).
// third: what it turns into in an optional third step (chapter 4: the API's own client credentials).
export type DiagramArrow = { kind: "dim" | "done" | "hot"; from: [number, number]; to: [number, number]; answered?: "dim" | "done" | "hot"; third?: "dim" | "done" | "hot"; later?: boolean; afterCross?: boolean };
// afterCross: its "answered" change waits until the first cross has gone (chapter 4: the API to Graph comes in last).
// later: not drawn until "What we need" (chapter 4: the digest to Entra is part of the answer).

// An optional third step: its button, a second cross (shown in step 2, gone in step 3), and the labels it brings.
export type DiagramThird = { button: string; cross: { x: number; y: number }; crossTurn?: number; labels: DiagramLabel[] };
// step 1 and 2 come one after the other; step 3 comes in as the cross goes (timings in the CSS).
export type DiagramLabel = { text: string; x: number; y: number; anchor: "start" | "middle" | "end"; step: 1 | 2 | 3 };

export function ServiceDiagram({ ariaLabel, lit, extra = [], arrows, cross, crossTurn = 42, labels, notes = [], third }: {
  ariaLabel: string;
  lit: string[];
  extra?: string[];
  arrows: DiagramArrow[];
  cross: { x: number; y: number };
  // Degrees the X is turned, so neither stroke runs along the arrow. 0 is an upright X (for a straight up or down arrow).
  crossTurn?: number;
  labels: DiagramLabel[];
  // Labels that are always there (what an arrow carries today), not part of the "What we need" answer.
  notes?: Omit<DiagramLabel, "step">[];
  third?: DiagramThird;
}) {
  // hidden → shown (the slow sequence) → hiding (everything back at once, 0.5s) → hidden.
  const [state, setState] = useState<"hidden" | "shown" | "third" | "hiding">("hidden");
  const answered = state === "shown" || state === "third";
  const last = state === "third" || (state === "shown" && !third);
  // The first cross is gone (2.4s delay + 0.5s, see .blocked.leaving): the arrows marked afterCross change now.
  const [crossGone, setCrossGone] = useState(false);
  useEffect(() => {
    if (!answered) {
      setCrossGone(false);
      return;
    }
    const timer = window.setTimeout(() => setCrossGone(true), 3000);
    return () => window.clearTimeout(timer);
  }, [answered]);
  const toggle = () => {
    if (state === "shown" && third) {
      setState("third");
    } else if (state === "shown" || state === "third") {
      setState("hiding");
      window.setTimeout(() => setState("hidden"), 500);
    } else if (state === "hidden") {
      setState("shown");
    }
  };
  const stepClass = { 1: "step-1", 2: "step-2", 3: "step-4" };

  return (
    <>
      {/* Widened, it gets wider on the page too, so a box stays the same size as in the other chapters. */}
      <svg className={extra.includes("sql") ? "service-diagram wide" : "service-diagram"} viewBox={extra.includes("sql") ? `${widenedLeft} 0 ${1000 - widenedLeft} 580` : "0 0 1000 580"}
        style={extra.includes("sql") ? wideDiagram(1000 - widenedLeft) : undefined} role="img" aria-label={ariaLabel}>
        <defs>
          <marker id="arrow-dim" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head dim" />
          </marker>
          <marker id="arrow-done" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head done" />
          </marker>
          <marker id="arrow-hot" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head hot" />
          </marker>
        </defs>

        {arrows.map(({ answered: then, third: finally_, later, afterCross, ...arrow }, index) => (!later || answered) && (
          <Arrow key={index} {...arrow}
            kind={state === "third" && finally_ ? finally_ : answered && then && (!afterCross || crossGone) ? then : arrow.kind} />
        ))}

        {/* Not possible yet: a red cross over the chapter's own arrow. */}
        <g className={answered ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}
          style={state === "third" ? { opacity: 0 } : undefined}>
          {crossStrokes(cross, crossTurn).map(([x1, y1, x2, y2], index) => <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />)}
        </g>

        {/* The third step's problem: crossed in step 2, solved in step 3. */}
        {third && state === "shown" && (
          <g className="blocked mi-in" style={{ animationDelay: "3s" }}>
            {crossStrokes(third.cross, third.crossTurn ?? 42).map(([x1, y1, x2, y2], index) => <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />)}
          </g>
        )}

        {Object.entries(boxes).filter(([key, box]) => !box.optional || extra.includes(key)).map(([key, box]) => (
          <g key={key} className={lit.includes(key) ? "service hot" : "service dim"}>
            {box.database ? <Database x={box.x} y={box.y} /> : <rect x={box.x - boxWidth / 2} y={box.y - boxHeight / 2} width={boxWidth} height={boxHeight} rx={4} />}
            {box.label.map((line, index) => (
              <text key={line} x={box.x} y={box.y + (index - (box.label.length - 1) / 2) * 30 + 9} textAnchor="middle">{line}</text>
            ))}
          </g>
        ))}

        {notes.map((note) => (
          <text key={note.text} className="arrow-label note" x={note.x} y={note.y} textAnchor={note.anchor}>{note.text}</text>
        ))}

        {/* Labels last, on top of everything, with a halo in the page's colour so a line behind them doesn't cut them. */}
        {state !== "hidden" && (
          <g className={state === "hiding" ? "labels hiding" : "labels"}>
            {labels.map((label) => (
              <text key={label.text} className={`arrow-label appear ${stepClass[label.step]}`} x={label.x} y={label.y}
                textAnchor={label.anchor}>{label.text}</text>
            ))}
            {third && state === "third" && third.labels.map((label) => (
              <text key={label.text} className={`arrow-label appear ${stepClass[label.step]}`} x={label.x} y={label.y}
                textAnchor={label.anchor}>{label.text}</text>
            ))}
          </g>
        )}
      </svg>
      <div className="button-row diagram-buttons">
        <button className={last ? "big start-over" : "primary big"} onClick={toggle}>
          {last ? "Start over" : answered && third ? third.button : "What we need"}
        </button>
      </div>
    </>
  );
}

// Arrowhead sizes, in the line's own units: the marker's width times the stroke width (see the CSS).
const headLength = { dim: 7 * 3, done: 7 * 3, hot: 5 * 6 };

// A line that stops where its arrowhead starts, so the line never shows through the triangle. "to" is the tip.
function Arrow({ kind, from, to }: DiagramArrow) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const shorten = headLength[kind] / length;
  // Entra answers: an arrow to Entra is a request and a response (a token back), so it points both ways.
  const both = isEntra(to);
  return (
    <line className={`arrow ${kind}`} x1={both ? x1 + (x2 - x1) * shorten : x1} y1={both ? y1 + (y2 - y1) * shorten : y1}
      x2={x2 - (x2 - x1) * shorten} y2={y2 - (y2 - y1) * shorten}
      markerEnd={`url(#arrow-${kind})`} markerStart={both ? `url(#arrow-${kind})` : undefined} />
  );
}

// Within a few units of the Entra box.
function isEntra([x, y]: [number, number]): boolean {
  const entra = boxes.entra;
  return Math.abs(x - entra.x) <= boxWidth / 2 + 10 && Math.abs(y - entra.y) <= boxHeight / 2 + 10;
}

// The red cross's two strokes, worked out here rather than with an SVG rotate(): browsers don't agree on what a
// rotate() on a group turns around. Each stroke 51 long, turned from an upright X (42° unless the chapter says otherwise).
function crossStrokes(centre: { x: number; y: number }, turn: number) {
  return [45 + turn, 135 + turn].map((degrees) => {
    const radians = (degrees * Math.PI) / 180;
    const dx = Math.cos(radians) * 25.5;
    const dy = Math.sin(radians) * 25.5;
    return [centre.x - dx, centre.y - dy, centre.x + dx, centre.y + dy];
  });
}

// A database: a narrow, tall cylinder.
export const databaseWidth = 120;
const databaseHeight = 130;
export function Database({ x, y }: { x: number; y: number }) {
  const rx = databaseWidth / 2;
  const ry = 14;
  const top = y - databaseHeight / 2 + ry;
  const bottom = y + databaseHeight / 2 - ry;
  return (
    <>
      <path d={`M ${x - rx} ${top} L ${x - rx} ${bottom} A ${rx} ${ry} 0 0 0 ${x + rx} ${bottom} L ${x + rx} ${top}`} />
      <ellipse cx={x} cy={top} rx={rx} ry={ry} />
    </>
  );
}

// A widened diagram: as wide as its units, out past the page's own width if the window has room, so a box is the same
// size as in the other chapters.
export function wideDiagram(units: number) {
  return { width: `min(${units}px, calc(100vw - 2rem))` };
}
