import { Section } from "./Section";
import { PlatformDiagram } from "./PlatformDiagram";

// Chapter 6: how managed identities work, and how the laptop fakes it. Being designed: the diagram first.
export function Chapter6(_: { onDone: () => void }) {
  return (
    <div className="chapter">
      <Section title="What we need to solve" newest>
        <PlatformDiagram />
      </Section>
    </div>
  );
}
