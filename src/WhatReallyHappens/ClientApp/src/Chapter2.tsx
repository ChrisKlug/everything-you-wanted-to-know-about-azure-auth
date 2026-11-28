import { useState } from "react";
import { Section } from "./Section";

// Chapter 2: one token, one audience. Starts with the problem: the calendar app now has to call its own API.
// The request steps come next (designed 2026-11-29); when they start, this section folds up like chapter 1's.
export function Chapter2() {
  return (
    <div className="chapter">
      <Section title="What we need to solve" newest>
        <ServiceDiagram />
      </Section>
    </div>
  );
}

type Box = { x: number; y: number; label: string[] };

// The same picture as the PPTX: Graph on top, the API to the left, Entra to the right, the calendar app at the bottom.
// Chapter 1's calls (to Entra and to Graph) and chapter 3's (the API to Graph) are dimmed. The call this chapter is
// about, the app to its own API, isn't.
const boxes: Record<string, Box> = {
  graph: { x: 500, y: 75, label: ["Microsoft", "Graph API"] },
  api: { x: 170, y: 290, label: ["Kick-Ass", "Calendar API"] },
  entra: { x: 830, y: 290, label: ["Entra"] },
  web: { x: 500, y: 500, label: ["Kick-Ass", "Calendar"] },
};
const boxWidth = 240;
const boxHeight = 90;

// The button answers the red cross, and hides the answer again: a refresh token from Entra (offline_access), and a token
// for the API (aud).
function ServiceDiagram() {
  // hidden → shown (the slow sequence) → hiding (everything back at once, 0.5s) → hidden.
  const [state, setState] = useState<"hidden" | "shown" | "hiding">("hidden");
  const answered = state === "shown";
  const toggle = () => {
    if (state === "shown") {
      setState("hiding");
      window.setTimeout(() => setState("hidden"), 500);
    } else if (state === "hidden") {
      setState("shown");
    }
  };
  return (
    <>
    <svg className="service-diagram" viewBox="0 0 1000 580" role="img"
      aria-label="The calendar app calls Entra and Microsoft Graph, and the API calls Graph (dimmed); the calendar app calls its own Kick-Ass Calendar API (highlighted)">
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

      {/* Chapter 1: signing in, and the profile picture. */}
      <Arrow kind="dim" from={[580, 455]} to={[712, 340]} />
      {/* Already in place: chapter 1 got the profile picture from Graph. */}
      <Arrow kind="done" from={[500, 455]} to={[500, 125]} />

      {/* Chapter 3, later: the API calls Graph for the user. */}
      <Arrow kind="dim" from={[250, 240]} to={[376, 108]} />

      {/* Chapter 2: the calendar app calls its own API. */}
      <Arrow kind="hot" from={[420, 455]} to={[292, 342]} />
      {/* Not possible yet: a red cross over the line. Turned 42°, so neither stroke runs along the arrow. */}
      <g className={state === "shown" ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}>
        {crossStrokes.map(([x1, y1, x2, y2], index) => <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />)}
      </g>

      {/* What we need, one step at a time: ask for a refresh token, send it back to Entra for a token for the API,
          that token's aud coming in as the cross goes. The timings are in the CSS. */}
      {state !== "hidden" && (
        <g className={state === "hiding" ? "labels hiding" : "labels"}>
          <text className="arrow-label appear step-1" x={800} y={407} textAnchor="middle">offline_access</text>
          <text className="arrow-label appear step-2" x={800} y={444} textAnchor="middle">refresh_token - API</text>
          <text className="arrow-label appear step-4" x={320} y={425} textAnchor="end">aud: API</text>
        </g>
      )}

      {Object.entries(boxes).map(([key, box]) => (
        <g key={key} className={key === "web" || key === "api" ? "service hot" : "service dim"}>
          <rect x={box.x - boxWidth / 2} y={box.y - boxHeight / 2} width={boxWidth} height={boxHeight} rx={4} />
          {box.label.map((line, index) => (
            <text key={line} x={box.x} y={box.y + (index - (box.label.length - 1) / 2) * 30 + 9} textAnchor="middle">{line}</text>
          ))}
        </g>
      ))}
    </svg>
    <div className="button-row diagram-buttons">
      <button className={answered ? "big dark" : "primary big"} onClick={toggle}>
        {answered ? "What we got" : "What we need"}
      </button>
    </div>
    </>
  );
}

// Arrowhead sizes, in the line's own units: the marker's width times the stroke width (see the CSS).
const headLength = { dim: 7 * 3, done: 7 * 3, hot: 5 * 6 };

// A line that stops where its arrowhead starts, so the line never shows through the triangle. "to" is the tip.
function Arrow({ kind, from, to }: { kind: "dim" | "done" | "hot"; from: [number, number]; to: [number, number] }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const shorten = headLength[kind] / length;
  return (
    <line className={`arrow ${kind}`} x1={x1} y1={y1} x2={x2 - (x2 - x1) * shorten} y2={y2 - (y2 - y1) * shorten}
      markerEnd={`url(#arrow-${kind})`} />
  );
}

// The red cross's two strokes, worked out here rather than with an SVG rotate(): browsers don't agree on what a
// rotate() on a group turns around. Centred on the middle of the app to API line, each stroke 51 long, turned 42°
// from an upright X so neither runs along the arrow.
const crossCentre = { x: 356, y: 398 };
const crossStrokes = [45 + 42, 135 + 42].map((degrees) => {
  const radians = (degrees * Math.PI) / 180;
  const dx = Math.cos(radians) * 25.5;
  const dy = Math.sin(radians) * 25.5;
  return [crossCentre.x - dx, crossCentre.y - dy, crossCentre.x + dx, crossCentre.y + dy];
});
