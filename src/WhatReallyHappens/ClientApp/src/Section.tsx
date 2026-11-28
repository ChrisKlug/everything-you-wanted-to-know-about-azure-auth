import { useEffect, useRef, useState, type ReactNode } from "react";
import { SnippetView } from "./SnippetViewer";

// One numbered part of a chapter. Sections appear as the flow gets to them, and the newest one scrolls into view.
// With a snippet, the section gets Request and Code tabs: what went over the wire, and the code that sent it.
export function Section({ number, title, snippet, focus, children }: {
  number: number;
  title: string;
  snippet?: string;
  focus?: boolean;
  children: ReactNode;
}) {
  const [tab, setTab] = useState<"request" | "code">("request");
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!focus) return;
    // After the page has settled, or the browser's own scroll restore wins.
    const timer = window.setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    return () => window.clearTimeout(timer);
  }, [focus]);

  return (
    <section ref={ref} className="step-section">
      <h2 className="step-heading">
        <span className="step-number">{number}</span>
        <span className="step-title">{title}</span>
        {snippet && (
          <span className="tabs">
            <button className={tab === "request" ? "active" : ""} onClick={() => setTab("request")}>Request</button>
            <button className={tab === "code" ? "active" : ""} onClick={() => setTab("code")}>Code</button>
          </span>
        )}
      </h2>
      {tab === "code" && snippet ? <SnippetView name={snippet} /> : children}
    </section>
  );
}

// A small title over a panel, like "The request".
export function PanelTitle({ children }: { children: ReactNode }) {
  return <div className="panel-title">{children}</div>;
}
