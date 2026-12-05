import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";
import { TwoLineBox } from "./CrossTenantDigestDiagram";

// Chapter 9's diagram: the calls, in three steps. Each sign-in is to the identity it's for, with that identity's own
// federated credential: the token service signs in as the managed identity, the digest as its app registration.
//   1. Chapter 6, on the laptop: the digest gets the managed identity's access token from the token service, which signs
//      in as the managed identity with the Google id_token. The digest uses that token to talk to Entra.
//   2. Chapter 8: the digest uses that access token as the client_assertion for its app registration. Not allowed: the
//      token was retrieved using a federated credential (the asterisk, and the legend). The arrow to Entra goes dim.
//   3. What works on the laptop: for api://AzureADTokenExchange the token service hands back the Google ID token itself,
//      and the app registration trusts Google. One assertion; the managed identity isn't involved.

const digest = { x: 0, y: 480 };
const tokenService = { x: 900, y: 480 };
const registration = { x: 0, y: 130 };
const entra = { x: 450, y: 130 };
const identity = { x: 900, y: 130 };
const left = -260;
const width = 1420;

// A label on an arrow: level, centred on a point along it, sitting on the line (the page-coloured outline cuts it).
// note: a second line under it, such as "Google Id Token". at: how far along the arrow, from its start.
function OnArrow({ from, to, className, note, at = 0.5, children }: {
  from: [number, number]; to: [number, number]; className: string; note?: React.ReactNode; at?: number; children: React.ReactNode;
}) {
  const x = from[0] + (to[0] - from[0]) * at;
  // Two lines: centred on the point together.
  const y = from[1] + (to[1] - from[1]) * at + 8 - (note ? 19 : 0);
  return (
    <>
      <text className={className} style={{ fontSize: "24px" }} x={x} y={y} textAnchor="middle">{children}</text>
      {note && <text className={className} style={{ fontSize: "24px" }} x={x} y={y + 38} textAnchor="middle">{note}</text>}
    </>
  );
}

// The asterisk: a token retrieved using a federated credential. Raised, like <sup>.
const star = <tspan baselineShift="super" fontSize="0.75em">*</tspan>;

type Stage = 1 | 2 | 3;

// The legend for the asterisk. Chapter 9 puts it at the bottom right, level with its Next button.
export function ChainLegend() {
  return <span className="diagram-legend"><sup>*</sup> retrieved using a federated credential</span>;
}

export function ChainDiagram() {
  const [stage, setStage] = useState<Stage>(1);
  // Straight up: the digest to its app registration, the token service to the managed identity. And the digest to Entra.
  const digestToRegistration = { from: [digest.x, digest.y - 47] as [number, number], to: [registration.x, registration.y + 57] as [number, number] };
  const tokenServiceToIdentity = { from: [tokenService.x, tokenService.y - 47] as [number, number], to: [identity.x, identity.y + 47] as [number, number] };
  const digestToEntra = { from: [digest.x + 120, digest.y - 47] as [number, number], to: [entra.x, entra.y + 47] as [number, number] };
  // In the middle, on top of the label, its strokes at 45° to the line (like the other chapters' crosses).
  const crossAt = { x: digestToRegistration.from[0], y: (digestToRegistration.from[1] + digestToRegistration.to[1]) / 2 };

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 60 ${width} 485`} style={wideDiagram(width)} role="img"
        aria-label={stage === 1
          ? "The digest gets the managed identity's access token from the token service, which signs in with the Google id_token, and uses it to talk to Entra"
          : stage === 2 ? "The digest uses the managed identity's access token as the client_assertion for its app registration. Not allowed: it was retrieved using a federated credential"
          : "The token service hands over the Google ID token itself, and the digest uses it as the client_assertion for its app registration"}>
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

        {/* The digest gets the managed identity's access token from the token service. */}
        {/* Step 3: for api://AzureADTokenExchange, the Google ID token itself. */}
        <Arrow kind={stage === 3 ? "hot" : "done"} from={[digest.x + 122, digest.y]} to={[tokenService.x - 122, tokenService.y]} both />
        {stage !== 1 ? (
          <>
            {/* Steps 2 and 3: what the digest asks for, above; what it gets, under. */}
            <text key="resource" className="arrow-label note" style={{ fontSize: "24px" }}
              x={(digest.x + tokenService.x) / 2} y={digest.y - 16} textAnchor="middle">api://AzureADTokenExchange</text>
            <text key={stage === 3 ? "google" : "access-under"} className="arrow-label appear step-1" style={{ fontSize: "24px" }}
              x={(digest.x + tokenService.x) / 2} y={digest.y + 36} textAnchor="middle">{stage === 3 ? "Google Id Token" : <>access_token{star}</>}</text>
          </>
        ) : (
          <text key="access" className="arrow-label note" style={{ fontSize: "24px" }}
            x={(digest.x + tokenService.x) / 2} y={digest.y - 16} textAnchor="middle">access_token{star}</text>
        )}

        {/* The token service signs in as the managed identity, with the Google id_token. */}
        {/* Not used in step 3. */}
        <Arrow kind={stage === 3 ? "dim" : "done"} from={tokenServiceToIdentity.from} to={tokenServiceToIdentity.to} both />
        <g style={stage === 3 ? { opacity: 0.35 } : undefined}>
          <OnArrow className="arrow-label note" from={tokenServiceToIdentity.from} to={tokenServiceToIdentity.to}
            note="Google Id Token">client_assertion</OnArrow>
        </g>

        {/* Step 1: with the token, the digest talks to Entra. Step 2: not that way any more. Step 3: with the app
            registration's token, which also came from a federated credential. */}
        <Arrow kind={stage === 2 ? "dim" : "done"} from={digestToEntra.from} to={digestToEntra.to} />
        {stage !== 2 && (
          <g>
          <OnArrow className="arrow-label note" from={digestToEntra.from} to={digestToEntra.to} at={0.6}>access_token{star}</OnArrow>
          </g>
        )}

        {/* Step 2: the digest signs in as its app registration, with the access token as its client_assertion.
            Step 3: with the Google ID token, which the app registration trusts. */}
        {stage !== 1 && (
          <g className="mi-in">
            <Arrow kind="hot" from={digestToRegistration.from} to={digestToRegistration.to} both />
            <OnArrow key={stage} className="arrow-label appear step-1" from={digestToRegistration.from} to={digestToRegistration.to}
              note={stage === 2 ? <>access_token{star}</> : "Google Id Token"}>
              client_assertion
            </OnArrow>
          </g>
        )}
        {stage === 2 && (
          <g className="blocked mi-in">
            <line x1={crossAt.x - 25} y1={crossAt.y - 25} x2={crossAt.x + 25} y2={crossAt.y + 25} />
            <line x1={crossAt.x - 25} y1={crossAt.y + 25} x2={crossAt.x + 25} y2={crossAt.y - 25} />
          </g>
        )}

        <g style={stage === 1 ? { opacity: 0.35 } : undefined}>
          <TwoLineBox x={registration.x} y={registration.y} name={["Kick-Ass", "Calendar Digest"]} note="App Registration" />
        </g>
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit />
        <Service x={identity.x} y={identity.y} lines={["Managed", "Identity"]} lit={stage !== 3} />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        <g className="token-service"><Service x={tokenService.x} y={tokenService.y} lines={["Token", "Service"]} lit /></g>

      </svg>
      <div className="button-row diagram-buttons">
        <button className={stage === 3 ? "big start-over" : "primary big"} onClick={() => setStage(stage === 3 ? 1 : ((stage + 1) as Stage))}>
          {stage === 1 ? "The digest's credential" : stage === 2 ? "What works" : "Start over"}
        </button>
      </div>
    </>
  );
}
