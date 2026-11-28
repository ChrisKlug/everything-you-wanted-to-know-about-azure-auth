import { useState } from "react";
import { decode, describeClaim, type FoundToken } from "./jwt";

// A token, decoded: header and payload as JSON, the signature as it is. Closed until asked for.
export function TokenView({ token }: { token: FoundToken }) {
  const [open, setOpen] = useState(false);
  const decoded = decode(token.raw);
  if (!decoded) return null;
  return (
    <div className="token">
      <button onClick={() => setOpen(!open)}>
        {open ? "Hide" : "Decode"} <code>{token.name}</code>
        {typeof decoded.payload.aud === "string" && <span className="aud"> aud: {decoded.payload.aud}</span>}
      </button>
      {open && (
        <div className="decoded">
          <pre className="jwt-header">{JSON.stringify(decoded.header, null, 2)}</pre>
          <table className="claims">
            <tbody>
              {Object.entries(decoded.payload).map(([name, value]) => (
                <tr key={name}>
                  <th>{name}</th>
                  <td>
                    {typeof value === "string" ? value : JSON.stringify(value)}
                    {describeClaim(name, value) && <span className="hint"> ({describeClaim(name, value)})</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="signature">signature: {decoded.signature.slice(0, 24)}…</div>
        </div>
      )}
    </div>
  );
}
