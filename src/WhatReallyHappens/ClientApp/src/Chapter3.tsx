import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type AuthorizePreview, type LoginChoice, type TraceEntry, type User } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { decode } from "./jwt";
import { Tokens } from "./Tokens";
import { ServiceDiagram } from "./Diagram";

const storageKey = "what-really-happens.chapter-3";

// Chapter 3's Login: offline_access and Graph's .default. The token is for Graph, but .default consents to everything
// the web's registration lists, on every API (KickAssCalendar.Read on ours), and, with the web in the API's
// knownClientApplications, what the API needs downstream (Calendars.Read). prompt=consent asks again even when
// consent was given before (User.Read, chapters 1 and 2).
function loadChoice(): LoginChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    if (saved) return { responseType: "code", userRead: false, offlineAccess: !!saved.offlineAccess, graphDefault: !!saved.graphDefault, promptConsent: !!saved.promptConsent };
  } catch {
    // Private window or blocked storage: start from the defaults.
  }
  return { responseType: "code", userRead: false, offlineAccess: true, graphDefault: true, promptConsent: false };
}

function saveChoice(choice: LoginChoice) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(choice));
  } catch {
    // Not remembered, that's all.
  }
}

const calendarSnippets = [
  { label: "Forward", name: "Chapter 3: forwarding the token" },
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

type Step = "problem" | "call" | "signin" | "again";

// Chapter 3: On-Behalf-Of. The demo app asks the API for the calendar, and the API needs Graph for it: first by
// forwarding the token it got (401), then On-Behalf-Of (AADSTS65001 until the user has consented to what the API
// needs), Login with the API's .default, and then it works. Each call shows what the API did.
export function Chapter3({ onDone }: { onDone: () => void }) {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [preview, setPreview] = useState<AuthorizePreview | null>(null);
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [calendarUrl, setCalendarUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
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

  const all = entries ?? [];
  const calls = calendarCalls(all);
  // This chapter's Login: the first one after the first calendar call. Calls before it go in the first section.
  const firstCall = calls[0]?.call;
  // There can be more than one Login: .default before the API lists Calendars.Read (no consent screen, still 65001),
  // and again after. The first section has the calls before the first Login, the last one the calls after the latest.
  const logins = firstCall ? all.filter((entry) => entry.kind === "browser" && entry.method === "GET" && entry.id > firstCall.id) : [];
  const firstLogin = logins[0];
  const login = logins[logins.length - 1];
  const before = calls.filter(({ call }) => !firstLogin || call.id < firstLogin.id);
  const after = login ? calls.filter(({ call }) => call.id > login.id) : [];
  const callback = login && all.find((entry) => entry.kind === "browser" && entry.method !== "GET" && entry.id > login.id);
  const consentMissing = (call?: CalendarCall) =>
    !!call && call.inside.some((entry) => isOnBehalfOf(entry) && (entry.responseBody ?? "").includes("AADSTS65001"));
  const needsConsent = before.some(consentMissing);
  // Still 65001 after a Login: the sign-in opens again, under the call, for the next Login.
  const stillNeedsConsent = consentMissing(after[after.length - 1]);
  const backSignedIn = !!callback && user.isAuthenticated && !new URLSearchParams(callback.requestBody ?? "").get("error");

  // Done when the API got a token for Graph On-Behalf-Of the user, and Graph answered.
  const worked = (call?: CalendarCall) =>
    !!call && call.inside.some((entry) => isOnBehalfOf(entry) && entry.status === 200) && call.inside.some((entry) => !isOnBehalfOf(entry) && entry.status === 200);
  useEffect(() => {
    if (worked(before[before.length - 1]) || worked(after[after.length - 1])) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (started || calls.length) steps.push("call");
  if (needsConsent || login) steps.push("signin");
  if (backSignedIn) steps.push("again");
  // The one in focus. After the AADSTS65001 the call stays in focus, so its error is what you see; the sign-in opens
  // below it without taking the page. Back from Login, the second call.
  const newest: Step = backSignedIn ? "again" : login ? "signin" : steps.includes("call") ? "call" : "problem";

  const callCalendar = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await bff.calendar();
      load();
    } catch {
      setProblem("No access token for the API yet: do chapter 2 first, or Login with the API's .default below.");
    } finally {
      setBusy(false);
    }
  };

  if (entries === null) return null;

  const calendarRequest = (
    <>
      <PanelTitle>The request</PanelTitle>
      <UrlPanel method="GET" url={calendarUrl}
        extra={<span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">access_token for the API</span></span>} />
      <button className="primary big" onClick={callCalendar} disabled={busy}>Send</button>
      {problem && <div className="alert">{problem}</div>}
    </>
  );

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <ServiceDiagram
          ariaLabel="Done: the calendar app calls Entra, Graph and its own API. Not yet: the API calls Graph (highlighted), and the API to Entra (dimmed)"
          lit={["api", "graph"]}
          arrows={[
            // Done in chapters 1 and 2.
            { kind: "done", from: [580, 455], to: [712, 340] },
            { kind: "done", from: [500, 455], to: [500, 125] },
            { kind: "done", from: [420, 455], to: [292, 342] },
            // On-Behalf-Of: the API trades its token at Entra.
            { kind: "dim", from: [292, 275], to: [708, 275] },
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
        {newest === "problem" && <button className="big next" onClick={() => setStarted(true)}>Next: Calling the calendar</button>}
      </Section>

      {steps.includes("call") && (
        <Section title="Calling the calendar" snippets={calendarSnippets} newest={newest === "call"}>
          {calendarRequest}
          {before.length > 0 && <CallResult key={before[before.length - 1].call.id} result={before[before.length - 1]} />}
        </Section>
      )}

      {steps.includes("signin") && (
        <Section title="Signing in with Graph's .default" snippet="Chapter 3: Login with Graph's .default"
          newest={newest === "signin"} keepOpen={(newest === "call" && needsConsent) || (newest === "again" && stillNeedsConsent)}>
          <div className="options">
            <fieldset className="option-panel">
              <legend className="panel-title">scope</legend>
              <label className="check"><input type="checkbox" checked disabled /> <code>openid</code></label>
              <label className="check"><input type="checkbox" checked disabled /> <code>profile</code></label>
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
          {/* Entra said no (AADSTS650057 while the web doesn't list the API's scope, a cancelled consent...). */}
          {callback && new URLSearchParams(callback.requestBody ?? "").get("error") && (
            <ScrollHere key={callback.id}>
              <PanelTitle>Entra sent you back</PanelTitle>
              <div className="alert">
                <div className="alert-code">{new URLSearchParams(callback.requestBody ?? "").get("error")}</div>
                <div>{new URLSearchParams(callback.requestBody ?? "").get("error_description")}</div>
              </div>
            </ScrollHere>
          )}
        </Section>
      )}

      {steps.includes("again") && (
        <Section title="Calling the calendar, again" snippets={calendarSnippets} newest={newest === "again"}>
          {calendarRequest}
          {after.length > 0 && <CallResult key={after[after.length - 1].call.id} result={after[after.length - 1]} />}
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
      <PanelTitle>The response</PanelTitle>
      <Status code={call.status ?? 0} />
      {call.responseBody && <BodyPanel text={call.responseBody} rows={14} />}
      {inside.map((entry) => <InsideRequest key={entry.id} entry={entry} />)}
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
    <div className="inside-request">
      <PanelTitle>{entry.title}</PanelTitle>
      <UrlPanel method={entry.method} url={entry.url}
        extra={bearer && <span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">{tokenLabel(bearer)}</span></span>} />
      {entry.requestBody && <FormPanel body={entry.requestBody} important={["grant_type", "assertion", "requested_token_use", "scope"]} />}
      {sent.length > 0 && <div className="sent-tokens"><Tokens tokens={sent} decoded /></div>}
      <Status code={entry.status ?? 0} />
      {entry.responseBody && <BodyPanel text={entry.responseBody} rows={14} important={["access_token", "error", "error_description"]} />}
      {tokens.length > 0 && <Tokens tokens={tokens} decoded />}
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
