import { useEffect, useRef, useState, type ReactNode } from "react";
import { SnippetView } from "./SnippetViewer";

// One part of a chapter. Only the newest section is open: the ones before it fold up, and the new one scrolls into
// view. A click on any heading opens or folds it again. With a snippet, the section gets Request and Code tabs.
export function Section({ title, snippet, newest, keepOpen, scroll, children }: {
  title: string;
  snippet?: string;
  newest?: boolean;
  // Open without being the newest: a section that arrives together with the one below it.
  keepOpen?: boolean;
  // Scroll here when it opens. The newest section does, unless told otherwise.
  scroll?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(!!newest || !!keepOpen);
  const [tab, setTab] = useState<"request" | "code">("request");
  const ref = useRef<HTMLElement>(null);

  // Becoming the newest opens it; something newer below folds it.
  useEffect(() => {
    setOpen(!!newest || !!keepOpen);
    if (!(scroll ?? newest)) return;
    // After the page has settled, or the browser's own scroll restore wins.
    const timer = window.setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    return () => window.clearTimeout(timer);
  }, [newest, keepOpen, scroll]);

  return (
    <section ref={ref} className={open ? "step-section" : "step-section collapsed"}>
      <h2 className="step-heading" onClick={() => setOpen(!open)}>
        <span className="fold">{open ? "▾" : "▸"}</span>
        <span className="step-title">{title}</span>
        {snippet && open && (
          <span className="tabs" onClick={(event) => event.stopPropagation()}>
            <button className={tab === "request" ? "active" : ""} onClick={() => setTab("request")}>Request</button>
            <button className={tab === "code" ? "active" : ""} onClick={() => setTab("code")}>Code</button>
          </span>
        )}
      </h2>
      {open && (tab === "code" && snippet ? <SnippetView name={snippet} /> : children)}
    </section>
  );
}

// A small title over a panel, like "The request".
export function PanelTitle({ children }: { children: ReactNode }) {
  return <div className="panel-title">{children}</div>;
}
