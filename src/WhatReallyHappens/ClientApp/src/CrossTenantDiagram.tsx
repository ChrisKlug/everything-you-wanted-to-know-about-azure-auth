import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";

// Chapter 7's diagram: the same picture as chapters 1 to 3, inside Damon's tenant (KickAssDev). John, in another
// tenant (InGenDino), opens the calendar app, and Entra won't sign him in: the blue arrow, with the cross. "What we need" answers:
// multi-tenant. The how (/organizations, the tid check) comes later, in code.

const graph = { x: 500, y: 75 };
const api = { x: 170, y: 290 };
const entra = { x: 830, y: 290 };
const web = { x: 500, y: 500 };
// John: a person, not a service. In the middle of his tenant's frame.
const john = { x: -175, y: 498 };
const left = -340;

export function CrossTenantDiagram() {
  const [state, setState] = useState<"hidden" | "shown" | "hiding">("hidden");
  const toggle = () => {
    if (state === "shown") {
      setState("hiding");
      window.setTimeout(() => setState("hidden"), 500);
    } else if (state === "hidden") {
      setState("shown");
    }
  };
  const cross = { x: 646, y: 397 };
  const tenantTop = state === "shown" ? 225 : 420;

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 0 ${1000 - left} 580`} style={wideDiagram(1000 - left)} role="img"
        aria-label="John, in InGenDino, signs in to the calendar app in KickAssDev. Not yet possible">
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

        {/* The two tenants. */}
        <rect className="azure-frame" x={30} y={225} width={950} height={335} rx={8} />
        <text className="azure-label" x={50} y={213}>KickAssDev</text>
        {/* John's tenant: just John to begin with, then (after "What we need") tall enough for the enterprise apps. */}
        <rect className="azure-frame grows" x={left + 15} width={300} rx={8}
          style={{ y: `${tenantTop}px`, height: `${560 - tenantTop}px` }} />
        <text className="azure-label grows" x={left + 35} y={213} style={{ transform: `translateY(${tenantTop - 225}px)` }}>InGen Dino</text>

        {/* Chapters 1 to 3, working for Damon: dimmed. */}
        <Arrow kind="dim" from={[500, 455]} to={[500, 125]} />
        {/* After "What we need": the calendar app calls its API for John too. */}
        <Arrow kind={state === "shown" ? "done" : "dim"} from={[420, 455]} to={[292, 342]} />
        {/* On-Behalf-Of. After "What we need": for John it goes to his own tenant, by the tid in his token. */}
        <Arrow kind={state === "shown" ? "done" : "dim"} from={[292, 275]} to={[708, 275]} both />
        <Arrow kind="dim" from={[250, 244]} to={[376, 108]} />

        {/* John, from another tenant, opens the calendar app: that works. */}
        <Arrow kind="done" from={[john.x + 45, web.y]} to={[web.x - 122, web.y]} />
        {/* This chapter: the calendar app sends him to Entra, and Entra says no (AADSTS50020: not in this tenant). */}
        <Arrow kind="hot" from={[580, 455]} to={[712, 340]} both />
        {/* One answer here, so the cross goes as soon as it's in (the rest are details for later). */}
        <g className={state === "shown" ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}
          style={state === "shown" ? { animationDelay: "0.5s" } : undefined}>
          {/* Turned 42°, like chapters 2 and 3: the arrow runs on the same slope. */}
          {[45 + 42, 135 + 42].map((degrees) => {
            const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
            const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
            return <line key={degrees} x1={cross.x - dx} y1={cross.y - dy} x2={cross.x + dx} y2={cross.y + dy} />;
          })}
        </g>

        <Service x={graph.x} y={graph.y} lines={["Microsoft", "Graph API"]} lit={false} />
        <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit={false} />
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit />
        <Service x={web.x} y={web.y} lines={["Kick-Ass", "Calendar"]} lit />
        <g className="person">
          <circle cx={john.x} cy={john.y - 28} r={17} />
          <path d={`M ${john.x - 30} ${john.y + 22} a 30 30 0 0 1 60 0 z`} />
          <text x={john.x} y={john.y + 49} textAnchor="middle">John</text>
        </g>

        {/* After "What we need": once John has signed in (and consented), the calendar app has an enterprise
            application in his tenant too, and so does its API. The registrations stay in KickAssDev. */}
        {state === "shown" && (
          <g className="mi-in" style={{ animationDelay: "1s" }}>
            {/* Two: the calendar app and its API (knownClientApplications makes it one consent). */}
            <g className="enterprise-app"><Service x={john.x} y={292} lines={["Kick-Ass Calendar", "Enterprise App"]} lit /></g>
            <g className="enterprise-app"><Service x={john.x} y={390} lines={["Kick-Ass Calendar API", "Enterprise App"]} lit /></g>
          </g>
        )}

        {state !== "hidden" && (
          <g className={state === "hiding" ? "labels hiding" : "labels"}>
            <text className="arrow-label appear step-1" x={800} y={425} textAnchor="middle">multi-tenant</text>
            <text className="arrow-label appear step-2" x={500} y={312} textAnchor="middle">tenant id</text>
          </g>
        )}
      </svg>
      <div className="button-row diagram-buttons">
        <button className={state === "shown" ? "big start-over" : "primary big"} onClick={toggle}>
          {state === "shown" ? "Start over" : "What we need"}
        </button>
      </div>
    </>
  );
}
