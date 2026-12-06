import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type AuthorizePreview, type LoginChoice, type PendingRequest, type TraceEntry, type User } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel, Value } from "./Panels";
import { Tokens } from "./Tokens";
import { askedScopes, scopeComment } from "./scopes";
import { decode } from "./jwt";
import { ServiceDiagram } from "./Diagram";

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
  // The refresh token from the sign-in, then the one from each exchange.
  const refreshTokens = [codeExchange, ...refreshes].flatMap((entry, index) =>
    tokensIn(entry?.responseBody, ["refresh_token"]).map((token) => ({
      from: index === 0 ? "Sign-in" : `Exchange ${index}`, raw: token.raw })));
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
        <ServiceDiagram
          ariaLabel="The calendar app calls Entra and Microsoft Graph, and the API calls Graph (dimmed); the calendar app calls its own Kick-Ass Calendar API (highlighted)"
          lit={["web", "api"]}
          arrows={[
            // Chapter 1: signing in.
            { kind: "dim", from: [580, 455], to: [712, 340] },
            // Already in place: chapter 1 got the profile picture from Graph.
            { kind: "done", from: [500, 455], to: [500, 125] },
            // Chapter 3, later: the API calls Graph for the user.
            { kind: "dim", from: [250, 240], to: [376, 108] },
            // This chapter: the calendar app calls its own API.
            { kind: "hot", from: [420, 455], to: [292, 342] },
          ]}
          cross={{ x: 356, y: 398 }}
          // Ask for a refresh token, send it back to Entra for a token for the API, and that token's aud as the cross goes.
          labels={[
            { text: "offline_access", x: 800, y: 407, anchor: "middle", step: 1 },
            { text: "refresh_token - API", x: 800, y: 444, anchor: "middle", step: 2 },
            { text: "aud: API", x: 320, y: 425, anchor: "end", step: 3 },
          ]}
        />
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
              {/* Every refresh token so far, newest last: each exchange brings a new one. */}
              <PanelTitle>The refresh tokens</PanelTitle>
              <ol className="mono-panel token-history">
                {refreshTokens.map((token, index) => (
                  <li key={token.from} className={index === refreshTokens.length - 1 ? "current" : undefined}>
                    <span className="token-from">{token.from}</span>
                    <Value text={token.raw} />
                    {index === refreshTokens.length - 1 && <span className="token-current">current</span>}
                  </li>
                ))}
              </ol>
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

