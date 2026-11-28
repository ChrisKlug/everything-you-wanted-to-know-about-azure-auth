import { useEffect, useState } from "react";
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
export function Chapter1() {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [preview, setPreview] = useState<AuthorizePreview | null>(null);
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [user, setUser] = useState<User>({ isAuthenticated: false });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sending, setSending] = useState(false);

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

  const startOver = async () => {
    await bff.clearTrace();
    await bff.logout();
    window.location.reload();
  };

  const codeFlow = choice.responseType === "code";
  let number = 0;
  // The newest section scrolls into view when the page comes back from Entra.
  const last = !callback ? "signin" : !tokens.length ? (exchange ? "exchange" : "callback") : willUse ? "photo" : "tokens";

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section number={++number} title="Signing in: the app sends you to Entra" snippet="Chapter 1: signing in">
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

      {callback && (
        <Section number={++number} title="Entra sends you back" focus={last === "callback" || (last !== "signin" && !exchange && !tokens.length)}>
          <PanelTitle>Came back via {callback.method === "POST" ? "form_post" : "query"}</PanelTitle>
          {sentBack.error ? (
            <div className="alert">
              <div className="alert-code">{sentBack.error}</div>
              <div>{sentBack.error_description}</div>
            </div>
          ) : (
            <FormPanel body={callback.requestBody ?? ""} important={["id_token", "code"]} />
          )}
        </Section>
      )}

      {exchange && (
        <Section number={++number} title="The backend swaps the code for tokens" focus={last === "exchange"}>
          <PanelTitle>The request</PanelTitle>
          <UrlPanel method="POST" url={exchange.url} />
          <FormPanel body={exchange.requestBody ?? ""} important={["code", "code_verifier", "client_secret"]} />
          <PanelTitle>The response</PanelTitle>
          <Status code={exchange.status ?? 0} />
          {exchange.responseBody && <BodyPanel text={exchange.responseBody} important={["id_token", "access_token"]} />}
        </Section>
      )}

      {tokens.length > 0 && (
        <Section number={++number} title="What it got" focus={last === "tokens"}>
          <Tokens tokens={tokens} />
        </Section>
      )}

      {willUse && (
        <Section number={++number} title="The profile picture" snippet="Chapter 1: the profile picture" focus={last === "photo" && !photo}>
          <PanelTitle>The request</PanelTitle>
          <UrlPanel method="GET" url="https://graph.microsoft.com/v1.0/me/photo/$value"
            extra={<span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className={`badge ${willUse}`}>{willUse}</span></span>} />
          <button className="primary big" onClick={getPhoto} disabled={sending}>Send</button>
          {photo && <PhotoResponse photo={photo} />}
        </Section>
      )}

      <footer className="chapter-footer">
        <button className="link" onClick={startOver}>Start over</button>
      </footer>
    </div>
  );
}

function PhotoResponse({ photo }: { photo: Photo }) {
  return (
    <div className="step-anchor" ref={(element) => element?.scrollIntoView({ behavior: "smooth", block: "start" })}>
      <PanelTitle>The response</PanelTitle>
      <Status code={photo.status} />
      {photo.picture ? <img className="response-image" src={photo.picture} alt="Profile picture from Microsoft Graph" /> : photo.error && <BodyPanel text={photo.error} />}
    </div>
  );
}
