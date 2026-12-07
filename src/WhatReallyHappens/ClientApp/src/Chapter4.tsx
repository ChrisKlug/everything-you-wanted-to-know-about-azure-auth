import { useEffect, useState } from "react";
import { bff, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { UrlPanel } from "./Panels";
import { digestRuns, RunResult, runWorked } from "./DigestRun";
import { ServiceDiagram } from "./Diagram";
import { SnippetView } from "./SnippetViewer";

const digestSnippets = [
  { label: "HttpClient", name: "Chapter 4: client credentials" },
  { label: "IdentityModel", name: "Chapter 4: client credentials, IdentityModel" },
  { label: "Azure.Identity", name: "Chapter 4: client credentials, Azure.Identity" },
  { label: "Microsoft.Identity.Web", name: "Chapter 4: client credentials, Microsoft.Identity.Web" },
];

type Step = "problem" | "expects" | "run";

// Chapter 4: an app with no user. The digest asks for a token as itself (client credentials), and calls the API for
// each subscriber's day. Assignment required (chapter 2) stops it until the digest has the API's app role: created on
// the API, granted to the digest in the portal, and then it works.
export function Chapter4({ onDone }: { onDone: () => void }) {
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("problem");
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  useEffect(() => {
    load();
  }, []);

  const runs = digestRuns(entries ?? []);
  const latest = runs[runs.length - 1];

  useEffect(() => {
    if (runWorked(latest)) onDone();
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
        <ServiceDiagram
          ariaLabel="Done before: the calendar app and its API (dimmed). Not yet: the digest calls the API (highlighted), and the digest to Entra (dimmed)"
          lit={["digest", "api"]}
          extra={["digest"]}
          arrows={[
            // Chapters 1 to 3: nothing to do with them now.
            { kind: "dim", from: [580, 455], to: [712, 340] },
            { kind: "dim", from: [500, 455], to: [500, 125] },
            { kind: "dim", from: [420, 455], to: [292, 342] },
            // The API's own token for Graph: no user here either, so no On-Behalf-Of (step 2, crossed). Step 3: client
            // credentials, as itself.
            { kind: "dim", from: [292, 275], to: [708, 275], third: "done" },
            { kind: "dim", from: [250, 244], to: [376, 108], answered: "hot", third: "done", afterCross: true },
            // The digest asks Entra for a token, as itself.
            { kind: "done", from: [292, 470], to: [708, 325], later: true },
            // This chapter: the digest calls the API, with nobody signed in.
            { kind: "hot", from: [170, 455], to: [170, 342] },
          ]}
          cross={{ x: 170, y: 406 }}
          // The arrow goes straight up: an upright X crosses it cleanly.
          crossTurn={0}
          labels={[
            { text: "client_credentials", x: 510, y: 384, anchor: "middle", step: 1 },
            { text: "access_token - API", x: 510, y: 421, anchor: "middle", step: 2 },
            { text: "roles", x: 200, y: 406, anchor: "start", step: 3 },
          ]}
          third={{
            button: "The API's Graph token",
            cross: { x: 313, y: 176 },
            labels: [{ text: "client_credentials", x: 500, y: 258, anchor: "middle", step: 1 }],
          }}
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
          {latest && <RunResult key={latest.end.id} run={latest} />}
        </Section>
      )}
    </div>
  );
}
