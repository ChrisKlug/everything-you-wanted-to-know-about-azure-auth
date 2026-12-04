import { Section } from "./Section";
import { CrossTenantDigestDiagram } from "./CrossTenantDigestDiagram";

// Chapter 8: cross-tenant, the digest. Being designed: the diagram first.
export function Chapter8(_: { onDone: () => void }) {
  return (
    <div className="chapter">
      <Section title="What we need to solve" newest>
        <CrossTenantDigestDiagram />
      </Section>
    </div>
  );
}
