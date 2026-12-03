import { useEffect, useState } from "react";
import { bff, type TraceEntry } from "./bff";
import { PanelTitle, Section } from "./Section";
import { PlatformDiagram } from "./PlatformDiagram";
import { DigestRequest, isTokenServiceRequest } from "./DigestRun";
import { Tokens } from "./Tokens";

const federatedSnippets = [
  { label: "HttpClient", name: "Chapter 6: federated credential, HttpClient" },
  { label: "IdentityModel", name: "Chapter 6: federated credential, IdentityModel" },
  { label: "Azure.Identity", name: "Chapter 6: federated credential, Azure.Identity" },
];

type Step = "problem" | "decode" | "federated";

// Chapter 6: how managed identities work, and how the laptop fakes it. The diagram, then (in the dashboard) the
// environment variables and the token service's log. The token copied from the log is decoded here: it's a Google ID
// token. After the federated credential in the portal, the token service's own request to Entra, from chapter 5's run.
export function Chapter6({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>("problem");
  const [pasted, setPasted] = useState("");
  const [decoded, setDecoded] = useState<string | null>(null);
  const [entries, setEntries] = useState<TraceEntry[]>([]);

  useEffect(() => {
    bff.trace(0).then(setEntries).catch(() => setEntries([]));
  }, []);

  // The token service's request to Entra, from the latest run with the managed identity (chapter 5's).
  const platformRequests = entries.filter((entry) => entry.kind === "inside-digest" && isTokenServiceRequest(entry));
  const latest = platformRequests[platformRequests.length - 1];

  useEffect(() => {
    if (step === "federated") onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const steps: Step[] = ["problem"];
  if (step !== "problem") steps.push("decode");
  if (step === "federated") steps.push("federated");
  const newest = steps[steps.length - 1];

  // A JWT, whatever whitespace or quotes came along from the log.
  const token = pasted.trim().replace(/^["']|["']$/g, "");
  const looksLikeJwt = /^[\w-]+\.[\w-]+\.[\w-]*$/.test(token);

  return (
    <div className="chapter">
      <Section title="What we need to solve" newest={newest === "problem"}>
        <PlatformDiagram />
        {newest === "problem" && <button className="big next" onClick={() => setStep("decode")}>Next: Decode token</button>}
      </Section>

      {steps.includes("decode") && (
        <Section title="Decode token" newest={newest === "decode"}>
          <PanelTitle>The token, from the token service's log</PanelTitle>
          <textarea className="token-input" rows={4} value={pasted} placeholder="Paste the token here"
            onChange={(event) => { setPasted(event.target.value); setDecoded(null); }} />
          <button className="primary big decode-button" onClick={() => setDecoded(token)} disabled={!looksLikeJwt}>Decode</button>
          {decoded && <Tokens key={decoded} tokens={[{ name: "The token", raw: decoded }]} decoded />}
          {newest === "decode" && decoded && <button className="big next" onClick={() => setStep("federated")}>Next: Federated credentials</button>}
        </Section>
      )}

      {steps.includes("federated") && (
        <Section title="Federated credentials" snippets={federatedSnippets} newest={newest === "federated"}>
          {latest
            ? <DigestRequest entry={latest} folded={false} hideAssertion />
            : <div className="alert">No request from the token service yet: run the digest in chapter 5 with the Managed identity mode.</div>}
        </Section>
      )}
    </div>
  );
}
