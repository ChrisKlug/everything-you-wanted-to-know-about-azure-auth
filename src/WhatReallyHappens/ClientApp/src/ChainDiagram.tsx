import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Service } from "./ManagedIdentityDiagram";
import { TwoLineBox } from "./CrossTenantDigestDiagram";

// Chapter 9's diagram: the calls, in three steps, one click each. Each sign-in is to the identity it's for, with that
// identity's own federated credential: the token service signs in as the managed identity, the digest as its app
// registration.
//   1. Chapter 6, on the laptop: the digest asks the token service for the managed identity's access token. The token
//      service gets it as the managed identity, with the Google id_token as its client_assertion.
//   2. Chapter 8: the digest signs in as its app registration with that access token as its client_assertion. Not
//      allowed: a token you got with a federated credential can't be one.
//   3. What works on the laptop: the token service hands over the Google id_token itself, and the app registration
//      trusts Google directly. The token service doesn't sign in at all.

const digest = { x: 0, y: 480 };
const tokenService = { x: 900, y: 480 };
const registration = { x: 0, y: 130 };
const identity = { x: 900, y: 130 };
const left = -260;
const width = 1420;

// A label on an arrow: level, centred on its middle, sitting on the line (the page-coloured outline cuts it).
// note: a smaller line under it, such as "(Google ID)".
// at: how far along the arrow, from its start.
function OnArrow({ from, to, className, note, at = 0.5, children }: {
  from: [number, number]; to: [number, number]; className: string; note?: string; at?: number; children: React.ReactNode;
}) {
  const x = from[0] + (to[0] - from[0]) * at;
  const y = from[1] + (to[1] - from[1]) * at + 8;
  return (
    <>
      <text className={className} style={{ fontSize: "24px" }} x={x} y={y} textAnchor="middle">{children}</text>
      {note && <text className={className} style={{ fontSize: "20px" }} x={x} y={y + 28} textAnchor="middle">{note}</text>}
    </>
  );
}

type Stage = 1 | 2 | 3;

export function ChainDiagram() {
  const [stage, setStage] = useState<Stage>(1);
  const next = () => setStage(stage === 3 ? 1 : ((stage + 1) as Stage));
  const label = stage === 1 ? "The digest's credential" : stage === 2 ? "What works" : "Start over";
  // Straight up: the digest to its app registration, the token service to the managed identity.
  const digestToEntra = { from: [digest.x, digest.y - 47] as [number, number], to: [registration.x, registration.y + 57] as [number, number] };
  const tokenServiceToEntra = { from: [tokenService.x, tokenService.y - 47] as [number, number], to: [identity.x, identity.y + 47] as [number, number] };
  // In the middle, on top of the label, its strokes at 45° to the line (like the other chapters' crosses).
  const crossAt = { x: digestToEntra.from[0] + (digestToEntra.to[0] - digestToEntra.from[0]) * 0.5,
    y: digestToEntra.from[1] + (digestToEntra.to[1] - digestToEntra.from[1]) * 0.5 };
  const crossAngle = (Math.atan2(digestToEntra.to[1] - digestToEntra.from[1], digestToEntra.to[0] - digestToEntra.from[0]) * 180) / Math.PI;

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 60 ${width} 490`} style={wideDiagram(width)} role="img"
        aria-label={stage === 1 ? "The digest asks the token service for the managed identity's access token; the token service signs in as the managed identity with the Google id_token"
          : stage === 2 ? "The digest signs in as its app registration with the managed identity's access token as its client_assertion. Not allowed"
          : "The token service hands over the Google id_token, and the digest signs in as its app registration with that"}>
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

        {/* The digest asks the token service for the managed identity's token. What comes back: an access token, then
            (step 3) the Google id_token itself. */}
        <Arrow kind={stage === 1 ? "hot" : "done"} from={[digest.x + 122, digest.y]} to={[tokenService.x - 122, tokenService.y]} both />
        <text key={stage === 3 ? "id" : "access"} className="arrow-label appear step-1" style={{ fontSize: "24px" }} x={(digest.x + tokenService.x) / 2} y={digest.y - 16}
          textAnchor="middle">{stage === 3 ? "id_token" : "access_token"}</text>
        {/* Under the line: where that token came from. */}
        <text key={stage === 3 ? "id-note" : "access-note"} className="arrow-label appear step-1" style={{ fontSize: "20px" }}
          x={(digest.x + tokenService.x) / 2} y={digest.y + 30} textAnchor="middle">{stage === 3 ? "(Google ID)" : "(fed.cred.)"}</text>

        {/* The token service signs in as the managed identity, with the Google id_token. Not needed in step 3. */}
        <Arrow kind={stage === 3 ? "dim" : stage === 1 ? "hot" : "done"} from={tokenServiceToEntra.from} to={tokenServiceToEntra.to} both />
        <g style={stage === 3 ? { opacity: 0.35 } : undefined}>
          <OnArrow className="arrow-label note" from={tokenServiceToEntra.to} to={tokenServiceToEntra.from}
            note="(Google ID)">client_assertion: id_token</OnArrow>
        </g>

        {/* Step 2 on: the digest signs in as its app registration, with a client_assertion. */}
        {stage !== 1 && (
          <g className="mi-in">
            <Arrow kind={stage === 2 ? "hot" : "done"} from={digestToEntra.from} to={digestToEntra.to} both />
            <OnArrow key={stage} className="arrow-label appear step-1" from={digestToEntra.from} to={digestToEntra.to}
              note={stage === 3 ? "(Google ID)" : "(fed.cred.)"}>
              client_assertion: {stage === 2 ? "access_token" : "id_token"}
            </OnArrow>
          </g>
        )}
        {stage === 2 && (
          <g className="blocked mi-in">
            {[crossAngle + 45, crossAngle + 135].map((degrees) => {
              const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
              const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
              return <line key={degrees} x1={crossAt.x - dx} y1={crossAt.y - dy} x2={crossAt.x + dx} y2={crossAt.y + dy} />;
            })}
          </g>
        )}

        {/* In Entra: who each one signs in as. */}
        <g className={stage === 1 ? "dimmed-box" : undefined} style={stage === 1 ? { opacity: 0.35 } : undefined}>
          <TwoLineBox x={registration.x} y={registration.y} name={["Kick-Ass", "Calendar Digest"]} note="App Registration" />
        </g>
        <Service x={identity.x} y={identity.y} lines={["Managed", "Identity"]} lit={stage !== 3} />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        <g className="token-service"><Service x={tokenService.x} y={tokenService.y} lines={["Token", "Service"]} lit /></g>
      </svg>
      <div className="button-row diagram-buttons">
        <button className={stage === 3 ? "big start-over" : "primary big"} onClick={next}>{label}</button>
      </div>
    </>
  );
}
