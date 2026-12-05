import { useEffect, useState } from "react";
import { bff, type PendingRequest, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { FormPanel, UrlPanel } from "./Panels";
import { ChainDiagram, ChainLegend } from "./ChainDiagram";
import { DigestRequest } from "./DigestRun";

type Step = "problem" | "identity" | "assertion";

const identityTitle = "The digest asks the token service for the managed identity's token";
const assertionTitle = "The digest asks Entra for a Graph token, with the managed identity's token as its client_assertion";

// Chapter 9: federated credentials don't chain. The diagram, then the two calls by hand: the managed identity's real
// token (which the token service got with the Google login), and that token as the digest registration's
// client_assertion, shown before it's sent. Entra says no.
export function Chapter9({ onDone }: { onDone: () => void }) {
  const [entries, setEntries] = useState<TraceEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<Step>("problem");
  const [problem, setProblem] = useState<string | null>(null);
  const [identityUrl, setIdentityUrl] = useState<string | null>(null);
  const [preview, setPreview] = useState<PendingRequest | null>(null);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  const loadPreview = () => bff.assertionPreview().then(setPreview).catch(() => setPreview(null));
  useEffect(() => {
    load();
    loadPreview();
    bff.managedIdentityUrl().then((answer) => setIdentityUrl(answer.url)).catch(() => setIdentityUrl(null));
  }, []);

  const all = (entries ?? []).filter((entry) => entry.kind === "chain");
  const identityIndex = all.map((entry) => entry.title === identityTitle).lastIndexOf(true);
  const identity = identityIndex >= 0 ? all[identityIndex] : undefined;
  // What the token service did for it: recorded right after.
  const tokenService = identity ? all.slice(identityIndex + 1).find((entry) => entry.title.startsWith("The token service")) : undefined;
  const assertions = all.filter((entry) => entry.title === assertionTitle && (!identity || entry.id > identity.id));
  const assertion = assertions[assertions.length - 1];

  useEffect(() => {
    if (assertion) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (step !== "problem" || identity) steps.push("identity");
  if (step === "assertion" || assertion) steps.push("assertion");
  const newest = steps[steps.length - 1];

  const run = async (call: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await call();
      await load();
      await loadPreview();
    } catch {
      setProblem("The demo app couldn't do it. Is the token service running in the dashboard?");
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
          {newest === "problem" && <button className="big next" onClick={() => setStep("identity")}>Next: The managed identity's token</button>}
          <ChainLegend />
        </div>
      </Section>

      {steps.includes("identity") && (
        <Section title="The managed identity's token" newest={newest === "identity"}>
          <PanelTitle>The digest asks the token service</PanelTitle>
          {identityUrl && <UrlPanel method="GET" url={identityUrl} important={["resource", "client_id"]} />}
          <button className="primary big" onClick={() => run(bff.managedIdentityToken)} disabled={busy}>
            {identity ? "Get it again" : "Get the token"}
          </button>
          {problem && newest === "identity" && <div className="alert">{problem}</div>}
          {identity && <DigestRequest key={identity.id} entry={identity} folded={false} />}
          {tokenService && <DigestRequest key={tokenService.id} entry={tokenService} folded />}
          {newest === "identity" && identity && (
            <button className="big next" onClick={() => setStep("assertion")}>Next: The digest's token</button>
          )}
        </Section>
      )}

      {steps.includes("assertion") && (
        <Section title="The digest's token" newest={newest === "assertion"}>
          <PanelTitle>The digest asks Entra for a Graph token, as its app registration</PanelTitle>
          {preview && (
            <>
              <UrlPanel method="POST" url={preview.url} />
              <FormPanel body={preview.body} important={["client_id", "client_assertion", "scope"]} />
            </>
          )}
          <button className="primary big" onClick={() => run(bff.sendAssertion)} disabled={busy || !preview}>
            {assertion ? "Send it again" : "Send it"}
          </button>
          {problem && newest === "assertion" && <div className="alert">{problem}</div>}
          {assertion && <DigestRequest key={assertion.id} entry={assertion} folded={false} />}
        </Section>
      )}
    </div>
  );
}
