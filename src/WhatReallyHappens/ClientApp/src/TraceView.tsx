import { useEffect, useRef, useState } from "react";
import { bff, type TraceEntry } from "./bff";
import { findTokens } from "./jwt";
import { TokenView } from "./TokenView";

const kindLabels: Record<TraceEntry["kind"], string> = {
  browser: "Browser",
  backchannel: "Backend → Entra",
  api: "Backend → API",
};

// Every request since the last Clear, oldest first. New ones appear at the bottom, and the newest is open.
export function TraceView() {
  const [entries, setEntries] = useState<TraceEntry[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [showDiscovery, setShowDiscovery] = useState(false);
  const last = useRef(0);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const fresh = await bff.trace(last.current);
        if (stopped || fresh.length === 0) return;
        last.current = fresh[fresh.length - 1].id;
        setEntries((current) => [...current, ...fresh]);
        setOpen(fresh[fresh.length - 1].id);
      } catch {
        // The backend restarting isn't worth a message on stage.
      }
    };
    load();
    const timer = window.setInterval(load, 1500);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries.length]);

  // Discovery documents and signing keys are real, but noisy. Shown when asked for.
  const isDiscovery = (entry: TraceEntry) => /openid-configuration|discovery\/v2\.0\/keys/.test(entry.url);
  const visible = entries.filter((entry) => showDiscovery || !isDiscovery(entry));
  const hidden = entries.length - visible.length;

  if (entries.length === 0) {
    return <p className="empty">Nothing yet. Press Login, and every request shows up here.</p>;
  }

  return (
    <div className="trace">
      {hidden > 0 && (
        <button className="link" onClick={() => setShowDiscovery(true)}>
          Show {hidden} discovery and key request{hidden === 1 ? "" : "s"}
        </button>
      )}
      {visible.map((entry, index) => (
        <section key={entry.id} className={`entry ${entry.kind}`}>
          <h2 onClick={() => setOpen(open === entry.id ? null : entry.id)}>
            <span className="number">{index + 1}</span>
            <span className="title">{entry.title}</span>
            <span className={`kind ${entry.kind}`}>{kindLabels[entry.kind]}</span>
            {entry.status !== null && <span className={`status s${Math.floor(entry.status / 100)}`}>{entry.status}</span>}
          </h2>
          {open === entry.id && <EntryDetails entry={entry} />}
        </section>
      ))}
      <div ref={bottom} />
    </div>
  );
}

function EntryDetails({ entry }: { entry: TraceEntry }) {
  const tokens = [...findTokens(entry.url), ...findTokens(entry.requestBody), ...findTokens(entry.responseBody)];
  return (
    <div className="details">
      <div className="request-line">
        <strong>{entry.method}</strong> <UrlView url={entry.url} />
      </div>
      <Headers headers={entry.requestHeaders} />
      {entry.requestBody && <Body text={entry.requestBody} />}
      {entry.status !== null && (
        <>
          <div className="response-line">← {entry.status}</div>
          <Headers headers={entry.responseHeaders} />
          {entry.responseBody && <Body text={entry.responseBody} />}
        </>
      )}
      {tokens.length > 0 && (
        <div className={tokens.length > 1 ? "tokens side-by-side" : "tokens"}>
          {tokens.map((token) => <TokenView key={token.raw} token={token} />)}
        </div>
      )}
    </div>
  );
}

// The query string, one parameter per line, because that's where the interesting parts of an authorize URL are.
function UrlView({ url }: { url: string }) {
  const [base, query] = url.split("?", 2);
  if (!query) return <code>{url}</code>;
  return (
    <code>
      {base}
      {[...new URLSearchParams(query).entries()].map(([key, value], index) => (
        <span key={`${index}-${key}`} className="param">
          <br />
          {index === 0 ? "?" : "&"}
          <span className="key">{key}</span>=<span className="value">{value}</span>
        </span>
      ))}
    </code>
  );
}

function Headers({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers);
  if (entries.length === 0) return null;
  return (
    <details className="headers">
      <summary>{entries.length} headers</summary>
      {entries.map(([name, value]) => (
        <div key={name}><span className="key">{name}</span>: {value}</div>
      ))}
    </details>
  );
}

// JSON pretty-printed, form posts one field per line, anything else as it is.
function Body({ text }: { text: string }) {
  let pretty = text;
  try {
    pretty = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    if (/^[\w.-]+=/.test(text)) {
      pretty = text.split("&").map((pair) => {
        const [key, value = ""] = pair.split("=", 2);
        return `${key}=${decodeURIComponent(value.replace(/\+/g, " "))}`;
      }).join("\n");
    }
  }
  return <pre className="body">{pretty}</pre>;
}
