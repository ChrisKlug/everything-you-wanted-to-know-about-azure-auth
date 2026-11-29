import { Section } from "./Section";
import { ServiceDiagram } from "./Diagram";

// Chapter 3: On-Behalf-Of. The API has a token for itself, and needs one for Graph, as the user. Only the problem so
// far: the rest is designed step by step first.
export function Chapter3({ onDone: _onDone }: { onDone: () => void }) {
  return (
    <div className="chapter">
      <Section title="What we need to solve" newest>
        <ServiceDiagram
          ariaLabel="Done: the calendar app calls Entra, Graph and its own API. Not yet: the API calls Graph (highlighted), and the API to Entra (dimmed)"
          lit={["api", "graph"]}
          arrows={[
            // Done in chapters 1 and 2.
            { kind: "done", from: [580, 455], to: [712, 340] },
            { kind: "done", from: [500, 455], to: [500, 125] },
            { kind: "done", from: [420, 455], to: [292, 342] },
            // On-Behalf-Of: the API trades its token at Entra.
            { kind: "dim", from: [292, 275], to: [708, 275] },
            // This chapter: the API calls Graph, as the user.
            { kind: "hot", from: [250, 244], to: [376, 108] },
          ]}
          cross={{ x: 313, y: 174 }}
          // The token the API has is for the API, so it trades it for one for Graph, and the cross goes with aud: Graph.
          labels={[
            { text: "on-behalf-of", x: 500, y: 258, anchor: "middle", step: 1 },
            { text: "access_token - Graph", x: 500, y: 312, anchor: "middle", step: 2 },
            { text: "aud: Graph", x: 290, y: 165, anchor: "end", step: 3 },
          ]}
        />
      </Section>
    </div>
  );
}
