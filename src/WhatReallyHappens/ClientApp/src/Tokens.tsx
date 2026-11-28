import { useState } from "react";
import { decode, describeClaim } from "./jwt";

type Stage = "raw" | "split" | "decoded";

// The claims worth pointing at on stage, in this order. Everything else folds into "more claims" at the bottom.
// ver stays: it's why iss differs between the id_token (v2.0) and Graph's access token (v1.0).
const shownClaims: Record<string, string[]> = {
  id_token: ["aud", "iss", "ver", "tid", "oid", "sub", "name", "exp"],
  access_token: ["aud", "scp", "iss", "ver", "tid", "oid", "appid", "azp", "exp"],
};
const defaultShown = ["aud", "iss", "ver", "tid", "sub", "name", "exp"];

// Tokens side by side, so they can be compared claim by claim: as they came, split on the dots, then decoded.
// Each panel has its button in the top right corner, and any of them moves all the tokens on together.
export function Tokens({ tokens }: { tokens: { name: string; raw: string }[] }) {
  const [stage, setStage] = useState<Stage>("raw");
  const next: Stage | null = stage === "raw" ? "split" : stage === "split" ? "decoded" : null;
  return (
    <div className={tokens.length > 1 ? "token-grid two" : "token-grid"}>
      {tokens.map((token) => (
        <div key={token.raw}>
          <div className="panel-title">{token.name}</div>
          <div className="token-box">
            {next && (
              <button className="token-button" onClick={() => setStage(next)}>{next === "split" ? "Split" : "Decode"}</button>
            )}
            <TokenBox name={token.name} raw={token.raw} stage={stage} />
          </div>
        </div>
      ))}
    </div>
  );
}

function TokenBox({ name, raw, stage }: { name: string; raw: string; stage: Stage }) {
  const [header, payload, signature] = raw.split(".");
  const decoded = decode(raw);
  const [showAll, setShowAll] = useState(false);

  if (stage === "raw") return <pre className="mono-panel jwt-view">{raw}</pre>;

  if (stage === "split" || !decoded) {
    return (
      <pre className="mono-panel jwt-view">
        <span className="jwt-segment jwt-header">{header}</span>
        <span className="jwt-dot">.</span>
        <span className="jwt-segment jwt-payload">{payload}</span>
        <span className="jwt-dot">.</span>
        <span className="jwt-segment jwt-signature">{signature}</span>
      </pre>
    );
  }

  return (
    <div className="mono-panel jwt-view decoded">
      <div className="jwt-segment jwt-header">{JSON.stringify(decoded.header, shortHeaderValue, 2)}</div>
      <div className="jwt-dot">.</div>
      <div className="jwt-segment jwt-payload">
        <table className="claims">
          <tbody>
            {splitClaims(decoded.payload, shownClaims[name] ?? defaultShown).shown.map(([claim, value]) => (
              <Claim key={claim} name={claim} value={value} />
            ))}
            {(() => {
              const { rest } = splitClaims(decoded.payload, shownClaims[name] ?? defaultShown);
              if (rest.length === 0) return null;
              return (
                <>
                  <tr className="more-claims" onClick={() => setShowAll(!showAll)}>
                    <td colSpan={2}>{showAll ? "▾" : "▸"} {rest.length} more claims</td>
                  </tr>
                  {showAll && rest.map(([claim, value]) => <Claim key={claim} name={claim} value={value} quiet />)}
                </>
              );
            })()}
          </tbody>
        </table>
      </div>
      <div className="jwt-dot">.</div>
      <div className="jwt-segment jwt-signature">{signature}</div>
    </div>
  );
}

function Claim({ name, value, quiet }: { name: string; value: unknown; quiet?: boolean }) {
  return (
    <tr className={quiet ? "" : "key-claim"}>
      <th>{name}</th>
      <td>
        {typeof value === "string" ? value : JSON.stringify(value)}
        {describeClaim(name, value) && <span className="hint"> {describeClaim(name, value)}</span>}
      </td>
    </tr>
  );
}

// The claims to show, in the order given, and the rest in the token's own order.
function splitClaims(payload: Record<string, unknown>, shown: string[]) {
  const entries = Object.entries(payload);
  return {
    shown: shown.flatMap((name) => entries.filter(([claim]) => claim === name)),
    rest: entries.filter(([claim]) => !shown.includes(claim)),
  };
}

// Long header values (Graph's nonce, x5t, kid) are cut short, so each one stays on one line.
function shortHeaderValue(key: string, value: unknown) {
  return key !== "" && typeof value === "string" && value.length > 32 ? `${value.slice(0, 32)}…` : value;
}
