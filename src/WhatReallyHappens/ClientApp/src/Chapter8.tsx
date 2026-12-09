import { useEffect, useState } from "react";
import { bff, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { UrlPanel } from "./Panels";
import { CrossTenantDigestDiagram } from "./CrossTenantDigestDiagram";
import { SnippetView } from "./SnippetViewer";
import { digestRuns, isTokenServiceRequest, RunColumns, type DigestRun } from "./DigestRun";

type Step = "run" | "problem" | "code" | "again";

// Remembered per chapter, so a reload keeps this chapter's runs apart from earlier chapters'. The reset icon forgets it.
const sinceKey = "what-really-happens.chapter-8.since";
function loadSince(): number | null {
  try {
    const value = window.localStorage.getItem(sinceKey);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

// Chapter 8: cross-tenant, the digest. John and Dennis have signed up in the calendar app. Run the digest: Dave's
// mail works, theirs don't. The diagram. Then (after the portal, the modes and Dennis's consent) run it again.
export function Chapter8({ onDone }: { onDone: () => void }) {
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("run");
  const [problem, setProblem] = useState<string | null>(null);
  // Only runs started on this page: earlier chapters' runs aren't this chapter's business.
  const [since, setSince] = useState<number | null>(loadSince);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  useEffect(() => {
    load();
  }, []);

  // The token service's own requests are the laptop's stand-in for Azure (chapter 6): not shown here.
  const runs = since === null ? [] : digestRuns(entries ?? []).filter((run) => run.end.id > since)
    .map((run) => ({ ...run, inside: run.inside.filter((entry) => !isTokenServiceRequest(entry)) }));
  const first = runs[0];
  const latest = runs[runs.length - 1];

  // Done when a run sent everyone their mail: the digest answers 200 only then.
  useEffect(() => {
    if (latest?.end.status === 200 && runs.length > 1) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["run"];
  if (step !== "run") steps.push("problem");
  if (step === "code" || step === "again" || runs.length > 1) steps.push("code");
  if (step === "again" || runs.length > 1) steps.push("again");
  const newest = steps[steps.length - 1];

  const runDigest = async () => {
    setBusy(true);
    setProblem(null);
    if (since === null) {
      const start = Math.max(0, ...(entries ?? []).map((entry) => entry.id));
      setSince(start);
      try {
        window.localStorage.setItem(sinceKey, String(start));
      } catch {
        // Not remembered: a reload shows no runs until the next one.
      }
    }
    try {
      await bff.runDigest();
      await load();
    } catch {
      setProblem("The digest didn't answer. Is it running in the dashboard?");
    } finally {
      setBusy(false);
    }
  };

  if (entries === null) return null;

  const runPanel = (run: DigestRun | undefined, again: boolean) => (
    <>
      <PanelTitle>The nightly digest, now</PanelTitle>
      <UrlPanel method="POST" url="https://<Digest>/send" />
      <button className="primary big" onClick={runDigest} disabled={busy}>{again ? "Run it again" : "Run the digest"}</button>
      {problem && <div className="alert">{problem}</div>}
      {run && <RunColumns key={run.end.id} run={run} openFirst={!again ? "dave" : run.end.status === 200 ? undefined : "john"} />}
    </>
  );

  return (
    <div className="chapter">
      <Section title="Running the digest" newest={newest === "run"}>
        {runPanel(first, false)}
        {newest === "run" && first && <button className="big next" onClick={() => setStep("problem")}>Next: What we need to solve</button>}
      </Section>

      {steps.includes("problem") && (
        <Section title="What we need to solve" newest={newest === "problem"}>
          <CrossTenantDigestDiagram />
          {newest === "problem" && <button className="big next" onClick={() => setStep("code")}>Next: The code</button>}
        </Section>
      )}

      {steps.includes("code") && (
        <Section title="The code" mainLabel="Credential" newest={newest === "code"}
          footer={newest === "code" && <button className="big next" onClick={() => setStep("again")}>Next: Running the digest, again</button>}
          snippets={[{ label: "The day", name: "chapter-8-day", panels: [
            { title: "Before", name: "Chapter 8: the day, before" },
            { title: "After", name: "Chapter 8: the day, after" },
          ] }]}>
          <PanelTitle>Before</PanelTitle>
          <SnippetView name="Chapter 8: credential, before" />
          <PanelTitle>After</PanelTitle>
          <SnippetView name="Chapter 8: credential, after" />
        </Section>
      )}

      {steps.includes("again") && (
        <Section title="Running the digest, again" newest={newest === "again"}>
          {runPanel(runs.length > 1 ? latest : undefined, true)}
        </Section>
      )}
    </div>
  );
}
