import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type AuthorizePreview, type LoginChoice, type TraceEntry, type User } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { decode } from "./jwt";
import { Tokens } from "./Tokens";
import { Fold } from "./DigestRun";
import { ServiceDiagram } from "./Diagram";

const storageKey = "what-really-happens.chapter-3";

// Chapter 3's Login: offline_access and Graph's .default. The token is for Graph, but .default consents to everything
// the web's registration lists, on every API (KickAssCalendar.Read on ours), and, with the web in the API's
// knownClientApplications, what the API needs downstream (Calendars.Read). prompt=consent asks again even when
// consent was given before (User.Read, chapters 1 and 2).
function loadChoice(): LoginChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    if (saved) return { responseType: "code", userRead: !!saved.userRead, offlineAccess: !!saved.offlineAccess, graphDefault: !!saved.graphDefault, promptConsent: !!saved.promptConsent };
  } catch {
    // Private window or blocked storage: start from the defaults.
  }
  // Starts where chapter 2 left off, User.Read: on stage it's unticked and Graph's .default ticked, to show the change.
  return { responseType: "code", userRead: true, offlineAccess: true, graphDefault: false, promptConsent: false };
}

function saveChoice(choice: LoginChoice) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(choice));
  } catch {
    // Not remembered, that's all.
  }
}

const calendarSnippets = [
  { label: "On-Behalf-Of", name: "Chapter 3: On-Behalf-Of" },
  { label: "IdentityModel", name: "Chapter 3: On-Behalf-Of, IdentityModel" },
  { label: "Microsoft.Identity.Web", name: "Chapter 3: On-Behalf-Of, Microsoft.Identity.Web" },
];

// One call to the API's /calendar, and what the API did while answering it (sent back by the API).
type CalendarCall = { call: TraceEntry; inside: TraceEntry[] };

function calendarCalls(entries: TraceEntry[]): CalendarCall[] {
  const calls: CalendarCall[] = [];
  for (const entry of entries) {
    if (entry.kind === "api" && entry.url.endsWith("/calendar")) calls.push({ call: entry, inside: [] });
    else if (entry.kind === "inside-api" && calls.length) calls[calls.length - 1].inside.push(entry);
  }
  return calls;
}

const isOnBehalfOf = (entry: TraceEntry) => entry.url.endsWith("/oauth2/v2.0/token");

type Step = "problem" | "signin" | "call";

// Where this chapter starts in the trace, so chapter 2's sign-ins and calls aren't this chapter's. Kept over the
// sign-in's full page navigation; the reset icon forgets it.
const sinceKey = "what-really-happens.chapter-3.since";
function loadSince(): number | null {
  try {
    const value = window.localStorage.getItem(sinceKey);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

// Chapter 3: On-Behalf-Of. The diagram explains why the API can't just forward its token. Then Login with Graph's
// .default (no consent screen: there's a grant on Graph already), the calendar call (the API's On-Behalf-Of gets
// AADSTS65001), Login again with prompt=consent, and the call works. Each call shows what the API did.
export function Chapter3({ onDone }: { onDone: () => void }) {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [preview, setPreview] = useState<AuthorizePreview | null>(null);
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [calendarUrl, setCalendarUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [since, setSince] = useState<number | null>(loadSince);
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => {
    bff.trace(0).then(setEntries).catch(() => setEntries([]));
    bff.user().then(setUser).catch(() => {});
  };
  useEffect(() => {
    load();
    bff.calendarUrl().then((result) => setCalendarUrl(result.url)).catch(() => {});
  }, []);

  useEffect(() => {
    bff.authorizePreview(choice).then(setPreview).catch(() => setPreview(null));
  }, [choice]);

  const update = (change: Partial<LoginChoice>) => {
    const next = { ...choice, ...change };
    setChoice(next);
    saveChoice(next);
  };

  const all = since === null ? [] : (entries ?? []).filter((entry) => entry.id > since);
  const start = () => {
    const at = Math.max(0, ...(entries ?? []).map((entry) => entry.id));
    setSince(at);
    try {
      window.localStorage.setItem(sinceKey, String(at));
    } catch {
      // Not remembered: back from Entra, the chapter starts over at the diagram.
    }
  };
  const logins = all.filter((entry) => entry.kind === "browser" && entry.method === "GET");
  const login = logins[logins.length - 1];
  const callback = login && all.find((entry) => entry.kind === "browser" && entry.method !== "GET" && entry.id > login.id);
  const entraError = callback ? new URLSearchParams(callback.requestBody ?? "").get("error") : null;
  const backSignedIn = !!callback && user.isAuthenticated && !entraError;
  // The calls after the latest sign-in: the newest one is shown.
  const calls = login ? calendarCalls(all).filter(({ call }) => call.id > login.id) : [];
  const latest = calls[calls.length - 1];
  const consentMissing = !!latest && latest.inside.some((entry) => isOnBehalfOf(entry) && (entry.responseBody ?? "").includes("AADSTS65001"));

  // Done when the API got a token for Graph On-Behalf-Of the user, and Graph answered.
  const worked = (call?: CalendarCall) =>
    !!call && call.inside.some((entry) => isOnBehalfOf(entry) && entry.status === 200) && call.inside.some((entry) => !isOnBehalfOf(entry) && entry.status === 200);
  useEffect(() => {
    if (worked(latest)) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (since !== null) steps.push("signin");
  if (backSignedIn) steps.push("call");
  const newest: Step = steps[steps.length - 1];

  const callCalendar = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await bff.calendar();
      load();
    } catch {
      setProblem("No access token for the API yet: do chapter 2 first.");
    } finally {
      setBusy(false);
    }
  };

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <ServiceDiagram
          ariaLabel="Done: the calendar app calls Entra, Graph and its own API. Not yet: the API calls Graph (highlighted), and the API to Entra (dimmed)"
          lit={["api", "graph"]}
          arrows={[
            // Done in chapters 1 and 2. The calendar app to Entra: dimmed once the answer is up, like the one to Graph.
            { kind: "done", from: [580, 455], to: [712, 340], answered: "dim" },
            // The calendar app to Graph: not this chapter's business once the answer is up.
            { kind: "done", from: [500, 455], to: [500, 125], answered: "dim" },
            { kind: "done", from: [420, 455], to: [292, 342] },
            // On-Behalf-Of: the API trades its token at Entra. Part of the answer: white once it's shown.
            { kind: "dim", from: [292, 275], to: [708, 275], answered: "done" },
            // This chapter: the API calls Graph, as the user.
            { kind: "hot", from: [250, 244], to: [376, 108] },
          ]}
          cross={{ x: 313, y: 174 }}
          // The token the API has is for the API, so it trades it for one for Graph, and the cross goes with aud: Graph.
          labels={[
            { text: "on-behalf-of", x: 500, y: 258, anchor: "middle", step: 1 },
            { text: "access_token - Graph", x: 500, y: 312, anchor: "middle", step: 2 },
            { text: "aud: Graph", x: 290, y: 165, anchor: "end", step: 3 },
          ]}
        />
        {newest === "problem" && <button className="big next" onClick={start}>Next: Signing in with Graph's .default</button>}
      </Section>

      {steps.includes("signin") && (
        <Section title="Signing in with Graph's .default" snippet="Chapter 3: Login with Graph's .default"
          newest={newest === "signin"} keepOpen={consentMissing}>
          <div className="options">
            <fieldset className="option-panel">
              <legend className="panel-title">scope</legend>
              <label className="check"><input type="checkbox" checked disabled /> <code>openid</code></label>
              <label className="check"><input type="checkbox" checked disabled /> <code>profile</code></label>
              <label className="check">
                <input type="checkbox" checked={!!choice.userRead} onChange={(event) => update({ userRead: event.target.checked })} /> <code>User.Read</code>
              </label>
              <label className="check">
                <input type="checkbox" checked={!!choice.offlineAccess} onChange={(event) => update({ offlineAccess: event.target.checked })} /> <code>offline_access</code>
              </label>
              <label className="check">
                <input type="checkbox" checked={!!choice.graphDefault} onChange={(event) => update({ graphDefault: event.target.checked })} /> <code>https://graph.microsoft.com/.default</code>
              </label>
            </fieldset>
            <fieldset className="option-panel">
              <legend className="panel-title">response_type</legend>
              <label className="check"><input type="radio" checked readOnly /> <code>code</code></label>
              <div className="panel-title">prompt</div>
              <label className="check">
                <input type="checkbox" checked={!!choice.promptConsent} onChange={(event) => update({ promptConsent: event.target.checked })} /> <code>consent</code>
              </label>
            </fieldset>
          </div>
          <PanelTitle>The request</PanelTitle>
          {preview && <UrlPanel method="GET" url={preview.endpoint} parameters={preview.parameters} important={["scope", "prompt"]} />}
          <button className="primary big" onClick={() => bff.login(choice)}>Login</button>
          {/* Entra said no (a cancelled consent...). */}
          {entraError && callback && (
            <ScrollHere key={callback.id}>
              <PanelTitle>Entra sent you back</PanelTitle>
              <div className="alert">
                <div className="alert-code">{entraError}</div>
                <div>{new URLSearchParams(callback.requestBody ?? "").get("error_description")}</div>
              </div>
            </ScrollHere>
          )}
        </Section>
      )}

      {steps.includes("call") && (
        <Section title="Calling the calendar" snippets={calendarSnippets} newest={newest === "call"}>
          <PanelTitle>The request</PanelTitle>
          <UrlPanel method="GET" url={calendarUrl}
            extra={<span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">access_token for the API</span></span>} />
          <button className="primary big" onClick={callCalendar} disabled={busy}>Send</button>
          {problem && <div className="alert">{problem}</div>}
          {latest && <CallResult key={latest.call.id} result={latest} />}
        </Section>
      )}
    </div>
  );
}

// The API's answer, and below it what the API did: each request it made, with the tokens in it decoded.
function CallResult({ result }: { result: CalendarCall }) {
  const { call, inside } = result;
  return (
    <ScrollHere>
      {/* What the API did while answering, then its answer: in the order it happened. */}
      {inside.map((entry) => <InsideRequest key={entry.id} entry={entry} />)}
      <PanelTitle>The response</PanelTitle>
      <Status code={call.status ?? 0} />
      {call.responseBody && <BodyPanel text={call.responseBody} rows={14} />}
    </ScrollHere>
  );
}

function InsideRequest({ entry }: { entry: TraceEntry }) {
  const bearer = entry.requestHeaders.Authorization?.replace(/^Bearer\s+/i, "");
  // What went with the request, and what came back: each next to its own half.
  const sent: { name: string; raw: string }[] = [];
  const tokens: { name: string; raw: string }[] = [];
  // The forwarded token is the point of the 401 (its aud is the API). After On-Behalf-Of, the token sent to Graph is the
  // one the API just got, already decoded above it.
  if (bearer && tokenLabel(bearer) === "access_token for the API") sent.push({ name: "the token sent to Graph", raw: bearer });
  // The assertion is the caller's token, already seen in chapter 2: only the new one is decoded.
  try {
    const issued = JSON.parse(entry.responseBody ?? "{}").access_token;
    if (typeof issued === "string") tokens.push({ name: "access_token (for Graph)", raw: issued });
  } catch {
    // Not JSON: nothing issued.
  }

  return (
    // Folded to start with: the title and status say what happened, a click shows the details.
    <div className="inside-request">
      <Fold title={entry.title} status={entry.status}>
      <UrlPanel method={entry.method} url={entry.url}
        extra={bearer && <span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">{tokenLabel(bearer)}</span></span>} />
      {entry.requestBody && <FormPanel body={entry.requestBody} important={["grant_type", "assertion", "requested_token_use", "scope"]} />}
      {sent.length > 0 && <div className="sent-tokens"><Tokens tokens={sent} decoded /></div>}
      <Status code={entry.status ?? 0} />
      {entry.responseBody && <BodyPanel text={entry.responseBody} rows={14} important={["access_token", "error", "error_description"]} />}
      </Fold>
      {/* The token it got: its own fold, next to the request's, like the digest's in chapters 4 to 8. */}
      {tokens.map((token) => (
        <Fold key={token.name} title={token.name}>
          <Tokens tokens={[token]} decoded untitled />
        </Fold>
      ))}
    </div>
  );
}

// A response that just arrived: scrolled into view once, when it first shows up.
function ScrollHere({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return <div ref={ref} className="step-anchor">{children}</div>;
}

// Which access token it is, by its aud: Graph's, or the API's (forwarded as it came).
function tokenLabel(token: string): string {
  const aud = decode(token)?.payload.aud;
  const forGraph = aud === "00000003-0000-0000-c000-000000000000" || aud === "https://graph.microsoft.com";
  return forGraph ? "access_token for Graph" : "access_token for the API";
}
