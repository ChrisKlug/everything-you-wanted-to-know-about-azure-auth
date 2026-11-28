import { useEffect, useState } from "react";
import { bff, type LoginChoice, type Photo, type ResponseType, type TraceEntry, type User } from "./bff";

const storageKey = "what-really-happens.login";

function loadChoice(): LoginChoice {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    if (saved) return saved;
  } catch {
    // Private window or blocked storage: start from the defaults.
  }
  return { responseType: "id_token", userRead: false, pause: true };
}

function saveChoice(choice: LoginChoice) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(choice));
  } catch {
    // Not remembered, that's all.
  }
}

// Chapter 1: what Login asks for, the request before it goes, and the profile picture.
export function SignIn({ user }: { user: User }) {
  const [choice, setChoice] = useState<LoginChoice>(loadChoice);
  const [pending, setPending] = useState<TraceEntry | null>(null);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);

  // Back from a paused Login (?authorize=<id>) or a failed one (?signin=failed).
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const authorize = query.get("authorize");
    if (authorize) bff.traceEntry(Number(authorize)).then(setPending).catch(() => {});
    if (query.get("signin") === "failed") setFailed(true);
    if (authorize || query.has("signin")) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const update = (change: Partial<LoginChoice>) => {
    const next = { ...choice, ...change };
    setChoice(next);
    saveChoice(next);
  };

  const setResponseType = (responseType: ResponseType) => update({ responseType });

  const getPhoto = async () => {
    setLoadingPhoto(true);
    try {
      setPhoto(await bff.photo());
    } finally {
      setLoadingPhoto(false);
    }
  };

  // The access token when there is one, otherwise the id_token. The same rule the backend uses.
  const tokens = user.isAuthenticated ? user.tokens : [];
  const willUse = tokens.includes("access_token") ? "access_token" : tokens.includes("id_token") ? "id_token" : null;
  const codeFlow = choice.responseType === "code";

  return (
    <section className="signin">
      <div className="choices">
        <div className="segmented" role="group" aria-label="Response type">
          <span className="label">response_type</span>
          <button className={!codeFlow ? "active" : ""} onClick={() => setResponseType("id_token")}>id_token</button>
          <button className={codeFlow ? "active" : ""} onClick={() => setResponseType("code")}>code</button>
        </div>
        <label className={codeFlow ? "toggle" : "toggle disabled"}>
          <input type="checkbox" disabled={!codeFlow} checked={codeFlow && choice.userRead}
            onChange={(event) => update({ userRead: event.target.checked })} />
          <code>User.Read</code>
        </label>
        <label className="toggle quiet">
          <input type="checkbox" checked={choice.pause} onChange={(event) => update({ pause: event.target.checked })} />
          Show the request first
        </label>
        <button className="primary" onClick={() => bff.login(choice)}>Login</button>
      </div>

      {pending && (
        <div className="banner">
          <span>This is what the browser sends to Entra. Nothing has gone yet.</span>
          <button className="primary" onClick={() => { window.location.href = pending.url; }}>Send it</button>
        </div>
      )}
      {failed && <div className="banner error">Entra said no. It's the last request below.</div>}

      <div className="photo">
        <button onClick={getPhoto} disabled={!willUse || loadingPhoto}>Profile picture</button>
        {willUse && <span className={`badge ${willUse}`}>uses the {willUse}</span>}
        {photo?.picture && <img src={photo.picture} alt="Profile picture from Microsoft Graph" />}
        {photo && !photo.picture && <span className="status s4">{photo.status}</span>}
      </div>
    </section>
  );
}
