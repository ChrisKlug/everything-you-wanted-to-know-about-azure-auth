import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type AuthorizePreview, type LoginChoice, type Photo, type TraceEntry, type User } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { Tokens } from "./Tokens";

const storageKey = "what-really-happens.chapter-1";

function loadChoice(): LoginChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    if (saved?.responseType) return { responseType: saved.responseType, userRead: !!saved.userRead };
  } catch {
    // Private window or blocked storage: start from the defaults.
  }
  return { responseType: "id_token", userRead: false };
}

function saveChoice(choice: LoginChoice) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(choice));
  } catch {
    // Not remembered, that's all.
  }
}

function formFields(body: string | null | undefined): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const pair of (body ?? "").split("&").filter(Boolean)) {
    const [key, value = ""] = pair.split("=", 2);
    fields[key] = decodeURIComponent(value.replace(/\+/g, " "));
  }
  return fields;
}

// Chapter 1: signing in. The page fills from top to bottom as the flow gets there, like the old app.
export function Chapter1({ nextChapter }: { nextChapter?: { path: string; title: string } }) {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [preview, setPreview] = useState<AuthorizePreview | null>(null);
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sending, setSending] = useState(false);
  // The backend has swapped the code already. The response stays hidden until "Exchange the code", so it plays like
  // the button does it.
  const [exchangeShown, setExchangeShown] = useState(false);
  // How many sections are shown: Login, then one more for each Next.
  const [shown, setShown] = useState(2);

  useEffect(() => {
    bff.trace(0).then(setEntries).catch(() => setEntries([]));
    bff.user().then(setUser).catch(() => {});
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
  const callback = run.find((entry) => entry.kind === "browser" && entry.method !== "GET");
  const exchange = run.find((entry) => entry.kind === "backchannel" && entry.url.endsWith("/oauth2/v2.0/token"));
  const sentBack = formFields(callback?.requestBody);

  const tokens: { name: string; raw: string }[] = [];
  if (exchange?.status === 200 && exchange.responseBody) {
    const body = JSON.parse(exchange.responseBody);
    if (body.id_token) tokens.push({ name: "id_token", raw: body.id_token });
    if (body.access_token) tokens.push({ name: "access_token", raw: body.access_token });
  } else if (sentBack.id_token) {
    tokens.push({ name: "id_token", raw: sentBack.id_token });
  }

  // The access token when there is one, otherwise the id_token. The same rule the backend uses.
  const held = user.isAuthenticated ? user.tokens : [];
  const willUse = held.includes("access_token") ? "access_token" : held.includes("id_token") ? "id_token" : null;

  const getPhoto = async () => {
    setSending(true);
    try {
      setPhoto(await bff.photo());
    } finally {
      setSending(false);
    }
  };


  const codeFlow = choice.responseType === "code";
  // The profile picture needs a token from this sign-in, not one left in the cookie from an earlier one.
  const showPhoto = tokens.length > 0 && willUse !== null;
  // The steps of this sign-in, in order. They appear one at a time: back from Entra shows the first, and each Next the
  // one after it. Only the newest is open.
  type Step = "signin" | "callback" | "response" | "tokens" | "photo";
  const steps: Step[] = ["signin"];
  if (callback) steps.push("callback");
  // The code flow gets "The response" (status, JSON and the tokens) once Exchange the code is pressed. The id_token
  // flow has no token request, so its token gets a section of its own.
  if (exchange && exchangeShown) steps.push("response");
  else if (!exchange && tokens.length) steps.push("tokens");
  if (showPhoto) steps.push("photo");
  const visible = steps.slice(0, shown);
  const newest = visible[visible.length - 1];
  const isShown = (step: Step) => visible.includes(step);
  const nextTitles: Record<Step, string> = {
    signin: "",
    callback: "Entra sends you back",
    response: "The response",
    tokens: "What it got",
    photo: "The profile picture",
  };
  // At the bottom of the newest section, while there's more to show.
  const next = (step: Step) => newest === step && steps.length > visible.length && (!exchange || exchangeShown) && (
    <button className="big next" onClick={() => setShown(shown + 1)}>Next: {nextTitles[steps[visible.length]]}</button>
  );

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section title="Signing in: the app sends you to Entra" snippet="Chapter 1: signing in" newest={newest === "signin"}>
        <div className="options">
          <fieldset className="option-panel">
            <legend className="panel-title">scope</legend>
            <label className="check"><input type="checkbox" checked disabled /> <code>openid</code></label>
            <label className="check"><input type="checkbox" checked disabled /> <code>profile</code></label>
            <label className={codeFlow ? "check" : "check disabled"}>
              <input type="checkbox" disabled={!codeFlow} checked={codeFlow && choice.userRead}
                onChange={(event) => update({ userRead: event.target.checked })} /> <code>User.Read</code>
            </label>
          </fieldset>
          <fieldset className="option-panel">
            <legend className="panel-title">response_type</legend>
            <label className="check">
              <input type="radio" name="response_type" checked={!codeFlow} onChange={() => update({ responseType: "id_token" })} /> <code>id_token</code>
            </label>
            <label className="check">
              <input type="radio" name="response_type" checked={codeFlow} onChange={() => update({ responseType: "code" })} /> <code>code</code>
            </label>
          </fieldset>
        </div>
        <PanelTitle>The request</PanelTitle>
        {preview && (
          <UrlPanel method="GET" url={preview.endpoint} parameters={preview.parameters} important={["response_type", "scope"]} />
        )}
        <button className="primary big" onClick={() => bff.login(choice)}>Login</button>
      </Section>

      {callback && isShown("callback") && (
        <Section title="Entra sends you back" newest={newest === "callback"}>
          <PanelTitle>Came back via {callback.method === "POST" ? "form_post" : "query"}</PanelTitle>
          {sentBack.error ? (
            <div className="alert">
              <div className="alert-code">{sentBack.error}</div>
              <div>{sentBack.error_description}</div>
            </div>
          ) : (
            <FormPanel body={callback.requestBody ?? ""} important={["id_token", "code"]} />
          )}

          {/* The code flow: the backend swaps the code for tokens. The request first, the response on the button. */}
          {exchange && (
            <>
              <PanelTitle>The backend swaps the code for tokens</PanelTitle>
              <UrlPanel method="POST" url={exchange.url} />
              <FormPanel body={exchange.requestBody ?? ""} important={["code", "code_verifier", "client_secret"]} />
              {!exchangeShown && (
                <button className="primary big" onClick={() => { setExchangeShown(true); setShown(shown + (showPhoto ? 2 : 1)); }}>Exchange the code</button>
              )}
            </>
          )}
          {next("callback")}
        </Section>
      )}

      {exchange && isShown("response") && (
        <Section title="The response" newest={newest === "response"} keepOpen={newest === "photo"}
          scroll={newest === "response" || newest === "photo"}>
          <Status code={exchange.status ?? 0} />
          {exchange.responseBody && (
            <BodyPanel text={exchange.responseBody} important={["id_token", "access_token"]} comments={scopeComment(run, exchange)} />
          )}
          {tokens.length > 0 && <Tokens tokens={tokens} />}
        </Section>
      )}

      {tokens.length > 0 && isShown("tokens") && (
        <Section title="What it got" newest={newest === "tokens"}>
          <Tokens tokens={tokens} />
          {next("tokens")}
        </Section>
      )}

      {showPhoto && isShown("photo") && (
        <Section title="The profile picture" snippet="Chapter 1: the profile picture" newest={newest === "photo"}
          scroll={newest === "photo" && !exchange}>
          <PanelTitle>The request</PanelTitle>
          <UrlPanel method="GET" url="https://graph.microsoft.com/v1.0/me/photo/$value"
            extra={<span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className={`badge ${willUse}`}>{willUse}</span></span>} />
          <button className="primary big" onClick={getPhoto} disabled={sending}>Send</button>
          {photo && <PhotoResponse photo={photo} />}
        </Section>
      )}

      {nextChapter && photo?.picture && (
        <a className="next-chapter" href={nextChapter.path}>Next: {nextChapter.title}</a>
      )}
    </div>
  );
}

function PhotoResponse({ photo }: { photo: Photo }) {
  return (
    <ScrollHere>
      <PanelTitle>The response</PanelTitle>
      <Status code={photo.status} />
      {photo.picture ? <img className="response-image" src={photo.picture} alt="Profile picture from Microsoft Graph" /> : photo.error && <BodyPanel text={photo.error} />}
    </ScrollHere>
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

// Entra answers with every scope the access token has, which can be more than was asked for: with openid, it adds
// email on its own. Say so next to scope, so the difference from the request isn't a mystery.
function scopeComment(run: TraceEntry[], exchange: TraceEntry): Record<string, string> {
  const authorize = run.find((entry) => entry.kind === "browser" && entry.method === "GET");
  const asked = new URLSearchParams(authorize?.url.split("?")[1] ?? "").get("scope")?.split(" ") ?? [];
  let got: string[] = [];
  try {
    got = String(JSON.parse(exchange.responseBody ?? "{}").scope ?? "").split(" ").filter(Boolean);
  } catch {
    return {};
  }
  // Graph's scopes can come back as full URIs (https://graph.microsoft.com/User.Read): compare the names.
  const bare = (scope: string) => scope.replace(/^https:\/\/graph\.microsoft\.com\//i, "").toLowerCase();
  const added = got.filter((scope) => !asked.some((wanted) => bare(wanted) === bare(scope)));
  return added.length ? { scope: `Entra added ${added.join(", ")}` } : {};
}
