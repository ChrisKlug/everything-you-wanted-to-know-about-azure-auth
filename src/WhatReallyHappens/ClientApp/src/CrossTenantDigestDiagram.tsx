import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";

// Chapter 8's diagram: the digest, across tenants. Each tenant has its own calendars behind Graph. The digest gets
// everyone's day through the API, and the API reads Graph as itself, with an application permission granted in
// KickAssDev only: KickAssDev's calendars work (white), InGen Dino's don't (blue, with the cross, over the tenant
// border). "What we need" answers: the digest goes to InGen Dino's calendars itself, with its own Calendars.Read
// granted there (its enterprise app appears), and its registration goes multi-tenant.

const api = { x: 170, y: 290 };
const entra = { x: 830, y: 290 };
const digest = { x: 500, y: 500 };
const kickassGraph = { x: 500, y: 85 };
// Both tenants' calendars at the top, side by side. John and Dennis at the bottom of theirs.
const ingenGraph = { x: -175, y: 85 };
const john = { x: -175, y: 498 };
const left = -340;
const top = -45;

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
  // In the middle of the API's arrow to InGen Dino's calendars, with its strokes at 45° to the line either way.
  const blockedFrom = { x: 90, y: 243 };
  const blockedTo = { x: -57, y: 126 };
  const cross = { x: (blockedFrom.x + blockedTo.x) / 2, y: (blockedFrom.y + blockedTo.y) / 2 };
  const lineAngle = (Math.atan2(blockedTo.y - blockedFrom.y, blockedTo.x - blockedFrom.x) * 180) / Math.PI;

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} ${top} ${1000 - left} ${580 - top}`} style={wideDiagram(1000 - left)} role="img"
        aria-label="The digest gets everyone's day through the API. The API reads KickAssDev's calendars, but not InGen Dino's">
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

        {/* The two tenants, each with its own calendars. */}
        <rect className="azure-frame" x={30} y={20} width={950} height={540} rx={8} />
        <text className="azure-label" x={50} y={8}>KickAssDev</text>
        <rect className="azure-frame" x={left + 15} y={20} width={300} height={540} rx={8} />
        <text className="azure-label" x={left + 35} y={8}>InGen Dino</text>

        {/* The digest asks the API for each subscriber's day. */}
        {!shown && <Arrow kind="done" from={[420, 455]} to={[292, 342]} />}
        {/* The digest's token. After "What we need": multi-tenant, in John's tenant too. */}
        <Arrow kind={shown ? "done" : "dim"} from={[580, 455]} to={[712, 340]} both />
        {!shown && <Arrow kind="dim" from={[292, 275]} to={[708, 275]} both />}

        {/* The API reads Graph as itself: KickAssDev's calendars, yes. InGen Dino's, no. */}
        {/* After "What we need" the API isn't part of it any more: it goes. */}
        {!shown && <Arrow kind="done" from={[250, 244]} to={[376, 130]} />}
        {!shown && <Arrow kind="hot" from={[blockedFrom.x, blockedFrom.y]} to={[blockedTo.x, blockedTo.y]} />}
        <g className={shown ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}
          style={shown ? { animationDelay: "0.5s" } : undefined}>
          {[lineAngle + 45, lineAngle + 135].map((degrees) => {
            const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
            const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
            return <line key={degrees} x1={cross.x - dx} y1={cross.y - dy} x2={cross.x + dx} y2={cross.y + dy} />;
          })}
        </g>

        {/* After "What we need": the digest reads InGen Dino's calendars itself, with its own permission there. */}
        {/* After "What we need": the digest reads KickAssDev's calendars itself too. */}
        {shown && <g className="mi-in"><Arrow kind="done" from={[digest.x, digest.y - 45]} to={[kickassGraph.x, kickassGraph.y + 50]} /></g>}

        {/* Straight to InGen Dino's calendars, now the API is out of the way. */}
        {shown && <g className="mi-in"><Arrow kind="hot" from={[digest.x - 122, digest.y - 42]} to={[ingenGraph.x + 122, ingenGraph.y + 35]} /></g>}
        {/* Where the permission lives: on the digest's enterprise app, in InGen Dino. A link, not a call. */}
        {shown && (
          <g className="mi-in" style={{ animationDelay: "1s" }}>
            <line className="permission-link" x1={john.x} y1={243} x2={john.x} y2={ingenGraph.y + 47} />
          </g>
        )}

        <Service x={kickassGraph.x} y={kickassGraph.y} lines={["Graph API", "Calendars"]} lit />
        <Service x={ingenGraph.x} y={ingenGraph.y} lines={["Graph API", "Calendars"]} lit />
        {!shown && <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit />}
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit={shown} />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        {/* Both subscribers: John and Dennis. */}
        <Person x={john.x - 70} y={john.y} name="John" />
        <Person x={john.x + 70} y={john.y} name="Dennis" />

        {/* After "What we need": the digest's enterprise app in John's tenant, where Dennis grants it. */}
        {shown && (
          <g className="mi-in" style={{ animationDelay: "1s" }}>
            {/* The same name as the digest's own box, with "enterprise app" small underneath. A bit taller than a box. */}
            <g className="service hot">
              <rect x={john.x - 120} y={300 - 55} width={240} height={110} rx={4} />
              <text x={john.x} y={300 - 16} textAnchor="middle">Kick-Ass</text>
              <text x={john.x} y={300 + 14} textAnchor="middle">Calendar Digest</text>
              <text className="service-note" x={john.x} y={300 + 42} textAnchor="middle">Enterprise App</text>
            </g>
          </g>
        )}

        {state !== "hidden" && (
          <g className={state === "hiding" ? "labels hiding" : "labels"}>
            <text className="arrow-label appear step-4" style={{ fontSize: "22px" }} x={john.x} y={200} textAnchor="middle">Calendars.Read</text>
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

// A person: a head and shoulders, with the name under.
function Person({ x, y, name }: { x: number; y: number; name: string }) {
  return (
    <g className="person">
      <circle cx={x} cy={y - 28} r={17} />
      <path d={`M ${x - 30} ${y + 22} a 30 30 0 0 1 60 0 z`} />
      <text x={x} y={y + 49} textAnchor="middle">{name}</text>
    </g>
  );
}
