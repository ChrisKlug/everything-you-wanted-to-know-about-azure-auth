import { useEffect, useRef, useState, type ReactNode } from "react";
import { displayLocal, useLocalNames } from "./localNames";

// Long values (tokens, state, nonce, code) are cut short: the start and the end, so a new token looks new (an Entra
// refresh token's first part is the same every time). Click to see all of it, click again to cut it short again.
const cutAt = 60;
const keepStart = 32;
const keepEnd = 24;

export function Value({ text: raw, className, whole }: { text: string; className?: string; whole?: boolean }) {
  const [open, setOpen] = useState(false);
  useLocalNames();
  const text = displayLocal(raw);
  if (whole || text.length <= cutAt) return <span className={className}>{text}</span>;
  return (
    <span className={`${className ?? ""} expandable`} title={open ? "Click to shorten" : "Click to see all of it"}
      onClick={() => setOpen(!open)}>
      {open ? text : `${text.slice(0, keepStart)}…${text.slice(-keepEnd)}`}
    </span>
  );
}

// What MSAL (inside Azure.Identity and Microsoft.Identity.Web) adds to every request for its own use: telemetry,
// correlation and capabilities. Not part of the protocol, so not on screen. Display only: the request went as it was.
const libraryParameters = new Set([
  "client_info", "x-client-sku", "x-client-ver", "x-client-os", "x-client-cpu", "x-client-dm",
  "x-client-current-telemetry", "x-client-last-telemetry", "x-app-name", "x-app-ver", "x-ms-lib-capability",
  "client-request-id", "return-client-request-id", "x-anchormailbox", "brk_client_id", "brk_redirect_uri",
]);
const shown = ({ key }: { key: string }) => !libraryParameters.has(key.toLowerCase());

// A URL with its query string one parameter per line, the way the old app showed it. A parameter that just changed
// lights up for a moment. The ones named in "important" are the ones you get to choose.
export function UrlPanel({ method, url, parameters, important = [], extra }: {
  method: string;
  url: string;
  parameters?: { key: string; value: string }[];
  important?: string[];
  extra?: ReactNode;
}) {
  useLocalNames();
  const [rawBase, query] = url.split("?", 2);
  const base = displayLocal(rawBase);
  const params = (parameters ?? (query ? [...new URLSearchParams(query).entries()].map(([key, value]) => ({ key, value })) : [])).filter(shown);
  const changed = useChanged(params);
  return (
    <pre className="mono-panel url-panel">
      <span className="url-line"><span className="url-method">{method}</span> {base}</span>
      {params.map(({ key, value }, index) => (
        <span key={key} className={`url-line url-param ${changed.includes(key) ? "changed" : ""}`}>
          {index === 0 ? "?" : "&"}
          {/* The parts you choose (scope, response_type) are shown whole. */}
          <span className="url-name">{key}</span>=<Value text={value} className={important.includes(key) ? "important" : "url-value"} whole={important.includes(key)} />
        </span>
      ))}
      {extra}
    </pre>
  );
}

// Which parameters are new or different since the last render, for a second.
function useChanged(params: { key: string; value: string }[]): string[] {
  const previous = useRef<Map<string, string> | null>(null);
  const [changed, setChanged] = useState<string[]>([]);
  const signature = params.map(({ key, value }) => `${key}=${value}`).join("&");

  useEffect(() => {
    const before = previous.current;
    previous.current = new Map(params.map(({ key, value }) => [key, value]));
    if (!before) return;
    const different = params.filter(({ key, value }) => before.get(key) !== value).map(({ key }) => key);
    if (different.length === 0) return;
    setChanged(different);
    const timer = window.setTimeout(() => setChanged([]), 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return changed;
}

// A form post body (key=value&...), one field per line, decoded.
export function FormPanel({ body, important = [] }: { body: string; important?: string[] }) {
  const fields = body.split("&").filter(Boolean).map((pair) => {
    const [key, value = ""] = pair.split("=", 2);
    return { key, value: decodeURIComponent(value.replace(/\+/g, " ")) };
  }).filter(shown);
  return (
    <pre className="mono-panel url-panel">
      {fields.map(({ key, value }, index) => (
        <span key={`${index}-${key}`} className="url-line url-form">
          <span className="url-name">{key}</span>=<Value text={value} className={important.includes(key) ? "important" : "url-value"} />
        </span>
      ))}
    </pre>
  );
}

// JSON one property per line, long strings cut short. Anything else as it is.
// comments: a code comment after a top-level property, like "// Entra added email".
// rows: cap the panel at that many lines, and scroll the rest.
export function BodyPanel({ text, important = [], comments = {}, rows }: { text: string; important?: string[]; comments?: Record<string, string>; rows?: number }) {
  const style = rows ? { maxHeight: `${rows * 1.4}em`, overflowY: "auto" as const } : undefined;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return <pre className="mono-panel" style={style}>{text}</pre>;
  }
  return <pre className="mono-panel url-panel" style={style}><Json value={json} important={important} comments={comments} indent={0} /></pre>;
}

function Json({ value, important, comments = {}, indent }: { value: unknown; important: string[]; comments?: Record<string, string>; indent: number }): ReactNode {
  const pad = "  ".repeat(indent);
  if (value === null || typeof value !== "object") {
    return typeof value === "string" ? <>"<Value text={value} className="url-value" />"</> : <span className="url-value">{String(value)}</span>;
  }
  const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item] as const) : Object.entries(value);
  const [open, close] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  return (
    <>
      {open}
      {entries.map(([key, item], index) => (
        <span key={key} className="url-line">
          {pad}  {!Array.isArray(value) && <><span className={important.includes(key) ? "important" : "url-name"}>"{key}"</span>: </>}
          <Json value={item} important={important} indent={indent + 1} />
          {index < entries.length - 1 ? "," : ""}
          {indent === 0 && comments[key] && <span className="claim-comment">  // {comments[key]}</span>}
        </span>
      ))}
      {pad}{close}
    </>
  );
}

export function Status({ code }: { code: number }) {
  return <span className={`response-status ${code < 400 ? "ok" : "error"}`}>{code}</span>;
}
