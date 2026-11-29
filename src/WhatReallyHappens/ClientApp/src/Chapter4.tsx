import { useEffect, useRef, useState, type ReactNode } from "react";
import { bff, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { Tokens } from "./Tokens";
import { decode } from "./jwt";
import { ServiceDiagram } from "./Diagram";
import { SnippetView } from "./SnippetViewer";

const digestSnippets = [
  { label: "HttpClient", name: "Chapter 4: client credentials" },
  { label: "Azure.Identity", name: "Chapter 4: client credentials, Azure.Identity" },
  { label: "Microsoft.Identity.Web", name: "Chapter 4: client credentials, Microsoft.Identity.Web" },
];

// One run of the digest: what it did, and how it ended. Its call to the API is followed by what the API did (the API's
// own client credentials request, and its call to Graph).
type DigestRun = { inside: TraceEntry[]; end: TraceEntry };

function digestRuns(entries: TraceEntry[]): DigestRun[] {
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

const isTokenRequest = (entry: TraceEntry) => entry.url.endsWith("/oauth2/v2.0/token");

type Step = "problem" | "expects" | "run";

// Chapter 4: an app with no user. The digest asks for a token as itself (client credentials), and calls the API for
// each subscriber's day. Assignment required (chapter 2) stops it until the digest has the API's app role: created on
// the API, granted to the digest in the portal, and then it works.
export function Chapter4({ onDone }: { onDone: () => void }) {
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [result, setResult] = useState<{ status: number; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("problem");
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  useEffect(() => {
    load();
  }, []);

  const runs = digestRuns(entries ?? []);
  const latest = runs[runs.length - 1];

  // Done when the run sent its mail and nothing on the way said no: not Entra, not the API, not Graph behind it.
  const worked = (run?: DigestRun) =>
    !!run && run.end.status === 200 && run.inside.some((entry) => !isTokenRequest(entry))
    && run.inside.every((entry) => (entry.status ?? 0) < 400);
  useEffect(() => {
    if (worked(latest)) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (step !== "problem" || runs.length) steps.push("expects");
  if (step === "run" || runs.length) steps.push("run");
  const newest: Step = steps[steps.length - 1];

  const runDigest = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setResult(await bff.runDigest());
      await load();
    } catch {
      setProblem("The digest didn't answer. Is it running in the dashboard?");
    } finally {
      setBusy(false);
    }
  };

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <ServiceDiagram
          ariaLabel="Done before: the calendar app and its API (dimmed). Not yet: the digest calls the API (highlighted), and the digest to Entra (dimmed)"
          lit={["digest", "api"]}
          extra={["digest"]}
          arrows={[
            // Chapters 1 to 3: nothing to do with them now.
            { kind: "dim", from: [580, 455], to: [712, 340] },
            { kind: "dim", from: [500, 455], to: [500, 125] },
            { kind: "dim", from: [420, 455], to: [292, 342] },
            { kind: "dim", from: [292, 275], to: [708, 275] },
            { kind: "dim", from: [250, 244], to: [376, 108] },
            // The digest asks Entra for a token, as itself.
            { kind: "done", from: [292, 470], to: [708, 325] },
            // This chapter: the digest calls the API, with nobody signed in.
            { kind: "hot", from: [170, 455], to: [170, 342] },
          ]}
          cross={{ x: 170, y: 398 }}
          // The arrow goes straight up: an upright X crosses it cleanly.
          crossTurn={0}
          labels={[
            { text: "client_credentials", x: 510, y: 384, anchor: "middle", step: 1 },
            { text: "access_token - API", x: 510, y: 421, anchor: "middle", step: 2 },
            { text: "roles", x: 200, y: 406, anchor: "start", step: 3 },
          ]}
        />
        {newest === "problem" && <button className="big next" onClick={() => setStep("expects")}>Next: What the API expects</button>}
      </Section>

      {steps.includes("expects") && (
        <Section title="What the API expects" newest={newest === "expects"}>
          {/* Sets up the chapter: anyone's day needs the app role, not a scope. */}
          <SnippetView name="Chapter 4: what the API expects" />
          {newest === "expects" && <button className="big next" onClick={() => setStep("run")}>Next: Running the digest</button>}
        </Section>
      )}

      {steps.includes("run") && (
        <Section title="Running the digest" snippets={digestSnippets} newest={newest === "run"}>
          <PanelTitle>The nightly digest, now</PanelTitle>
          <UrlPanel method="POST" url="https://<Digest>/send" />
          <button className="primary big" onClick={runDigest} disabled={busy}>{runs.length ? "Run it again" : "Run the digest"}</button>
          {problem && <div className="alert">{problem}</div>}
          {latest && <RunResult key={latest.end.id} run={latest} body={result?.body ?? null} />}
        </Section>
      )}
    </div>
  );
}

// What the digest did, request by request, and how the run ended. Each request and token folds. The first request (the
// digest's token) starts open; the rest, and every token, start folded, to open one at a time while talking about it.
function RunResult({ run, body }: { run: DigestRun; body: string | null }) {
  return (
    <ScrollHere>
      {run.inside.map((entry, index) => <DigestRequest key={entry.id} entry={entry} folded={index > 0} />)}
      <PanelTitle>How the run ended</PanelTitle>
      <Status code={run.end.status ?? 0} />
      {body && <BodyPanel text={body} rows={6} important={["detail"]} />}
    </ScrollHere>
  );
}

function DigestRequest({ entry, folded }: { entry: TraceEntry; folded: boolean }) {
  const bearer = entry.requestHeaders.Authorization?.replace(/^Bearer\s+/i, "");
  let issued: string | null = null;
  try {
    const token = JSON.parse(entry.responseBody ?? "{}").access_token;
    if (typeof token === "string") issued = token;
  } catch {
    // Not JSON: nothing issued.
  }

  const request = (
    <>
      <UrlPanel method={entry.method} url={entry.url}
        extra={bearer && <span className="url-line url-header"><span className="url-name">Authorization</span>: Bearer <span className="badge access_token">access_token {tokenFor(bearer)}</span></span>} />
      {entry.requestBody && <FormPanel body={entry.requestBody} important={["grant_type", "client_secret", "scope"]} />}
      <Status code={entry.status ?? 0} />
      {entry.responseBody && <BodyPanel text={entry.responseBody} rows={14} important={["access_token", "error", "error_description", "detail"]} />}
    </>
  );
  const name = issued && `access_token (${tokenFor(issued)})`;

  return (
    <div className="inside-request">
      <Fold title={entry.title} status={entry.status} startOpen={!folded}>{request}</Fold>
      {issued && name && (
        <Fold title={name}>
          <Tokens tokens={[{ name, raw: issued }]} decoded untitled />
        </Fold>
      )}
    </div>
  );
}

// A heading that opens and folds what's under it. Folded to start with, unless startOpen.
function Fold({ title, status, startOpen = false, children }: { title: string; status?: number | null; startOpen?: boolean; children: ReactNode }) {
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
