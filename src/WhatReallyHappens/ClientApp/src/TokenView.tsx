import { useState } from "react";
import { decode, describeClaim, type FoundToken } from "./jwt";

type Stage = "raw" | "split" | "decoded";

// The claims worth pointing at on stage. Shown first and in bold.
const keyClaims = ["iss", "aud", "sub", "name", "scp", "tid"];

// A token in three stages, like the old app: as it came, split on the dots, then decoded.
export function TokenView({ token }: { token: FoundToken }) {
  const [stage, setStage] = useState<Stage>("raw");
  const decoded = decode(token.raw);
  const [header, payload, signature] = token.raw.split(".");

  return (
    <div className="token">
      <div className="token-bar">
        <code className="token-name">{token.name}</code>
        <div className="stages">
          {(["raw", "split", "decoded"] as Stage[]).map((name) => (
            <button key={name} className={stage === name ? "active" : ""} onClick={() => setStage(name)}
              disabled={name === "decoded" && !decoded}>
              {name === "raw" ? "Raw" : name === "split" ? "Split" : "Decode"}
            </button>
          ))}
        </div>
      </div>

      {stage === "raw" && <pre className="jwt raw">{token.raw}</pre>}

      {stage === "split" && (
        <div className="jwt split">
          <Part name="header" text={header} />
          <Part name="payload" text={payload} />
          <Part name="signature" text={signature} />
        </div>
      )}

      {stage === "decoded" && decoded && (
        <div className="jwt decoded">
          <div className="part header">
            <span className="part-name">header</span>
            <pre>{JSON.stringify(decoded.header, null, 2)}</pre>
          </div>
          <div className="part payload">
            <span className="part-name">payload</span>
            <table className="claims">
              <tbody>
                {orderClaims(decoded.payload).map(([name, value]) => (
                  <tr key={name} className={keyClaims.includes(name) ? "key-claim" : ""}>
                    <th>{name}</th>
                    <td>
                      {typeof value === "string" ? value : JSON.stringify(value)}
                      {describeClaim(name, value) && <span className="hint"> ({describeClaim(name, value)})</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="part signature">
            <span className="part-name">signature</span>
            <code>{signature.slice(0, 32)}…</code>
          </div>
        </div>
      )}
    </div>
  );
}

function Part({ name, text }: { name: string; text: string }) {
  return (
    <div className={`part ${name}`}>
      <span className="part-name">{name}</span>
      <code>{text}</code>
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
