import { useState } from "react";

// Chapter 5's diagram, in three steps, one click each:
//   1. What we have: the digest holds a secret (the key) and sends it to Entra with client_credentials.
//   2. What we'd like: no key, no client_credentials from the digest (crossed out).
//   3. A managed identity: it lives next to the digest, in Azure. The digest asks it for a token (no secret), and it
//      gets the access token from Entra itself. The digest never talks to Entra.
// Same look as the other chapters' diagrams: lit boxes are what the step is about, the rest dimmed.

type Stage = 1 | 2 | 3;

const box = { width: 240, height: 90 };
const digest = { x: 190, y: 420 };
const identity = { x: 600, y: 420 };
const entra = { x: 830, y: 140 };
const api = { x: 190, y: 140 };

export function ManagedIdentityDiagram() {
  const [stage, setStage] = useState<Stage>(1);
  const next = () => setStage(stage === 3 ? 1 : ((stage + 1) as Stage));
  const label = stage === 1 ? "What we want" : stage === 2 ? "Managed identity" : "What we have";

  return (
    <>
      <svg className="service-diagram" viewBox="0 0 1000 580" role="img"
        aria-label={stage === 1 ? "The digest holds a secret and sends it to Entra"
          : stage === 2 ? "No secret in the digest, and no client credentials from it"
          : "In Azure, the digest asks its managed identity for a token, and the managed identity gets it from Entra"}>
        <defs>
          <marker id="mi-arrow-done" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head done" />
          </marker>
          <marker id="mi-arrow-hot" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head hot" />
          </marker>
          <marker id="mi-arrow-dim" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head dim" />
          </marker>
        </defs>

        {/* Done before: the digest calls the API. Not this chapter's business. */}
        <Arrow kind="dim" from={[digest.x, digest.y - 45]} to={[api.x, api.y + 52]} />

        {/* Step 3: Azure, around the digest and its managed identity. */}
        {stage === 3 && (
          <g className="mi-in">
            <rect className="azure-frame" x={45} y={335} width={720} height={185} rx={8} />
            <text className="azure-label" x={65} y={318}>Azure</text>
          </g>
        )}

        {/* Steps 1 and 2: the digest to Entra, with the secret. */}
        {stage !== 3 && (
          <>
            <Arrow kind="done" from={[digest.x + 122, digest.y - 30]} to={[entra.x - 122, entra.y + 40]} />
            <text className="arrow-label appear step-1" x={490} y={305} textAnchor="middle">client_credentials</text>
          </>
        )}
        {stage === 2 && <Cross x={490} y={296} />}

        {/* Step 3: the digest asks the managed identity, the managed identity asks Entra. */}
        {stage === 3 && (
          <g className="mi-in">
            <Arrow kind="hot" from={[digest.x + 122, digest.y]} to={[identity.x - 128, identity.y]} />
            <text className="arrow-label appear step-1" x={(digest.x + identity.x) / 2} y={digest.y - 16} textAnchor="middle">token?</text>
            <Arrow kind="done" from={[identity.x + 60, identity.y - 47]} to={[entra.x - 60, entra.y + 52]} />
            <text className="arrow-label appear step-2" x={738} y={292} textAnchor="start">access_token</text>
          </g>
        )}

        <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit={false} />
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        {stage === 3 && <g className="mi-in"><Service x={identity.x} y={identity.y} lines={["Managed", "identity"]} lit /></g>}

        {/* The secret the digest holds: gone in step 3. */}
        {stage !== 3 && <Key x={digest.x + 85} y={digest.y - 28} />}
        {stage === 2 && <Cross x={digest.x + 94} y={digest.y - 28} size={12} />}
      </svg>
      <div className="button-row diagram-buttons">
        <button className={stage === 3 ? "big dark" : "primary big"} onClick={next}>{label}</button>
      </div>
    </>
  );
}

function Service({ x, y, lines, lit }: { x: number; y: number; lines: string[]; lit: boolean }) {
  return (
    <g className={lit ? "service hot" : "service dim"}>
      <rect x={x - box.width / 2} y={y - box.height / 2} width={box.width} height={box.height} rx={4} />
      {lines.map((line, index) => (
        <text key={line} x={x} y={y + (index - (lines.length - 1) / 2) * 30 + 9} textAnchor="middle">{line}</text>
      ))}
    </g>
  );
}

const headLength = { dim: 7 * 3, done: 7 * 3, hot: 5 * 6 };

function Arrow({ kind, from, to }: { kind: "dim" | "done" | "hot"; from: [number, number]; to: [number, number] }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const shorten = headLength[kind] / Math.hypot(x2 - x1, y2 - y1);
  return (
    <line className={`arrow ${kind}`} x1={x1} y1={y1} x2={x2 - (x2 - x1) * shorten} y2={y2 - (y2 - y1) * shorten}
      markerEnd={`url(#mi-arrow-${kind})`} />
  );
}

// A key: a ring, a shaft, two teeth. Sits on the digest box's corner.
function Key({ x, y }: { x: number; y: number }) {
  return (
    <g className="key-icon" transform={`translate(${x} ${y}) scale(0.5)`}>
      <circle cx={0} cy={0} r={14} />
      <line x1={14} y1={0} x2={52} y2={0} />
      <line x1={40} y1={0} x2={40} y2={12} />
      <line x1={50} y1={0} x2={50} y2={10} />
    </g>
  );
}

// The red X, upright, like the other chapters' cross.
function Cross({ x, y, size = 22 }: { x: number; y: number; size?: number }) {
  const d = size;
  return (
    <g className="blocked mi-in">
      <line x1={x - d} y1={y - d} x2={x + d} y2={y + d} />
      <line x1={x - d} y1={y + d} x2={x + d} y2={y - d} />
    </g>
  );
}
