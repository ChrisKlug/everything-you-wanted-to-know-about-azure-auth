import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";

// Chapter 8's diagram, four steps, one click each:
//   1. Today: the digest is its managed identity. It calls the API, with the app role the MI holds (dotted). The API
//      reads KickAssDev's calendars, but not InGen Dino's (the cross).
//   2. Graph directly, with the MI? The API goes. Calendars.Read works in KickAssDev, but the MI only exists there:
//      the call to InGen Dino fails (the cross).
//   3. An app registration: multi-tenant, the digest signs in as it with the MI's token as credential (federated credential). Its Enterprise
//      App appears in InGen Dino, with Calendars.Read granted on it. The digest reads both tenants' calendars.
// Each tenant has its own calendars behind Graph. Entra isn't drawn: every token comes from it anyway.

type Stage = 1 | 2 | 3;

const kickassGraph = { x: 500, y: 85 };
// The managed identity left of the digest, under the API. The app registration goes above where the API was, clear of
// the digest's long arrow to InGen Dino.
const api = { x: 230, y: 290 };
// Level with the Enterprise App in InGen Dino.
const appRegistration = { x: 230, y: 300 };
const digest = { x: 560, y: 500 };
const identity = { x: 230, y: 500 };
const ingenGraph = { x: -175, y: 85 };
const enterpriseApp = { x: -175, y: 300 };
// The app registration has an enterprise app in its own tenant too: far right, level with the others.
const homeEnterpriseApp = { x: 780, y: 300 };
const people = { x: -175, y: 498 };
const left = -340;
const top = -45;

const labels: Record<Stage, string> = { 1: "Graph directly", 2: "App registration", 3: "Start over" };

export function CrossTenantDigestDiagram() {
  const [stage, setStage] = useState<Stage>(1);
  const next = () => setStage(stage === 3 ? 1 : ((stage + 1) as Stage));

  // Step 1: the API's arrow to InGen Dino's calendars, with the cross in its middle.
  const apiToIngen = { from: { x: 150, y: 243 }, to: { x: -57, y: 126 } };
  // From step 2: the digest straight to InGen Dino's calendars. Crossed in step 2.
  // Step 2: the MI's reach, towards InGen Dino's calendars, ending at KickAssDev's border (x = 30).
  const miFrom = { x: identity.x - 80, y: identity.y - 45 };
  const miToward = { x: ingenGraph.x + 122, y: ingenGraph.y + 35 };
  const mi2border = { from: miFrom, to: { x: 34, y: miFrom.y + ((miToward.y - miFrom.y) * (34 - miFrom.x)) / (miToward.x - miFrom.x) } };
  // From step 3: the digest to the app registration, from its top left to the app registration's bottom.
  const fedCred = { from: { x: digest.x - 100, y: digest.y - 45 }, to: { x: appRegistration.x + 70, y: appRegistration.y + 57 } };
  // Broken over the app registration: up to the bend, then to InGen Dino's calendars.
  const digestToIngen = { from: { x: digest.x - 12, y: digest.y - 45 }, bend: { x: 400, y: 205 }, to: { x: ingenGraph.x + 122, y: ingenGraph.y + 35 } };

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} ${top} ${1000 - left} ${580 - top}`} style={wideDiagram(1000 - left)} role="img"
        aria-label={stage === 1 ? "The digest, as its managed identity, gets everyone's day through the API, which can't read InGen Dino's calendars"
          : stage === 2 ? "The digest calls Graph directly, but its managed identity only exists in KickAssDev"
          : stage === 3 ? "A multi-tenant app registration, with the managed identity as its credential, and its enterprise app in InGen Dino"
          : "With Calendars.Read granted in InGen Dino, the digest reads both tenants' calendars"}>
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

        {/* The digest is its managed identity: every step. */}
        <Arrow kind="done" from={[digest.x - 122, digest.y]} to={[identity.x + 122, identity.y]} both />

        {/* Step 1: through the API, with the role the MI holds. */}
        {stage === 1 && (
          <>
            <Arrow kind="done" from={[480, 455]} to={[352, 342]} />
            <Arrow kind="done" from={[310, 244]} to={[430, 132]} />
            <Arrow kind="hot" from={[apiToIngen.from.x, apiToIngen.from.y]} to={[apiToIngen.to.x, apiToIngen.to.y]} />
            {/* The API's own Calendars.Read: fine in KickAssDev, removed by Dennis in InGen Dino (chapter 7). */}
            <text className="arrow-label note" style={{ fontSize: "20px" }} x={370} y={195} textAnchor="middle">Calendars.Read</text>
            <text className="arrow-label note" style={{ fontSize: "20px" }} x={(apiToIngen.from.x + apiToIngen.to.x) / 2}
              y={(apiToIngen.from.y + apiToIngen.to.y) / 2 + 7} textAnchor="middle">Calendars.Read</text>
            {/* On top of the label: Calendars.Read, crossed out. */}
            <Cross from={apiToIngen.from} to={apiToIngen.to} at={0.5} />
            <line className="permission-link" x1={identity.x} y1={identity.y - 45} x2={api.x} y2={api.y + 47} />
            <text className="arrow-label note" style={{ fontSize: "20px" }} x={identity.x} y={402} textAnchor="middle">KickAssCalendar.Read.All</text>
          </>
        )}

        {/* From step 2: Graph directly, both tenants. */}
        {stage >= 2 && (
          <g className="mi-in">
            {/* Straight in step 2; bent over the app registration once it's there. */}
            {stage === 2
              ? <Arrow kind="hot" from={[digestToIngen.from.x, digestToIngen.from.y]} to={[digestToIngen.to.x, digestToIngen.to.y]} />
              : <BrokenArrow kind="hot" points={[digestToIngen.from, digestToIngen.bend, digestToIngen.to]} />}
            <Arrow kind="done" from={[digest.x + 15, digest.y - 45]} to={[digest.x + 15, kickassGraph.y + 50]} />
          </g>
        )}

        {/* Step 2: in KickAssDev the MI can have Calendars.Read; in InGen Dino it doesn't exist. */}
        {stage === 2 && (
          <g className="mi-in">
            <line className="permission-link" x1={identity.x + 60} y1={identity.y - 45} x2={kickassGraph.x - 60} y2={kickassGraph.y + 45} />
            <text className="arrow-label note" style={{ fontSize: "20px" }} x={identity.x + 60 + (kickassGraph.x - 120 - identity.x) * 0.77}
              y={identity.y - 45 + (kickassGraph.y + 90 - identity.y) * 0.77 + 7} textAnchor="middle">Calendars.Read</text>
            {/* The MI stops at its own tenant's border: towards InGen Dino's calendars, and a red bar where it ends. */}
            <line className="permission-link" x1={mi2border.from.x} y1={mi2border.from.y} x2={mi2border.to.x} y2={mi2border.to.y} />
            <text className="arrow-label note" style={{ fontSize: "20px" }} x={(mi2border.from.x + mi2border.to.x) / 2}
              y={(mi2border.from.y + mi2border.to.y) / 2 + 7} textAnchor="middle">Calendars.Read</text>
            <line className="tenant-wall" x1={30} y1={mi2border.to.y - 32} x2={30} y2={mi2border.to.y + 32} />
            {/* Nothing in InGen Dino for the MI: the digest's call there fails. */}
            <Cross from={digestToIngen.from} to={digestToIngen.to} at={0.5} />
          </g>
        )}

        {/* From step 3: the app registration, with the MI's token as its credential. */}
        {stage >= 3 && (
          <g className="mi-in">
            {/* The digest signs in as the app registration, with the MI's token as its credential. */}
            <Arrow kind="done" from={[fedCred.from.x, fedCred.from.y]} to={[fedCred.to.x, fedCred.to.y]} />
            <text className="arrow-label appear step-1" style={{ fontSize: "20px" }} x={fedCred.from.x + (fedCred.to.x - fedCred.from.x) * 0.55}
              y={fedCred.from.y + (fedCred.to.y - fedCred.from.y) * 0.55 + 7} textAnchor="middle">federated credential</text>
          </g>
        )}

        {/* Step 3, with the Enterprise App: granted in InGen Dino. */}
        {stage === 3 && (
          <g className="mi-in" style={{ animationDelay: "1.2s" }}>
            <line className="permission-link" x1={enterpriseApp.x} y1={enterpriseApp.y - 57} x2={ingenGraph.x} y2={ingenGraph.y + 47} />
            <text className="arrow-label appear step-1" style={{ fontSize: "22px" }} x={enterpriseApp.x} y={200} textAnchor="middle">Calendars.Read</text>
          </g>
        )}

        <Service x={kickassGraph.x} y={kickassGraph.y} lines={["Graph API", "Calendars"]} lit />
        <Service x={ingenGraph.x} y={ingenGraph.y} lines={["Graph API", "Calendars"]} lit />
        {stage === 1 && <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit />}
        {stage >= 3 && (
          <g className="mi-in"><TwoLineBox x={appRegistration.x} y={appRegistration.y} name={["Kick-Ass", "Calendar Digest"]} note="App Registration" /></g>
        )}
        {stage >= 3 && (
          <g className="mi-in" style={{ animationDelay: "1.2s" }}>
            {/* The Enterprise App is the App Registration, in InGen Dino: linked, not a call. */}
            <line className="permission-link" x1={appRegistration.x - 120} y1={appRegistration.y} x2={enterpriseApp.x + 120} y2={enterpriseApp.y} />
            <TwoLineBox x={enterpriseApp.x} y={enterpriseApp.y} name={["Kick-Ass", "Calendar Digest"]} note="Enterprise App" />
            {/* And in KickAssDev: the same kind of grant, in the app registration's own tenant. */}
            <line className="permission-link" x1={appRegistration.x + 120} y1={appRegistration.y} x2={homeEnterpriseApp.x - 120} y2={homeEnterpriseApp.y} />
            <line className="permission-link" x1={homeEnterpriseApp.x - 40} y1={homeEnterpriseApp.y - 55} x2={kickassGraph.x + 122} y2={kickassGraph.y + 20} />
            <text className="arrow-label note" style={{ fontSize: "20px" }} x={(homeEnterpriseApp.x - 40 + kickassGraph.x + 122) / 2}
              y={(homeEnterpriseApp.y - 55 + kickassGraph.y + 20) / 2 + 7} textAnchor="middle">Calendars.Read</text>
            <TwoLineBox x={homeEnterpriseApp.x} y={homeEnterpriseApp.y} name={["Kick-Ass", "Calendar Digest"]} note="Enterprise App" />
          </g>
        )}
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        <Service x={identity.x} y={identity.y} lines={["Managed", "Identity"]} lit />
        <Person x={people.x - 70} y={people.y} name="John" />
        <Person x={people.x + 70} y={people.y} name="Dennis" />
      </svg>
      <div className="button-row diagram-buttons">
        <button className={stage === 3 ? "big start-over" : "primary big"} onClick={next}>{labels[stage]}</button>
      </div>
    </>
  );
}

// A box with a two-line name and, small underneath, what kind of thing it is ("App Registration", "Enterprise App").
export function TwoLineBox({ x, y, name, note }: { x: number; y: number; name: [string, string]; note: string }) {
  return (
    <g className="service hot">
      <rect x={x - 120} y={y - 55} width={240} height={110} rx={4} />
      <text x={x} y={y - 16} textAnchor="middle">{name[0]}</text>
      <text x={x} y={y + 14} textAnchor="middle">{name[1]}</text>
      <text className="service-note" x={x} y={y + 42} textAnchor="middle">{note}</text>
    </g>
  );
}

// The red X on a line, at a fraction of the way along it, with its strokes at 45° to the line.
function Cross({ from, to, at }: { from: { x: number; y: number }; to: { x: number; y: number }; at: number }) {
  const x = from.x + (to.x - from.x) * at;
  const y = from.y + (to.y - from.y) * at;
  const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  return (
    <g className="blocked">
      {[angle + 45, angle + 135].map((degrees) => {
        const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
        const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
        return <line key={degrees} x1={x - dx} y1={y - dy} x2={x + dx} y2={y + dy} />;
      })}
    </g>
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

// An arrow with a bend in it, to go round a box. The last stretch stops where its arrowhead starts.
function BrokenArrow({ kind, points }: { kind: "done" | "hot"; points: { x: number; y: number }[] }) {
  const head = kind === "hot" ? 5 * 6 : 7 * 3;
  const last = points[points.length - 1];
  const before = points[points.length - 2];
  const length = Math.hypot(last.x - before.x, last.y - before.y);
  const end = { x: last.x - ((last.x - before.x) * head) / length, y: last.y - ((last.y - before.y) * head) / length };
  const d = [...points.slice(0, -1), end].map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  return <path className={`arrow ${kind}`} fill="none" strokeLinejoin="round" d={d} markerEnd={`url(#mi-arrow-${kind})`} />;
}
