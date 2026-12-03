import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";

// Chapter 7's diagram: the same picture as chapters 1 to 3, inside Damon's tenant (KickAssDev). John, in another
// tenant (InGenDino), wants to sign in to the calendar app: the blue arrow, with the cross. "What we need" answers:
// the registrations go multi-tenant, sign-in goes through /organizations, and the app checks the tid.

const graph = { x: 500, y: 75 };
const api = { x: 170, y: 290 };
const entra = { x: 830, y: 290 };
const web = { x: 500, y: 500 };
// John: a person, not a service. In the middle of his tenant's frame.
const john = { x: -175, y: 490 };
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
  const cross = { x: 120, y: 500 };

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
        <rect className="azure-frame" x={left + 15} y={420} width={300} height={140} rx={8} />
        <text className="azure-label" x={left + 35} y={408}>InGen Dino</text>

        {/* Chapters 1 to 3, working for Damon: dimmed. */}
        <Arrow kind="dim" from={[580, 455]} to={[712, 340]} both />
        <Arrow kind="dim" from={[500, 455]} to={[500, 125]} />
        <Arrow kind="dim" from={[420, 455]} to={[292, 342]} />
        <Arrow kind="dim" from={[292, 275]} to={[708, 275]} both />
        <Arrow kind="dim" from={[250, 244]} to={[376, 108]} />

        {/* This chapter: John, from another tenant, signs in to the calendar app. */}
        <Arrow kind="hot" from={[john.x + 45, web.y]} to={[web.x - 122, web.y]} />
        <g className={state === "shown" ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}>
          <line x1={cross.x - 22} y1={cross.y - 22} x2={cross.x + 22} y2={cross.y + 22} />
          <line x1={cross.x - 22} y1={cross.y + 22} x2={cross.x + 22} y2={cross.y - 22} />
        </g>

        <Service x={graph.x} y={graph.y} lines={["Microsoft", "Graph API"]} lit={false} />
        <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit={false} />
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit={false} />
        <Service x={web.x} y={web.y} lines={["Kick-Ass", "Calendar"]} lit />
        <g className="person">
          <circle cx={john.x} cy={john.y - 28} r={17} />
          <path d={`M ${john.x - 30} ${john.y + 22} a 30 30 0 0 1 60 0 z`} />
          <text x={john.x} y={john.y + 55} textAnchor="middle">John</text>
        </g>

        {state !== "hidden" && (
          <g className={state === "hiding" ? "labels hiding" : "labels"}>
            <text className="arrow-label appear step-1" x={cross.x} y={cross.y - 18} textAnchor="middle">multi-tenant</text>
            <text className="arrow-label appear step-2" x={cross.x} y={cross.y + 40} textAnchor="middle">organizations</text>
            <text className="arrow-label appear step-4" x={cross.x} y={cross.y - 58} textAnchor="middle">tid</text>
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
