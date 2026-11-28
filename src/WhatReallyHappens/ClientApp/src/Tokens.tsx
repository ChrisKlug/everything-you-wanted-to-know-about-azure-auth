import { useState } from "react";
import { decode, describeClaim } from "./jwt";

type Stage = "raw" | "split" | "decoded";

// The claims worth pointing at on stage. Shown first and in bold.
const keyClaims = ["iss", "aud", "sub", "name", "scp", "tid"];

// Tokens side by side, so they can be compared claim by claim. One set of buttons for all of them, like the old app:
// as they came, split on the dots, then decoded.
export function Tokens({ tokens }: { tokens: { name: string; raw: string }[] }) {
  const [stage, setStage] = useState<Stage>("raw");
  return (
    <div>
      <div className={tokens.length > 1 ? "token-grid two" : "token-grid"}>
        {tokens.map((token) => (
          <div key={token.raw}>
            <div className="panel-title">{token.name}</div>
            <TokenBox raw={token.raw} stage={stage} />
          </div>
        ))}
      </div>
      <div className="button-row">
        <button className={stage === "split" ? "big dark" : "big"} onClick={() => setStage("split")}>Split</button>
        <button className={stage === "decoded" ? "big dark" : "big"} onClick={() => setStage("decoded")} disabled={stage === "raw"}>Decode</button>
        {stage !== "raw" && <button className="link" onClick={() => setStage("raw")}>Raw</button>}
      </div>
    </div>
  );
}

function TokenBox({ raw, stage }: { raw: string; stage: Stage }) {
  const [header, payload, signature] = raw.split(".");
  const decoded = decode(raw);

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
      <div className="jwt-segment jwt-header">{JSON.stringify(decoded.header, null, 2)}</div>
      <div className="jwt-dot">.</div>
      <div className="jwt-segment jwt-payload">
        <table className="claims">
          <tbody>
            {orderClaims(decoded.payload).map(([name, value]) => (
              <tr key={name} className={keyClaims.includes(name) ? "key-claim" : ""}>
                <th>{name}</th>
                <td>
                  {typeof value === "string" ? value : JSON.stringify(value)}
                  {describeClaim(name, value) && <span className="hint"> {describeClaim(name, value)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="jwt-dot">.</div>
      <div className="jwt-segment jwt-signature">{signature}</div>
    </div>
  );
}

function orderClaims(payload: Record<string, unknown>): [string, unknown][] {
  const entries = Object.entries(payload);
  return [
    ...keyClaims.flatMap((name) => entries.filter(([claim]) => claim === name)),
    ...entries.filter(([claim]) => !keyClaims.includes(claim)),
  ];
}
