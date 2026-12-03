import { Section } from "./Section";
import { CrossTenantDiagram } from "./CrossTenantDiagram";

// Chapter 7: cross-tenant, the web app. Being designed: the diagram first.
export function Chapter7(_: { onDone: () => void }) {
  return (
    <div className="chapter">
      <Section title="What we need to solve" newest>
        <CrossTenantDiagram />
      </Section>
    </div>
  );
}
