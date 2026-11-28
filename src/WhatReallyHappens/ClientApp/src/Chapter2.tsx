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

function ServiceDiagram() {
  return (
    <svg className="service-diagram" viewBox="0 0 1000 580" role="img"
      aria-label="The calendar app calls Entra and Microsoft Graph, and the API calls Graph (dimmed); the calendar app calls its own Kick-Ass Calendar API (highlighted)">
      <defs>
        <marker id="arrow-dim" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head dim" />
        </marker>
        <marker id="arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head hot" />
        </marker>
      </defs>

      {/* Chapter 1: signing in, and the profile picture. */}
      <line className="arrow dim" x1={580} y1={455} x2={712} y2={340} markerEnd="url(#arrow-dim)" />
      <line className="arrow dim" x1={500} y1={455} x2={500} y2={125} markerEnd="url(#arrow-dim)" />

      {/* Chapter 3, later: the API calls Graph for the user. */}
      <line className="arrow dim" x1={250} y1={240} x2={376} y2={108} markerEnd="url(#arrow-dim)" />

      {/* Chapter 2: the calendar app calls its own API. */}
      <line className="arrow hot" x1={420} y1={455} x2={292} y2={342} markerEnd="url(#arrow-hot)" />
      <text className="arrow-label" x={300} y={420}>?</text>

      {Object.entries(boxes).map(([key, box]) => (
        <g key={key} className={key === "web" || key === "api" ? "service hot" : "service dim"}>
          <rect x={box.x - boxWidth / 2} y={box.y - boxHeight / 2} width={boxWidth} height={boxHeight} rx={4} />
          {box.label.map((line, index) => (
            <text key={line} x={box.x} y={box.y + (index - (box.label.length - 1) / 2) * 30 + 9} textAnchor="middle">{line}</text>
          ))}
        </g>
      ))}
    </svg>
  );
}
