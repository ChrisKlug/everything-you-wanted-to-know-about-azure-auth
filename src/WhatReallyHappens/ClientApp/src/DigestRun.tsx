import { useEffect, useRef, useState, type ReactNode } from "react";
import type { TraceEntry } from "./bff";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { Tokens } from "./Tokens";
import { decode } from "./jwt";

// A run of the digest, as chapters 4 and 5 show it: what the digest did, and below each call what the service it
// called did (the API, the token service playing the platform).

// One run of the digest: what it did, and how it ended. Its call to the API is followed by what the API did (the API's
// own client credentials request, and its call to Graph).
export type DigestRun = { inside: TraceEntry[]; end: TraceEntry };

export function digestRuns(entries: TraceEntry[]): DigestRun[] {
  const runs: DigestRun[] = [];
  let inside: TraceEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === "inside-digest") inside.push(entry);
    else if (entry.kind === "digest-run") {
      runs.push({ inside, end: entry });
      inside = [];
    }
  }
  return runs;
}

export const isTokenRequest = (entry: TraceEntry) => entry.url.endsWith("/oauth2/v2.0/token");

// Done when the run sent its mail and nothing on the way said no: not Entra, not the API, not Graph behind it.
export function runWorked(run?: DigestRun): boolean {
  return !!run && run.end.status === 200 && run.inside.some((entry) => !isTokenRequest(entry) && !isManagedIdentityRequest(entry))
    && run.inside.every((entry) => (entry.status ?? 0) < 400);
}

// The token service's own request to Entra, sent back through the digest. Its old title ("The platform asks...") too,
// for traces recorded before it was renamed.
export const isTokenServiceRequest = (entry: TraceEntry) =>
  entry.kind === "inside-digest" && (entry.title.startsWith("The token service") || entry.title.startsWith("The platform"));

// The digest asking "the platform" (the token service) for its managed identity's token.
export const isManagedIdentityRequest = (entry: TraceEntry) => new URL(entry.url, "https://x").pathname.endsWith("/msi/token");

// What the digest did, request by request. A failure shows on the request that failed (Graph's 403 on "The API calls Graph"). Each request and token folds. The first request (the
// digest's token) starts open; the rest, and every token, start folded, to open one at a time while talking about it.
export function RunResult({ run }: { run: DigestRun }) {
  return (
    <ScrollHere>
      {run.inside.map((entry, index) => <DigestRequest key={entry.id} entry={entry} folded={index > 0} />)}
    </ScrollHere>
  );
}

// The same run, one column per subscriber (chapter 8): each column has the digest's call for that person and what
// happened behind it. Requests before the first call (the digest's own token) stay above the columns, for everyone.
export function RunColumns({ run, openFirst }: { run: DigestRun; openFirst?: string }) {
  // One column open at a time. Open, it takes the room; the others shrink to their title.
  // Locally the assertion is the Google login (chapter 6), which would only confuse here: not decoded.
  // openFirst: the column whose user starts with this ("damon") starts open, until someone clicks.
  const [chosen, setOpen] = useState<string | null | undefined>(undefined);
  const common: TraceEntry[] = [];
  const columns: { user: string; entries: TraceEntry[] }[] = [];
  let pending: TraceEntry[] = [];
  for (const entry of run.inside) {
    // Tagged by the digest with whose day it was getting. Older runs aren't: worked out from the calls instead.
    const tagged = entry.requestHeaders.Subscriber;
    if (tagged) {
      const column = columns.find((existing) => existing.user === tagged);
      if (column) column.entries.push(entry);
      else columns.push({ user: tagged, entries: [entry] });
      continue;
    }
    const user = /\/users\/([^/?]+)/.exec(new URL(entry.url, "https://x").pathname)?.[1];
    if (entry.title.startsWith("The digest calls") && user) {
      columns.push({ user: decodeURIComponent(user), entries: [...pending, entry] });
      pending = [];
    } else if (columns.length === 0) {
      common.push(entry);
    } else if (entry.title.startsWith("The digest asks")) {
      // A token for the next subscriber's tenant: it belongs with their call.
      pending.push(entry);
    } else {
      columns[columns.length - 1].entries.push(entry);
    }
  }

  const sorted = [...columns].sort((a, b) => columnOrder(a.user) - columnOrder(b.user));
  const open = chosen !== undefined ? chosen
    : openFirst ? sorted.find((column) => column.user.toLowerCase().startsWith(openFirst))?.user ?? null : null;

  return (
    <ScrollHere>
      {common.map((entry) => <DigestRequest key={entry.id} entry={entry} folded hideAssertion />)}
      <div className={open ? "run-columns one-open" : "run-columns"}>
        {sorted.map((column) => {
          const failed = column.entries.some((entry) => (entry.status ?? 0) >= 400);
          const isOpen = open === column.user;
          return (
            <div key={column.user} className={isOpen ? "run-column open" : "run-column"}>
              <button className="run-column-title" onClick={() => setOpen(isOpen ? null : column.user)} aria-expanded={isOpen}>
                {column.user.split("@")[0].split(".").map((part) => part.replace(/^\w/, (letter) => letter.toUpperCase())).join(" ")}
                <span className={failed ? "fold-status bad" : "fold-status ok"}>{failed ? "fails" : "works"}</span>
              </button>
              {isOpen && column.entries.map((entry) => <DigestRequest key={entry.id} entry={entry} folded hideAssertion />)}
            </div>
          );
        })}
      </div>
    </ScrollHere>
  );
}

// hideAssertion: the client_assertion was already decoded on its own (chapter 6).
// hideIssued: the token it got is shown elsewhere (chapter 9: in the answer right after it).
export function DigestRequest({ entry, folded, hideAssertion = false, hideIssued = false }: { entry: TraceEntry; folded: boolean; hideAssertion?: boolean; hideIssued?: boolean }) {
  const bearer = entry.requestHeaders.Authorization?.replace(/^Bearer\s+/i, "");
  let issued: string | null = null;
  try {
    const token = JSON.parse(entry.responseBody ?? "{}").access_token;
    if (typeof token === "string") issued = token;
  } catch {
    // Not JSON: nothing issued.
  }

  // The managed identity's own credential, locally: the Google ID token (chapter 5).
  const assertion = entry.requestBody ? new URLSearchParams(entry.requestBody).get("client_assertion") : null;

  const request = (
    <>
      <UrlPanel method={entry.method} url={entry.url} important={["resource", "client_id"]}
        extra={bearer && <span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">access_token {tokenFor(bearer)}</span></span>} />
      {entry.requestBody && <FormPanel body={entry.requestBody} important={["grant_type", "client_secret", "client_assertion", "scope"]} />}
      <Status code={entry.status ?? 0} />
      {entry.responseBody && <BodyPanel text={entry.responseBody} rows={14} important={["access_token", "error", "error_description", "detail"]} />}
    </>
  );
  // Just "access_token": the request above it says who asked for it, and for what.
  const name = issued && "access_token";

  return (
    <div className="inside-request">
      <Fold title={entry.title.replace(/^The platform/, "The token service")} status={entry.status} startOpen={!folded}>{request}</Fold>
      {assertion && !hideAssertion && (
        <Fold title="client_assertion">
          <Tokens tokens={[{ name: "client_assertion", raw: assertion }]} decoded untitled />
        </Fold>
      )}
      {issued && name && !hideIssued && (
        <Fold title={name}>
          <Tokens tokens={[{ name, raw: issued }]} decoded untitled />
        </Fold>
      )}
    </div>
  );
}

// A heading that opens and folds what's under it. Folded to start with, unless startOpen.
export function Fold({ title, status, startOpen = false, children }: { title: string; status?: number | null; startOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="fold-block">
      <button className="panel-title fold-title" onClick={() => setOpen(!open)} aria-expanded={open}>
        {title}
        {status != null && <span className={status < 400 ? "fold-status ok" : "fold-status bad"}>{status}</span>}
      </button>
      {open && children}
    </div>
  );
}

// A result that just arrived: scrolled into view once, when it first shows up.
function ScrollHere({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  return <div ref={ref} className="step-anchor">{children}</div>;
}

// Which access token it is, by its aud: Graph's (the API's own, inside the API), or the API's (the digest's).
function tokenFor(token: string): string {
  const aud = decode(token)?.payload.aud;
  return aud === "00000003-0000-0000-c000-000000000000" || aud === "https://graph.microsoft.com" ? "for Graph" : "for the API";
}

// The order the talk tells it in: Damon, then John, then Dennis. Anyone else after them.
function columnOrder(user: string): number {
  const position = ["damon", "john", "dennis"].findIndex((name) => user.toLowerCase().startsWith(name));
  return position < 0 ? 99 : position;
}
