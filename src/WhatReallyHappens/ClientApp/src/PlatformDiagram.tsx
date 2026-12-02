import { useState } from "react";
import { Database, wideDiagram } from "./Diagram";
import { api, Arrow, digest, entra, left, Service, sql } from "./ManagedIdentityDiagram";

// Further right than in chapter 5, so IDENTITY_ENDPOINT fits between the digest and the managed identity.
const identity = { x: 690, y: 420 };
const frameRight = 855;

// Chapter 6's diagram: chapter 5's last picture, but on a laptop. The digest asks the platform for a token
// (IDENTITY_ENDPOINT, IDENTITY_HEADER), and there is no platform: that's the cross. "What we need" answers with how the
// laptop's stand-in gets the token anyway: a client_assertion, trusted through a federated credential. Nothing says
// Google: that's the surprise in the token.
export function PlatformDiagram() {
  // hidden → shown (the labels come in, the cross goes) → hiding → hidden, like the other chapters' diagrams.
  const [state, setState] = useState<"hidden" | "shown" | "hiding">("hidden");
  const toggle = () => {
    if (state === "shown") {
      setState("hiding");
      window.setTimeout(() => setState("hidden"), 500);
    } else if (state === "hidden") {
      setState("shown");
    }
  };
  const cross = { x: (digest.x + identity.x) / 2, y: digest.y };

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 0 ${1000 - left} 580`} style={wideDiagram(1000 - left)} role="img"
        aria-label="In Azure, the digest asks its managed identity for a token. Not yet: how the managed identity proves itself to Entra">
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

        <rect className="azure-frame" x={left + 10} y={335} width={frameRight - left - 10} height={185} rx={8} />
        <text className="azure-label" x={left + 30} y={318}>Azure</text>

        {/* Chapter 5, working: dimmed. */}
        <Arrow kind="dim" from={[digest.x, digest.y - 45]} to={[api.x, api.y + 52]} />
        <Arrow kind="dim" from={[digest.x - 122, digest.y]} to={[sql.x + 62, sql.y]} />

        {/* This chapter: the digest asks the platform. On a laptop there is no platform. */}
        <Arrow kind="hot" from={[digest.x + 122, digest.y]} to={[identity.x - 128, identity.y]} both />
        {/* A little smaller than the other labels: it's long, and it has to fit between the boxes. */}
        <text className="arrow-label note" style={{ fontSize: "22px" }} x={(digest.x + identity.x) / 2} y={digest.y - 26} textAnchor="middle">IDENTITY_ENDPOINT</text>
        <text className="arrow-label note" style={{ fontSize: "22px" }} x={(digest.x + identity.x) / 2} y={digest.y + 42} textAnchor="middle">IDENTITY_HEADER</text>

        {/* The managed identity to Entra: how the platform (and the laptop's stand-in) proves who it is. */}
        <Arrow kind="done" from={[identity.x + 60, identity.y - 47]} to={[entra.x - 40, entra.y + 52]} both />
        <g className={state === "shown" ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}>
          {/* Turned 30° to the right, so neither stroke runs along the arrow. */}
          {[45 + 30, 135 + 30].map((degrees) => {
            const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
            const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
            return <line key={degrees} x1={cross.x - dx} y1={cross.y - dy} x2={cross.x + dx} y2={cross.y + dy} />;
          })}
        </g>

        <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit={false} />
        <g className="service dim"><Database x={sql.x} y={sql.y} /><text x={sql.x} y={sql.y + 9} textAnchor="middle">SQL</text></g>
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        <Service x={identity.x} y={identity.y} lines={["Managed", "identity"]} lit />

        {state !== "hidden" && (
          <g className={state === "hiding" ? "labels hiding" : "labels"}>
            <text className="arrow-label appear step-1" x={738} y={262} textAnchor="end">client_assertion</text>
            <text className="arrow-label appear step-4" x={738} y={305} textAnchor="end">federated credential</text>
          </g>
        )}
      </svg>
      <div className="button-row diagram-buttons">
        <button className={state === "shown" ? "big dark" : "primary big"} onClick={toggle}>
          {state === "shown" ? "What we got" : "What we need"}
        </button>
      </div>
    </>
  );
}
