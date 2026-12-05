import { useState } from "react";
import { wideDiagram } from "./Diagram";
import { Arrow, Cross, Service } from "./ManagedIdentityDiagram";
import { TwoLineBox } from "./CrossTenantDigestDiagram";

// Chapter 9's diagram, in two steps:
//   1. What we tried: the Google login is the managed identity's credential, and the managed identity's token is the
//      digest registration's credential. The second hop is crossed out: a token from a federated credential can't be
//      the credential for another one.
//   2. What works: the digest registration trusts the Google login itself. One hop.

const google = { x: 0, y: 290 };
const identity = { x: 580, y: 290 };
const registration = { x: 1160, y: 290 };
const left = -140;
const width = 1440;

export function ChainDiagram() {
  const [stage, setStage] = useState<1 | 2>(1);

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 20 ${width} 350`} style={wideDiagram(width)} role="img"
        aria-label={stage === 1
          ? "The Google login is the managed identity's credential, and the managed identity's token the digest registration's. The second hop doesn't work"
          : "The digest registration trusts the Google login itself"}>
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

        {/* The Google login, as the managed identity's credential: works. */}
        <Arrow kind={stage === 1 ? "done" : "dim"} from={[google.x + 122, google.y]} to={[identity.x - 122, identity.y]} />
        <text className="arrow-label note" x={(google.x + identity.x) / 2} y={google.y - 18}
          textAnchor="middle" style={stage === 2 ? { opacity: 0.4 } : undefined}>id_token</text>

        {/* The managed identity's token, as the digest registration's credential: doesn't. */}
        <Arrow kind={stage === 1 ? "hot" : "dim"} from={[identity.x + 122, identity.y]} to={[registration.x - 122, registration.y]} />
        {stage === 1 && (
          <>
            <text className="arrow-label appear step-1" x={(identity.x + registration.x) / 2} y={identity.y - 30} textAnchor="middle">access_token</text>
            <Cross x={(identity.x + registration.x) / 2} y={identity.y} />
          </>
        )}

        {/* Step 2: the registration trusts the Google login itself. */}
        {stage === 2 && (
          <g className="mi-in">
            <path className="arrow done" fill="none" d={`M ${google.x + 30} ${google.y - 47} Q ${identity.x} 40 ${registration.x - 49} ${registration.y - 64}`}
              markerEnd="url(#mi-arrow-done)" />
            <text className="arrow-label appear step-1" x={identity.x} y={116} textAnchor="middle">id_token</text>
          </g>
        )}

        <Service x={google.x} y={google.y} lines={["Google", "login"]} lit />
        <Service x={identity.x} y={identity.y} lines={["Managed", "identity"]} lit={stage === 1} />
        <TwoLineBox x={registration.x} y={registration.y} name={["Kick-Ass", "Calendar Digest"]} note="App Registration" />
      </svg>
      <div className="button-row diagram-buttons">
        <button className={stage === 2 ? "big start-over" : "primary big"} onClick={() => setStage(stage === 1 ? 2 : 1)}>
          {stage === 1 ? "What works" : "Start over"}
        </button>
      </div>
    </>
  );
}
