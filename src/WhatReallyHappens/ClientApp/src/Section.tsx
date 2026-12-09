import { useEffect, useRef, useState, type ReactNode } from "react";
import { SnippetView } from "./SnippetViewer";

// One part of a chapter. Only the newest section is open: the ones before it fold up, and the new one scrolls into
// view. A click on any heading opens or folds it again. With a snippet, the section gets Request and Code tabs.
export function Section({ title, snippet, snippets, mainLabel = "Request", newest, keepOpen, scroll, footer, children }: {
  title: string;
  // One Code tab (snippet), or several, each with its own label (snippets). A tab with panels shows several snippets,
  // each under its own title (before and after).
  snippet?: string;
  snippets?: { label: string; name: string; panels?: { title: string; name: string }[] }[];
  // The first tab, the section's own content. "Request" unless it's code too (chapter 7).
  mainLabel?: string;
  newest?: boolean;
  // Open without being the newest: a section that arrives together with the one below it.
  keepOpen?: boolean;
  // Scroll here when it opens. The newest section does, unless told otherwise.
  scroll?: boolean;
  // Under every tab, at the bottom: the Next button (chapter 8's code tabs).
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(!!newest || !!keepOpen);
  const codeTabs: { label: string; name: string; panels?: { title: string; name: string }[] }[] =
    snippets ?? (snippet ? [{ label: "Code", name: snippet }] : []);
  const [tab, setTab] = useState<string>("request");
  const codeTab = codeTabs.find(({ name }) => name === tab);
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
        {codeTabs.length > 0 && open && (
          <span className="tabs" onClick={(event) => event.stopPropagation()}>
            <button className={tab === "request" ? "active" : ""} onClick={() => setTab("request")}>{mainLabel}</button>
            {codeTabs.map(({ label, name }) => (
              <button key={name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>{label}</button>
            ))}
          </span>
        )}
      </h2>
      {open && (codeTab
        ? codeTab.panels
          ? codeTab.panels.map((panel) => <div key={panel.name}><PanelTitle>{panel.title}</PanelTitle><SnippetView name={panel.name} /></div>)
          : <SnippetView name={codeTab.name} />
        : children)}
      {open && footer}
    </section>
  );
}

// A small title over a panel, like "The request".
export function PanelTitle({ children }: { children: ReactNode }) {
  return <div className="panel-title">{children}</div>;
}
