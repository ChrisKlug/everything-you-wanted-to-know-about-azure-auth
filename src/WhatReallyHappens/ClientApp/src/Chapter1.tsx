import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type AuthorizePreview, type LoginChoice, type Photo, type TraceEntry, type User } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { Tokens } from "./Tokens";
import { askedScopes, scopeComment } from "./scopes";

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
export function Chapter1({ onDone }: { onDone: () => void }) {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [preview, setPreview] = useState<AuthorizePreview | null>(null);
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sending, setSending] = useState(false);
  // The backend has swapped the code already. The response stays hidden until "Exchange the code", so it plays like
  // the button does it.
  const [exchangeShown, setExchangeShown] = useState(false);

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

  // The chapter is done when the picture comes back, with the access token.
  useEffect(() => {
    if (photo?.picture) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  const getPhoto = async () => {
    setSending(true);
    try {
      setPhoto(await bff.photo());
    } finally {
      setSending(false);
    }
  };


  const codeFlow = choice.responseType === "code";
  // The profile picture needs a token from this sign-in, not one left in the cookie from an earlier one. Only with an
  // access token: the id_token isn't sent anywhere on stage ("it says who I am, not what I'm allowed to do").
  const showPhoto = tokens.length > 0 && willUse === "access_token";
  // The steps of this sign-in, in order. No Next buttons: back from Entra, everything that happened shows at once.
  // The code flow waits for Exchange the code, which folds the callback and opens the response and the Graph call.
  type Step = "signin" | "callback" | "response" | "tokens" | "photo";
  const steps: Step[] = ["signin"];
  if (callback) steps.push("callback");
  // The code flow gets "The response" (status, JSON and the tokens) once Exchange the code is pressed. The id_token
  // flow has no token request, so its token gets a section of its own.
  if (exchange && exchangeShown) steps.push("response");
  else if (!exchange && tokens.length) steps.push("tokens");
  if (showPhoto && (!exchange || exchangeShown)) steps.push("photo");
  const isShown = (step: Step) => steps.includes(step);

  // What's open, and the one the page scrolls to (the first of them).
  const open: Step[] = !callback ? ["signin"]
    : exchange ? (exchangeShown ? ["response", "photo"] : ["callback"])
    : ["callback", "tokens", "photo"];
  const scrollTo = open.find(isShown) ?? "signin";
  const sectionState = (step: Step) => ({ newest: scrollTo === step, keepOpen: open.includes(step), scroll: scrollTo === step });

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section title="Signing in: the app sends you to Entra" snippet="Chapter 1: signing in" {...sectionState("signin")}>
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
        <Section title="Entra sends you back" {...sectionState("callback")}>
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
                <button className="primary big" onClick={() => setExchangeShown(true)}>Exchange the code</button>
              )}
            </>
          )}
        </Section>
      )}

      {exchange && isShown("response") && (
        <Section title="The response" {...sectionState("response")}>
          <Status code={exchange.status ?? 0} />
          {exchange.responseBody && (
            <BodyPanel text={exchange.responseBody} important={["id_token", "access_token"]} comments={scopeComment(askedScopes(run.find((entry) => entry.kind === "browser" && entry.method === "GET")?.url), exchange.responseBody)} />
          )}
          {tokens.length > 0 && <Tokens tokens={tokens} />}
        </Section>
      )}

      {tokens.length > 0 && isShown("tokens") && (
        <Section title="What it got" {...sectionState("tokens")}>
          <Tokens tokens={tokens} />
        </Section>
      )}

      {showPhoto && isShown("photo") && (
        <Section title="Calling the Graph API" {...sectionState("photo")}
          snippet={willUse === "access_token" ? "Chapter 1: the profile picture, with the access token" : "Chapter 1: the profile picture, with the id_token"}>
          <PanelTitle>The request</PanelTitle>
          <UrlPanel method="GET" url="https://graph.microsoft.com/v1.0/me/photo/$value"
            extra={<span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className={`badge ${willUse}`}>{willUse}</span></span>} />
          <button className="primary big" onClick={getPhoto} disabled={sending}>Send</button>
          {photo && <PhotoResponse photo={photo} />}
        </Section>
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

