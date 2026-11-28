import { useEffect, useState } from "react";
import hljs from "highlight.js/lib/core";
import csharp from "highlight.js/lib/languages/csharp";
import "highlight.js/styles/github.css";
import { bff, type Snippet } from "./bff";

hljs.registerLanguage("csharp", csharp);

// The code behind a step, straight from this app's source, with the file it lives in.
export function SnippetView({ name }: { name: string }) {
  const [snippet, setSnippet] = useState<Snippet | null>(null);

  useEffect(() => {
    bff.snippet(name).then(setSnippet).catch(() => setSnippet(null));
  }, [name]);

  if (!snippet) return null;
  return (
    <figure className="snippet">
      <figcaption>{snippet.file}</figcaption>
      <pre className="mono-panel">
        <code
          className="hljs language-csharp"
          dangerouslySetInnerHTML={{ __html: hljs.highlight(snippet.code, { language: "csharp" }).value }}
        />
      </pre>
    </figure>
  );
}
