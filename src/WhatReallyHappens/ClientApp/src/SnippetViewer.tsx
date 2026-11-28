import { useEffect, useState } from "react";
import hljs from "highlight.js/lib/core";
import csharp from "highlight.js/lib/languages/csharp";
import "highlight.js/styles/github.css";
import { bff, type Snippet } from "./bff";

hljs.registerLanguage("csharp", csharp);

// The code behind a step, straight from this app's source, with the file it lives in.
export function SnippetViewer() {
  const [names, setNames] = useState<string[]>([]);
  const [snippet, setSnippet] = useState<Snippet | null>(null);

  useEffect(() => {
    bff.snippetNames().then((all) => {
      setNames(all);
      if (all.length > 0) bff.snippet(all[0]).then(setSnippet);
    });
  }, []);

  return (
    <div className="snippets">
      <nav className="snippet-list">
        {names.map((name) => (
          <button key={name} className={snippet?.name === name ? "active" : ""} onClick={() => bff.snippet(name).then(setSnippet)}>
            {name}
          </button>
        ))}
      </nav>
      {snippet && (
        <figure className="snippet">
          <figcaption>{snippet.file}</figcaption>
          <pre>
            <code
              className="hljs language-csharp"
              dangerouslySetInnerHTML={{ __html: hljs.highlight(snippet.code, { language: "csharp" }).value }}
            />
          </pre>
        </figure>
      )}
    </div>
  );
}
