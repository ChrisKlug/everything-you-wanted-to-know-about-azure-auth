import { useState } from "react";
import { Database, wideDiagram } from "./Diagram";
import { api, Arrow, digest, entra, left, Service, sql } from "./ManagedIdentityDiagram";

// Further right than in chapter 5: room on the digest's arrow for the cross.
const identity = { x: 690, y: 420 };
const frameRight = 855;

// Chapter 6's diagram, two steps, one click each:
//   1. On a laptop: the digest asks the managed identity for a token, and there's nothing there (the cross).
//   2. How it really works: the "managed identity" the digest talks to is the platform's Identity Endpoint, found through
//      IDENTITY_ENDPOINT and IDENTITY_HEADER, which App Service sets. The box changes, so the change is noticed.
//   3. On the laptop: the token service plays the Identity Endpoint, and it has to authenticate to Entra somehow (the
//      cross). Google comes later: nothing here gives it away.
export function PlatformDiagram() {
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  // The token service's arrow to Entra: what does it prove itself with?
  const entraCross = { x: 770, y: 282 };
  const cross = { x: (digest.x + identity.x) / 2, y: digest.y };

  return (
    <>
      <svg className="service-diagram wide" viewBox={`${left} 0 ${1000 - left} 580`} style={wideDiagram(1000 - left)} role="img"
        aria-label={stage === 1 ? "On a laptop, the digest asks its managed identity for a token, and nothing answers"
          : stage === 2 ? "The digest asks the Identity Endpoint for its token, found through IDENTITY_ENDPOINT and IDENTITY_HEADER"
          : "On the laptop, the token service plays the Identity Endpoint. Not yet: how it proves itself to Entra"}>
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
        <Arrow kind={stage === 1 ? "hot" : "done"} from={[digest.x + 122, digest.y]} to={[identity.x - 128, identity.y]} both />
        {/* Step 2: how the digest finds the service. Smaller than other labels: they're long. */}
        {stage !== 1 && (
          <>
            <text className="arrow-label appear step-1" style={{ fontSize: "22px" }} x={cross.x} y={digest.y - 16} textAnchor="middle">IDENTITY_ENDPOINT</text>
            <text className="arrow-label appear step-1" style={{ fontSize: "22px" }} x={cross.x} y={digest.y + 30} textAnchor="middle">IDENTITY_HEADER</text>
          </>
        )}

        {/* The managed identity to Entra: how the platform (and the laptop's stand-in) proves who it is. */}
        <Arrow kind={stage === 3 ? "hot" : "done"} from={[identity.x + 60, identity.y - 47]} to={[entra.x - 40, entra.y + 52]} both />
        {/* Step 3: the token service has to authenticate to Entra. With what? */}
        {stage === 3 && <g className="blocked mi-in">
          {[45 + 15, 135 + 15].map((degrees) => {
            const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
            const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
            return <line key={degrees} x1={entraCross.x - dx} y1={entraCross.y - dy} x2={entraCross.x + dx} y2={entraCross.y + dy} />;
          })}
        </g>}
        {stage === 1 && <g className="blocked">
          {/* An upright X: the arrow is level, so neither stroke runs along it. */}
          {[45, 135].map((degrees) => {
            const dx = Math.cos((degrees * Math.PI) / 180) * 25.5;
            const dy = Math.sin((degrees * Math.PI) / 180) * 25.5;
            return <line key={degrees} x1={cross.x - dx} y1={cross.y - dy} x2={cross.x + dx} y2={cross.y + dy} />;
          })}
        </g>}

        <Service x={api.x} y={api.y} lines={["Kick-Ass", "Calendar API"]} lit={false} />
        <g className="service dim"><Database x={sql.x} y={sql.y} /><text x={sql.x} y={sql.y + 9} textAnchor="middle">SQL</text></g>
        <Service x={entra.x} y={entra.y} lines={["Entra"]} lit />
        <Service x={digest.x} y={digest.y} lines={["Kick-Ass", "Calendar Digest"]} lit />
        {stage === 1
          ? <Service x={identity.x} y={identity.y} lines={["Managed", "identity"]} lit />
          : stage === 2
            ? <g key="platform" className="platform mi-in"><Service x={identity.x} y={identity.y} lines={["Identity", "Endpoint"]} lit /></g>
            : <g key="token-service" className="token-service mi-in"><Service x={identity.x} y={identity.y} lines={["Token", "Service"]} lit /></g>}
      </svg>
      <div className="button-row diagram-buttons">
        <button className={stage === 3 ? "big dark" : "primary big"} onClick={() => setStage(stage === 3 ? 1 : ((stage + 1) as 2 | 3))}>
          {stage === 1 ? "How it works" : stage === 2 ? "On the laptop" : "What we have"}
        </button>
      </div>
    </>
  );
}
