import { useEffect, useState } from "react";
import { bff, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { UrlPanel } from "./Panels";
import { ManagedIdentityDiagram } from "./ManagedIdentityDiagram";
import { digestRuns, isManagedIdentityRequest, isTokenServiceRequest, RunResult, runWorked } from "./DigestRun";

const digestSnippets = [
  { label: "Azure.Identity", name: "chapter-5-azure-identity", panels: [
    { title: "Before", name: "Chapter 5: Azure.Identity, before" },
    { title: "After", name: "Chapter 5: Azure.Identity, after" },
  ] },
  { label: "SQL", name: "chapter-5-sql", panels: [
    { title: "Before", name: "Chapter 5: SQL, before" },
    { title: "After", name: "Chapter 5: SQL, after" },
  ] },
];

type Step = "problem" | "run";

// Chapter 5: no secret in config. The digest is the managed identity: its tokens come from the platform (on this
// laptop, the token service plays it). The managed identity needs the API's app role too, which only the CLI can give
// it. Each run shows what the platform did to get the token.
export function Chapter5({ onDone }: { onDone: () => void }) {
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("problem");
  const [problem, setProblem] = useState<string | null>(null);
  // Only a run started here can be "still the client secret": chapter 4's last run isn't this chapter's business.
  const [clickedRun, setClickedRun] = useState(false);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  useEffect(() => {
    load();
  }, []);

  // Only this chapter's runs: the ones with the managed identity. Chapter 4's (client secret) stay on chapter 4.
  // What the platform did to get the token (the token service's own request to Entra) is the next chapter's: not here.
  const runs = digestRuns(entries ?? []).filter((run) => run.inside.some(isManagedIdentityRequest))
    .map((run) => ({ ...run, inside: run.inside.filter((entry) => !isTokenServiceRequest(entry)) }));
  const latest = runs[runs.length - 1];
  const allRuns = digestRuns(entries ?? []);
  const stillSecret = step === "run" && allRuns.length > 0 && !allRuns[allRuns.length - 1].inside.some(isManagedIdentityRequest)
    && allRuns[allRuns.length - 1].end.id > (latest?.end.id ?? 0) && clickedRun;

  useEffect(() => {
    if (runWorked(latest)) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (step === "run" || runs.length) steps.push("run");
  const newest: Step = steps[steps.length - 1];

  const runDigest = async () => {
    setBusy(true);
    setProblem(null);
    setClickedRun(true);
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

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <ManagedIdentityDiagram />
        {newest === "problem" && <button className="big next" onClick={() => setStep("run")}>Next: Running the digest</button>}
      </Section>

      {steps.includes("run") && (
        <Section title="Running the digest" snippets={digestSnippets} newest={newest === "run"}>
          <PanelTitle>The nightly digest, now</PanelTitle>
          <UrlPanel method="POST" url="https://<Digest>/send" />
          <button className="primary big" onClick={runDigest} disabled={busy}>{runs.length ? "Run it again" : "Run the digest"}</button>
          {problem && <div className="alert">{problem}</div>}
          {/* The newest run still used the client secret: the mode isn't Managed identity yet. */}
          {stillSecret && <div className="alert">That run used the client secret. Set the digest's Credential mode to Managed identity in the dashboard.</div>}
          {latest && <RunResult key={latest.end.id} run={latest} />}
        </Section>
      )}
    </div>
  );
}
