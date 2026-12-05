import { useEffect, useState } from "react";
import { bff, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { ChainDiagram, ChainLegend } from "./ChainDiagram";
import { DigestRequest } from "./DigestRun";

type Step = "problem" | "try";

// Chapter 9: federated credentials don't chain. On the laptop the managed identity's token comes from a federated
// credential (the Google login). Used as the digest registration's credential, Entra refuses it. So locally the
// registration trusts the Google login itself; in Azure the platform issues the managed identity's token, so it works.
export function Chapter9({ onDone }: { onDone: () => void }) {
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("problem");
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  useEffect(() => {
    load();
  }, []);

  // The latest try: the requests after the one before it ended.
  const all = entries ?? [];
  const ends = all.filter((entry) => entry.kind === "chain-run");
  const latestEnd = ends[ends.length - 1];
  const previousEnd = ends[ends.length - 2];
  const latest = latestEnd
    ? all.filter((entry) => entry.kind === "chain" && entry.id < latestEnd.id && (!previousEnd || entry.id > previousEnd.id))
    : [];

  useEffect(() => {
    if (latestEnd) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (step === "try" || latestEnd) steps.push("try");
  const newest = steps[steps.length - 1];

  const tryIt = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await bff.tryChain();
      await load();
    } catch {
      setProblem("The demo app couldn't try it. Is the token service running in the dashboard?");
    } finally {
      setBusy(false);
    }
  };

  if (entries === null) return null;

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <ChainDiagram />
        {/* The Next button on the left, the asterisk's legend on the right, level with it. */}
        <div className="legend-row">
          {newest === "problem" && <button className="big next" onClick={() => setStep("try")}>Next: Trying it</button>}
          <ChainLegend />
        </div>
      </Section>

      {steps.includes("try") && (
        <Section title="Trying it" newest={newest === "try"}>
          <PanelTitle>The managed identity's token, as the digest registration's credential</PanelTitle>
          <button className="primary big" onClick={tryIt} disabled={busy}>{latestEnd ? "Try it again" : "Try it"}</button>
          {problem && <div className="alert">{problem}</div>}
          {latest.map((entry, index) => (
            <DigestRequest key={entry.id} entry={entry} folded={index < latest.length - 1} hideAssertion={index < latest.length - 1} />
          ))}
        </Section>
      )}
    </div>
  );
}
