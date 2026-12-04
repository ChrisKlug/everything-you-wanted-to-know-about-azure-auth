import { useEffect, useState } from "react";
import { PanelTitle, Section } from "./Section";
import { CrossTenantDiagram } from "./CrossTenantDiagram";
import { SnippetView } from "./SnippetViewer";

const customerSnippets = [
  { label: "Calendar app", name: "Chapter 7: only customers, the calendar app" },
  { label: "API", name: "Chapter 7: only customers, the API" },
];

type Step = "ingen" | "problem" | "code";

// Chapter 7: cross-tenant, the web app. InGen Dino first (the backdrop while John tries to sign in), then the
// diagram, then the code: the authority, the issuer, and only customers.
export function Chapter7({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>("ingen");

  useEffect(() => {
    if (step === "code") onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const steps: Step[] = ["ingen"];
  if (step !== "ingen") steps.push("problem");
  if (step === "code") steps.push("code");
  const newest = steps[steps.length - 1];

  return (
    <div className="chapter">
      <Section title="InGen Dino" newest={newest === "ingen"}>
        {/* A backdrop: who John is, while he tries to sign in. */}
        <div className="customer-backdrop">
          <div className="customer-logo">InGen <span>Dino</span></div>
          <div className="customer-tagline">John Hammond wants a Kick-Ass Calendar.</div>
        </div>
        {newest === "ingen" && <button className="big next" onClick={() => setStep("problem")}>Next: What we need to solve</button>}
      </Section>

      {steps.includes("problem") && (
        <Section title="What we need to solve" newest={newest === "problem"}>
          <CrossTenantDiagram />
          {newest === "problem" && <button className="big next" onClick={() => setStep("code")}>Next: Going multi-tenant</button>}
        </Section>
      )}

      {steps.includes("code") && (
        <Section title="Going multi-tenant" snippets={customerSnippets} mainLabel="Authority" newest={newest === "code"}>
          <PanelTitle>Before</PanelTitle>
          <SnippetView name="Chapter 7: authority, before" />
          <PanelTitle>After</PanelTitle>
          <SnippetView name="Chapter 7: authority, after" />
        </Section>
      )}
    </div>
  );
}
