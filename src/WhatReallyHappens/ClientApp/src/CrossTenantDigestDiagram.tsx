import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";

// Chapter 8's diagram: the digest, across tenants. John (InGen Dino) has signed up, but the digest gets his day through
// the API, and the API reads Graph as itself, with an application permission granted in KickAssDev only: the blue
// arrow, with the cross. "What we need" answers: the digest goes to Graph directly, with its own permission, granted
// in John's tenant (its enterprise app appears there), and its registration goes multi-tenant.

const graph = { x: 500, y: 75 };
const api = { x: 170, y: 290 };
const entra = { x: 830, y: 290 };
const digest = { x: 500, y: 500 };
const john = { x: -175, y: 498 };
const left = -340;

export function CrossTenantDigestDiagram() {
  const [state, setState] = useState<"hidden" | "shown" | "hiding">("hidden");
  const toggle = () => {
    if (state === "shown") {
      setState("hiding");
      window.setTimeout(() => setState("hidden"), 500);
    } else if (state === "hidden") {
      setState("shown");
    }
  };
  const shown = state === "shown";
  // On the API's arrow to Graph.
  const cross = { x: 313, y: 174 };
  const tenantTop = shown ? 225 : 420;

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 0 ${1000 - left} 580`} style={wideDiagram(1000 - left)} role="img"
        aria-label="The digest gets John's day through the API, and the API can't read InGen Dino's calendars">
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

        {/* The two tenants. John's grows for the digest's enterprise app. */}
        <rect className="azure-frame" x={30} y={225} width={950} height={335} rx={8} />
        <text className="azure-label" x={50} y={213}>KickAssDev</text>
        <rect className="azure-frame grows" x={left + 15} width={300} rx={8}
          style={{ y: `${tenantTop}px`, height: `${560 - tenantTop}px` }} />
        <text className="azure-label grows" x={left + 35} y={213} style={{ transform: `translateY(${tenantTop - 225}px)` }}>InGen Dino</text>

        {/* The digest's token, as before: dimmed. After "What we need": multi-tenant, in John's tenant. */}
        <Arrow kind={shown ? "done" : "dim"} from={[580, 455]} to={[712, 340]} both />
        {/* The API on behalf of the digest: works, for KickAssDev. */}
        <Arrow kind={shown ? "dim" : "done"} from={[420, 455]} to={[292, 342]} />
        <Arrow kind="dim" from={[292, 275]} to={[708, 275]} both />

        {/* The problem: the API reads Graph as itself, with a permission granted in KickAssDev only. */}
        <Arrow kind={shown ? "dim" : "hot"} from={[250, 244]} to={[376, 108]} />
        <g className={shown ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}
          style={shown ? { animationDelay: "0.5s" } : undefined}>
          {[45 + 42, 135 + 42].map((degrees) => {
            const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
            const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
            return <line key={degrees} x1={cross.x - dx} y1={cross.y - dy} x2={cross.x + dx} y2={cross.y + dy} />;
          })}
        </g>

        {/* After "What we need": the digest goes to Graph directly, with its own permission. */}
        {shown && <g className="mi-in"><Arrow kind="hot" from={[digest.x, digest.y - 45]} to={[graph.x, graph.y + 50]} /></g>}

        <Service x={graph.x} y={graph.y} lines={["Microsoft", "Graph API"]} lit />
        <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit={!shown} />
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit={shown} />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        <g className="person">
          <circle cx={john.x} cy={john.y - 28} r={17} />
          <path d={`M ${john.x - 30} ${john.y + 22} a 30 30 0 0 1 60 0 z`} />
          <text x={john.x} y={john.y + 49} textAnchor="middle">John</text>
        </g>

        {/* After "What we need": the digest's enterprise app in John's tenant, where Dennis grants it. */}
        {shown && (
          <g className="mi-in" style={{ animationDelay: "1s" }}>
            <g className="enterprise-app"><Service x={john.x} y={340} lines={["Kick-Ass Calendar Digest", "enterprise app"]} lit /></g>
          </g>
        )}

        {state !== "hidden" && (
          <g className={state === "hiding" ? "labels hiding" : "labels"}>
            <text className="arrow-label appear step-1" x={515} y={185} textAnchor="start">Calendars.Read</text>
            <text className="arrow-label appear step-2" x={800} y={425} textAnchor="middle">multi-tenant</text>
          </g>
        )}
      </svg>
      <div className="button-row diagram-buttons">
        <button className={shown ? "big dark" : "primary big"} onClick={toggle}>
          {shown ? "What we got" : "What we need"}
        </button>
      </div>
    </>
  );
}
