import { useEffect, useState } from "react";
import { bff } from "./bff";
import { decode, describeClaim } from "./jwt";

type Stage = "raw" | "split" | "decoded";

// The claims worth pointing at on stage, in this order, the same list for every token so they line up side by side.
// A token without one just skips it. Everything else folds into "more claims" at the bottom.
// ver stays: it's why iss differs between the id_token (v2.0) and Graph's access token (v1.0).
const shownClaims = ["aud", "iss", "ver", "tid", "oid", "sub", "name", "scp", "roles", "idtyp", "appid", "azp", "exp"];

// GUIDs everyone has. The app adds its own tenant and client ID (/bff/names).
const wellKnown: Record<string, string> = {
  "00000003-0000-0000-c000-000000000000": "Microsoft Graph",
  "https://graph.microsoft.com": "Microsoft Graph",
};
const guid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// Loaded once, shared by every token on the page.
let namesPromise: Promise<Record<string, string>> | null = null;
function useNames(): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>(wellKnown);
  useEffect(() => {
    namesPromise ??= bff.names().catch(() => ({}));
    namesPromise.then((loaded) => setNames({ ...wellKnown, ...loaded }));
  }, []);
  return names;
}

// What a claim's GUID means, as a comment after it: "// KickAssDev tenant". The oid is the signed-in user.
function commentFor(claim: string, value: unknown, names: Record<string, string>, explainIds: boolean,
  payload: Record<string, unknown> = {}) {
  if (typeof value !== "string") return null;
  // iss names the tenant too, but tid already says which one.
  if (claim === "iss") return null;
  // sub is pairwise: the same user gets a different sub in every app. oid is the user, whichever app asks.
  // Chapter 1 explains sub and oid. After that they're known.
  if (claim === "sub") return explainIds ? "unique per user + app" : null;
  // A managed identity's token: its oid is the managed identity itself (azp is its client ID, which the app knows).
  if (claim === "oid" && !explainIds && names[String(payload.azp ?? payload.appid)] === "Managed Identity") return "Managed Identity";
  if (claim === "oid") return explainIds ? "same in every app" : null;
  if (names[value]) return names[value];
  const inside = guid.exec(value)?.[0];
  return inside && names[inside.toLowerCase()] ? names[inside.toLowerCase()] : null;
}

// Tokens side by side, so they can be compared claim by claim: as they came, split on the dots, then decoded.
// Each panel has its button in the top right corner, and any of them moves all the tokens on together.
// decoded: start decoded, without the button, and without chapter 1's sub and oid comments (chapter 2 on: all of
// that was chapter 1's).
// untitled: the panel's name is already in a heading above it (a fold).
export function Tokens({ tokens, decoded = false, untitled = false }: { tokens: { name: string; raw: string }[]; decoded?: boolean; untitled?: boolean }) {
  const [stage, setStage] = useState<Stage>(decoded ? "decoded" : "raw");
  const next: Stage | null = stage === "raw" ? "split" : stage === "split" ? "decoded" : null;
  return (
    <div className={tokens.length > 1 ? "token-grid two" : "token-grid"}>
      {tokens.map((token) => (
        <div key={token.raw}>
          {!untitled && <div className="panel-title">{token.name}</div>}
          <div className="token-box">
            {next && (
              <button className="token-button" onClick={() => setStage(next)}>{next === "split" ? "Split" : "Decode"}</button>
            )}
            <TokenBox name={token.name} raw={token.raw} stage={stage} explainIds={!decoded} />
          </div>
        </div>
      ))}
    </div>
  );
}

function TokenBox({ raw, stage, explainIds }: { name: string; raw: string; stage: Stage; explainIds: boolean }) {
  const [header, payload, signature] = raw.split(".");
  const decoded = decode(raw);
  const [showAll, setShowAll] = useState(false);
  const names = useNames();

  // As it came, but with the two dots standing out: they're what Split splits on.
  if (stage === "raw") {
    return (
      <pre className="mono-panel jwt-view">
        {header}<span className="raw-dot">.</span>{payload}<span className="raw-dot">.</span>{signature}
      </pre>
    );
  }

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
            {splitClaims(decoded.payload, shownClaims).shown.map(([claim, value]) => (
              <Claim key={claim} name={claim} value={value} comment={commentFor(claim, value, names, explainIds, decoded.payload)} />
            ))}
            {(() => {
              const { rest } = splitClaims(decoded.payload, shownClaims);
              if (rest.length === 0) return null;
              return (
                <>
                  <tr className="more-claims" onClick={() => setShowAll(!showAll)}>
                    <td colSpan={2}>{showAll ? "▾" : "▸"} {rest.length} more claims</td>
                  </tr>
                  {showAll && rest.map(([claim, value]) => (
                    <Claim key={claim} name={claim} value={value} comment={commentFor(claim, value, names, explainIds, decoded.payload)} quiet />
                  ))}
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

function Claim({ name, value, comment, quiet }: { name: string; value: unknown; comment?: string | null; quiet?: boolean }) {
  return (
    <tr className={quiet ? "" : "key-claim"}>
      <th>{name}</th>
      <td>
        {typeof value === "string" ? <ClaimValue text={value} hasComment={!!comment} /> : JSON.stringify(value)}
        {describeClaim(name, value) && <span className="hint"> {describeClaim(name, value)}</span>}
        {comment && <span className="claim-comment"> // {comment}</span>}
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

// GUIDs cut after three groups, so a claim and its comment fit on one line. The whole GUID shows on hover.
function ShortGuids({ text, groups = 3 }: { text: string; groups?: number }) {
  const parts = text.split(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1
          ? <span key={index} className="short-guid" title={part}>{part.split("-").slice(0, groups).join("-")}…</span>
          : part,
      )}
    </>
  );
}

// A truncated GUID is 18 characters. Any other long value with a comment after it (sub) is cut to the same length,
// so the claim and its comment stay on one line. The whole value shows on hover.
const shortLength = 18;

function ClaimValue({ text, hasComment }: { text: string; hasComment: boolean }) {
  const hasGuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text);
  if (!hasGuid && hasComment && text.length > shortLength + 1) {
    return <span className="short-guid" title={text}>{text.slice(0, shortLength)}…</span>;
  }
  // A GUID inside a longer value (the tenant in iss) keeps only its first group, so the URL still fits.
  const embedded = hasGuid && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text);
  return <ShortGuids text={text} groups={embedded ? 1 : 3} />;
}
