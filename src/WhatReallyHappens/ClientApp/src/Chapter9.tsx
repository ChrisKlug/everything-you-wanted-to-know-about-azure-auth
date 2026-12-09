import { useEffect, useState } from "react";
import { bff, type PendingRequest, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { BodyPanel, FormPanel, Status, UrlPanel } from "./Panels";
import { Tokens } from "./Tokens";
import { ChainDiagram, ChainLegend } from "./ChainDiagram";
import { DigestRequest, Fold } from "./DigestRun";

type Step = "problem" | "try" | "laptop";

const identityTitle = "The digest asks the token service for the managed identity's token";
const laptopTitle = "The digest asks the token service for a token to use as a credential, on the laptop";
const laptopAssertionTitle = "The digest asks Entra for a Graph token, with the Google ID token";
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
  const [laptopPreview, setLaptopPreview] = useState<PendingRequest | null>(null);

  const load = () => bff.trace(0).then(setEntries).catch(() => setEntries([]));
  const loadPreview = () => Promise.all([
    bff.assertionPreview().then(setPreview).catch(() => setPreview(null)),
    bff.laptopAssertionPreview().then(setLaptopPreview).catch(() => setLaptopPreview(null)),
  ]);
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
  const laptops = all.filter((entry) => entry.title === laptopTitle);
  const laptop = laptops[laptops.length - 1];
  const laptopAssertions = all.filter((entry) => entry.title === laptopAssertionTitle && (!laptop || entry.id > laptop.id));
  const laptopAssertion = laptopAssertions[laptopAssertions.length - 1];

  useEffect(() => {
    if (assertion) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  const steps: Step[] = ["problem"];
  if (step !== "problem" || identity) steps.push("try");
  if (step === "laptop" || laptop) steps.push("laptop");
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
          {newest === "problem" && <button className="big next" onClick={() => setStep("try")}>Next: The double hop</button>}
          <ChainLegend />
        </div>
      </Section>

      {steps.includes("try") && (
        <Section title="The double hop" newest={newest === "try"}>
          <PanelTitle>{identityTitle}</PanelTitle>
          {identityUrl && <UrlPanel method="GET" url={identityUrl} important={["resource", "client_id"]} />}
          <button className="primary big" onClick={() => run(bff.managedIdentityToken)} disabled={busy}>
            {identity ? "Get it again" : "Get the token"}
          </button>
          {/* What the token service did, between the call and its answer, like the other chapters' inside calls. */}
          {tokenService && <DigestRequest key={tokenService.id} entry={tokenService} folded hideIssued />}
          {identity && <Answer key={identity.id} entry={identity} />}

          {/* Then, by hand: that token as the digest registration's client_assertion. Shown before it's sent. */}
          {identity && preview && (
            <>
              <PanelTitle>The digest asks Entra for a Graph token, with the managed identity's token</PanelTitle>
              <UrlPanel method="POST" url={preview.url} />
              <FormPanel body={preview.body} important={["client_id", "client_assertion", "scope"]} />
              <button className="primary big" onClick={() => run(bff.sendAssertion)} disabled={busy}>
                {assertion ? "Send it again" : "Send it"}
              </button>
              {assertion && <Answer key={assertion.id} entry={assertion} />}
            </>
          )}
          {problem && newest === "try" && <div className="alert">{problem}</div>}
          {newest === "try" && assertion && <button className="big next" onClick={() => setStep("laptop")}>Next: On the laptop</button>}
        </Section>
      )}

      {steps.includes("laptop") && (
        <Section title="On the laptop" newest={newest === "laptop"}>
          {/* The same request, as chapter 8's digest sends it: the token service hands back the Google ID token itself. */}
          <PanelTitle>{laptopTitle}</PanelTitle>
          {identityUrl && <UrlPanel method="GET" url={identityUrl} important={["resource"]} />}
          <button className="primary big" onClick={() => run(bff.laptopToken)} disabled={busy}>
            {laptop ? "Ask again" : "Ask"}
          </button>
          {problem && newest === "laptop" && <div className="alert">{problem}</div>}
          {laptop && <Answer key={laptop.id} entry={laptop} startOpen />}

          {/* Then that Google ID token as the digest registration's client_assertion: it has a federated credential for Google. */}
          {laptop && laptopPreview && (
            <>
              <PanelTitle>{laptopAssertionTitle}</PanelTitle>
              <UrlPanel method="POST" url={laptopPreview.url} />
              <FormPanel body={laptopPreview.body} important={["client_id", "client_assertion", "scope"]} />
              <button className="primary big" onClick={() => run(bff.sendLaptopAssertion)} disabled={busy}>
                {laptopAssertion ? "Send it again" : "Send it"}
              </button>
              {laptopAssertion && <Answer key={laptopAssertion.id} entry={laptopAssertion} startOpen />}
            </>
          )}
        </Section>
      )}
    </div>
  );
}

// The answer to the request shown above it: its status, its body, and the token in it, decoded.
function Answer({ entry, startOpen = false }: { entry: TraceEntry; startOpen?: boolean }) {
  let issued: string | null = null;
  try {
    const token = JSON.parse(entry.responseBody ?? "{}").access_token;
    if (typeof token === "string") issued = token;
  } catch {
    // Not JSON: nothing issued.
  }
  return (
    <div className="chain-answer">
      <PanelTitle>The response</PanelTitle>
      <Status code={entry.status ?? 0} />
      {entry.responseBody && <BodyPanel text={entry.responseBody} rows={10} important={["access_token", "error", "error_description"]} />}
      {issued && (
        <Fold title="access_token" startOpen={startOpen}>
          <Tokens tokens={[{ name: "access_token", raw: issued }]} decoded untitled />
        </Fold>
      )}
    </div>
  );
}
