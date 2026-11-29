import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type AuthorizePreview, type LoginChoice, type PendingRequest, type TraceEntry, type User } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { Tokens } from "./Tokens";
import { askedScopes, scopeComment } from "./scopes";
import { decode } from "./jwt";

const storageKey = "what-really-happens.chapter-2";

// Chapter 2 always uses the code flow. User.Read is on to start with: we still need Graph for the picture.
function loadChoice(): LoginChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    if (saved) return { responseType: "code", userRead: !!saved.userRead, offlineAccess: !!saved.offlineAccess, apiScope: !!saved.apiScope };
  } catch {
    // Private window or blocked storage: start from the defaults.
  }
  return { responseType: "code", userRead: true, offlineAccess: false, apiScope: false };
}

function saveChoice(choice: LoginChoice) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(choice));
  } catch {
    // Not remembered, that's all.
  }
}

const isTokenRequest = (entry: TraceEntry, grantType: string) =>
  entry.kind === "backchannel" && entry.url.endsWith("/oauth2/v2.0/token") && (entry.requestBody ?? "").includes(`grant_type=${grantType}`);

function tokensIn(body: string | null | undefined, names: string[]): { name: string; raw: string }[] {
  try {
    const json = JSON.parse(body ?? "{}");
    return names.filter((name) => typeof json[name] === "string").map((name) => ({ name, raw: json[name] }));
  } catch {
    return [];
  }
}

type Step = "problem" | "signin" | "got" | "swap" | "call";

// Chapter 2: one token, one audience. The problem first, then: Login gets a token for Graph and a refresh token, the
// refresh token gets a token for our own API (v1 first, until the API asks for v2), and that token calls the API.
// One section open at a time, like chapter 1.
export function Chapter2({ onDone }: { onDone: () => void }) {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [preview, setPreview] = useState<AuthorizePreview | null>(null);
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [refreshRequest, setRefreshRequest] = useState<PendingRequest | null>(null);
  const [apiUrl, setApiUrl] = useState("");
  const [apiResult, setApiResult] = useState<{ status: number; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<number | null>(null);

  const load = () => {
    bff.trace(0).then(setEntries).catch(() => setEntries([]));
    bff.user().then(setUser).catch(() => {});
    bff.refreshPreview().then(setRefreshRequest).catch(() => setRefreshRequest(null));
  };
  useEffect(() => {
    load();
    bff.apiUrl().then((result) => setApiUrl(result.url)).catch(() => {});
  }, []);

  useEffect(() => {
    bff.authorizePreview(choice).then(setPreview).catch(() => setPreview(null));
  }, [choice]);

  const update = (change: Partial<LoginChoice>) => {
    const next = { ...choice, ...change };
    setChoice(next);
    saveChoice(next);
  };

  // The latest sign-in: everything since the browser last went to Entra.
  const all = entries ?? [];
  const start = all.map((entry) => entry.kind === "browser" && entry.method === "GET").lastIndexOf(true);
  const run = start >= 0 ? all.slice(start) : [];
  const authorize = run[0];
  const callback = run.find((entry) => entry.kind === "browser" && entry.method !== "GET");
  const sentBack = new URLSearchParams(callback?.requestBody ?? "");
  const codeExchange = run.find((entry) => isTokenRequest(entry, "authorization_code"));
  const refreshes = run.filter((entry) => isTokenRequest(entry, "refresh_token"));
  const lastRefresh = refreshes[refreshes.length - 1];
  const gotRefreshToken = tokensIn(codeExchange?.responseBody, ["refresh_token"]).length > 0;
  const signedIn = user.isAuthenticated;

  const steps: Step[] = ["problem", "signin"];
  if (codeExchange?.status === 200 && signedIn) steps.push("got");
  if (steps.includes("got") && gotRefreshToken) steps.push("swap");
  // Call the API once the swap brings back a token the API takes: v2 (after the manifest change).
  const apiToken = tokensIn(lastRefresh?.responseBody, ["access_token"])[0];
  const apiTokenIsV2 = !!apiToken && decode(apiToken.raw)?.payload.ver === "2.0";
  if (steps.includes("swap") && lastRefresh?.status === 200 && apiTokenIsV2) steps.push("call");

  // Back from Entra: open what it got. Back without anything (Cancel on a consent screen): Signing in, with Entra's
  // answer. Otherwise: the problem first.
  const showing = shown ?? (entries === null ? 1 : steps.includes("got") ? steps.indexOf("got") + 1 : run.length ? 2 : 1);
  // The swap comes with What we got, no Next in between: once there's a refresh token, its section shows too.
  const visible = steps.slice(0, showing);
  const swapWithGot = visible.includes("got") && steps.includes("swap") && !visible.includes("swap");
  if (swapWithGot) visible.push("swap");
  // Until the first swap, What we got is the one in focus; after it, the swap is.
  // And the API call comes with the swap: no Next, it shows (open) as soon as the v2 token is there.
  const callWithSwap = visible.includes("swap") && steps.includes("call") && !visible.includes("call");
  if (callWithSwap) visible.push("call");
  const newest = swapWithGot && !lastRefresh ? "got" : callWithSwap ? "swap" : visible[visible.length - 1];
  // What each Next opens.
  const nextTitles: Record<Step, string> = {
    problem: "",
    signin: "Signing in",
    got: "What we got",
    swap: "Swap the refresh token",
    call: "Call the API",
  };
  const next = (step: Step) => newest === step && steps.length > visible.length && (
    <button className="big next" onClick={() => setShown(showing + 1)}>Next: {nextTitles[steps[visible.length]]}</button>
  );

  const swap = async () => {
    setBusy(true);
    try {
      await bff.refresh();
      setApiResult(null);
      load();
    } finally {
      setBusy(false);
    }
  };

  // The chapter is done when the API says 200.
  useEffect(() => {
    if (apiResult?.status === 200) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiResult]);

  const callApi = async () => {
    setBusy(true);
    try {
      setApiResult(await bff.callApi());
    } finally {
      setBusy(false);
    }
  };

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <ServiceDiagram />
        {next("problem")}
      </Section>

      {visible.includes("signin") && (
        <Section title="Signing in" newest={newest === "signin"}>
          <div className="options">
            <fieldset className="option-panel">
              <legend className="panel-title">scope</legend>
              <label className="check"><input type="checkbox" checked disabled /> <code>openid</code></label>
              <label className="check"><input type="checkbox" checked disabled /> <code>profile</code></label>
              <label className="check">
                <input type="checkbox" checked={choice.userRead} onChange={(event) => update({ userRead: event.target.checked })} /> <code>User.Read</code>
              </label>
              <label className="check">
                <input type="checkbox" checked={!!choice.offlineAccess} onChange={(event) => update({ offlineAccess: event.target.checked })} /> <code>offline_access</code>
              </label>
              <label className="check">
                <input type="checkbox" checked={!!choice.apiScope} onChange={(event) => update({ apiScope: event.target.checked })} /> <code>KickAssCalendar.Read</code>
              </label>
            </fieldset>
            <fieldset className="option-panel">
              <legend className="panel-title">response_type</legend>
              <label className="check"><input type="radio" checked readOnly /> <code>code</code></label>
            </fieldset>
          </div>
          <PanelTitle>The request</PanelTitle>
          {preview && <UrlPanel method="GET" url={preview.endpoint} parameters={preview.parameters} important={["scope"]} />}
          <button className="primary big" onClick={() => bff.login(choice)}>Login</button>
          {sentBack.get("error") && !codeExchange && (
            <ScrollHere>
              <PanelTitle>Entra sent you back</PanelTitle>
              <div className="alert">
                <div className="alert-code">{sentBack.get("error")}</div>
                <div>{sentBack.get("error_description")}</div>
              </div>
            </ScrollHere>
          )}
        </Section>
      )}

      {visible.includes("got") && codeExchange && (
        <Section title="What we got" snippet="Chapter 2: what the API expects" newest={newest === "got"}>
          <PanelTitle>The response</PanelTitle>
          <Status code={codeExchange.status ?? 0} />
          {codeExchange.responseBody && (
            <BodyPanel text={codeExchange.responseBody} important={["access_token", "refresh_token"]}
              comments={scopeComment(askedScopes(authorize?.url), codeExchange.responseBody)} />
          )}
          <Tokens tokens={tokensIn(codeExchange.responseBody, ["id_token", "access_token"])} decoded />
          {next("got")}
        </Section>
      )}

      {visible.includes("swap") && (
        <Section title="Swap the refresh token" newest={newest === "swap"}
          snippets={[
            { label: "HttpClient", name: "Chapter 2: swapping the refresh token" },
            { label: "Duende.IdentityModel", name: "Chapter 2: swapping the refresh token, IdentityModel" },
            { label: "Microsoft.Identity.Web", name: "Chapter 2: swapping the refresh token, Microsoft.Identity.Web" },
          ]}
          // After an exchange the page goes to its response (ScrollHere), not to the top of the section.
          keepOpen={swapWithGot} scroll={newest === "swap" && !lastRefresh}>
          {refreshRequest && (
            <>
              <PanelTitle>The request</PanelTitle>
              <UrlPanel method="POST" url={refreshRequest.url} />
              <FormPanel body={refreshRequest.body} important={["grant_type", "refresh_token", "scope"]} />
              <button className="primary big" onClick={swap} disabled={busy}>
                {lastRefresh ? "Exchange again" : "Exchange the refresh token"}
              </button>
            </>
          )}
          {lastRefresh && (
            <ScrollHere key={lastRefresh.id}>
              <PanelTitle>The response</PanelTitle>
              <Status code={lastRefresh.status ?? 0} />
              {lastRefresh.responseBody && (
                <BodyPanel text={lastRefresh.responseBody} important={["access_token", "refresh_token"]}
                  comments={scopeComment(askedScopes(lastRefresh.requestBody), lastRefresh.responseBody)} />
              )}
              <Tokens tokens={tokensIn(lastRefresh.responseBody, ["access_token"])} decoded />
            </ScrollHere>
          )}
        </Section>
      )}

      {visible.includes("call") && (
        <Section title="Call the API" snippet="Chapter 2: calling the API" newest={newest === "call"} keepOpen={callWithSwap}>
          <PanelTitle>The request</PanelTitle>
          <UrlPanel method="GET" url={apiUrl}
            extra={<span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">access_token for the API</span></span>} />
          <button className="primary big" onClick={callApi} disabled={busy}>Send</button>
          {apiResult && (
            <ScrollHere key={apiResult.body}>
              <PanelTitle>The response</PanelTitle>
              <Status code={apiResult.status} />
              {apiResult.body && <BodyPanel text={apiResult.body} rows={14} />}
            </ScrollHere>
          )}
        </Section>
      )}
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

type Box = { x: number; y: number; label: string[] };

// The same picture as the PPTX: Graph on top, the API to the left, Entra to the right, the calendar app at the bottom.
// Chapter 1's calls (to Entra and to Graph) and chapter 3's (the API to Graph) are dimmed. The call this chapter is
// about, the app to its own API, isn't.
const boxes: Record<string, Box> = {
  graph: { x: 500, y: 75, label: ["Microsoft", "Graph API"] },
  api: { x: 170, y: 290, label: ["Kick-Ass", "Calendar API"] },
  entra: { x: 830, y: 290, label: ["Entra"] },
  web: { x: 500, y: 500, label: ["Kick-Ass", "Calendar"] },
};
const boxWidth = 240;
const boxHeight = 90;

// The button answers the red cross, and hides the answer again: a refresh token from Entra (offline_access), and a token
// for the API (aud).
function ServiceDiagram() {
  // hidden → shown (the slow sequence) → hiding (everything back at once, 0.5s) → hidden.
  const [state, setState] = useState<"hidden" | "shown" | "hiding">("hidden");
  const answered = state === "shown";
  const toggle = () => {
    if (state === "shown") {
      setState("hiding");
      window.setTimeout(() => setState("hidden"), 500);
    } else if (state === "hidden") {
      setState("shown");
    }
  };
  return (
    <>
    <svg className="service-diagram" viewBox="0 0 1000 580" role="img"
      aria-label="The calendar app calls Entra and Microsoft Graph, and the API calls Graph (dimmed); the calendar app calls its own Kick-Ass Calendar API (highlighted)">
      <defs>
        <marker id="arrow-dim" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head dim" />
        </marker>
        <marker id="arrow-done" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head done" />
        </marker>
        <marker id="arrow-hot" viewBox="0 0 10 10" refX="0" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="arrow-head hot" />
        </marker>
      </defs>

      {/* Chapter 1: signing in, and the profile picture. */}
      <Arrow kind="dim" from={[580, 455]} to={[712, 340]} />
      {/* Already in place: chapter 1 got the profile picture from Graph. */}
      <Arrow kind="done" from={[500, 455]} to={[500, 125]} />

      {/* Chapter 3, later: the API calls Graph for the user. */}
      <Arrow kind="dim" from={[250, 240]} to={[376, 108]} />

      {/* Chapter 2: the calendar app calls its own API. */}
      <Arrow kind="hot" from={[420, 455]} to={[292, 342]} />
      {/* Not possible yet: a red cross over the line. Turned 42°, so neither stroke runs along the arrow. */}
      <g className={state === "shown" ? "blocked leaving" : state === "hiding" ? "blocked returning" : "blocked"}>
        {crossStrokes.map(([x1, y1, x2, y2], index) => <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />)}
      </g>

      {/* What we need, one step at a time: ask for a refresh token, send it back to Entra for a token for the API,
          that token's aud coming in as the cross goes. The timings are in the CSS. */}
      {state !== "hidden" && (
        <g className={state === "hiding" ? "labels hiding" : "labels"}>
          <text className="arrow-label appear step-1" x={800} y={407} textAnchor="middle">offline_access</text>
          <text className="arrow-label appear step-2" x={800} y={444} textAnchor="middle">refresh_token - API</text>
          <text className="arrow-label appear step-4" x={320} y={425} textAnchor="end">aud: API</text>
        </g>
      )}

      {Object.entries(boxes).map(([key, box]) => (
        <g key={key} className={key === "web" || key === "api" ? "service hot" : "service dim"}>
          <rect x={box.x - boxWidth / 2} y={box.y - boxHeight / 2} width={boxWidth} height={boxHeight} rx={4} />
          {box.label.map((line, index) => (
            <text key={line} x={box.x} y={box.y + (index - (box.label.length - 1) / 2) * 30 + 9} textAnchor="middle">{line}</text>
          ))}
        </g>
      ))}
    </svg>
    <div className="button-row diagram-buttons">
      <button className={answered ? "big dark" : "primary big"} onClick={toggle}>
        {answered ? "What we got" : "What we need"}
      </button>
    </div>
    </>
  );
}

// Arrowhead sizes, in the line's own units: the marker's width times the stroke width (see the CSS).
const headLength = { dim: 7 * 3, done: 7 * 3, hot: 5 * 6 };

// A line that stops where its arrowhead starts, so the line never shows through the triangle. "to" is the tip.
function Arrow({ kind, from, to }: { kind: "dim" | "done" | "hot"; from: [number, number]; to: [number, number] }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const shorten = headLength[kind] / length;
  return (
    <line className={`arrow ${kind}`} x1={x1} y1={y1} x2={x2 - (x2 - x1) * shorten} y2={y2 - (y2 - y1) * shorten}
      markerEnd={`url(#arrow-${kind})`} />
  );
}

// The red cross's two strokes, worked out here rather than with an SVG rotate(): browsers don't agree on what a
// rotate() on a group turns around. Centred on the middle of the app to API line, each stroke 51 long, turned 42°
// from an upright X so neither runs along the arrow.
const crossCentre = { x: 356, y: 398 };
const crossStrokes = [45 + 42, 135 + 42].map((degrees) => {
  const radians = (degrees * Math.PI) / 180;
  const dx = Math.cos(radians) * 25.5;
  const dy = Math.sin(radians) * 25.5;
  return [crossCentre.x - dx, crossCentre.y - dy, crossCentre.x + dx, crossCentre.y + dy];
});
