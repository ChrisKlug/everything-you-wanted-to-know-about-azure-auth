import { useEffect, useState } from "react";
import { codeToHtml } from "shiki";
import { bff } from "./bff";

// The code behind a step, straight from this app's source, with the file it lives in. Highlighted by Shiki with
// VS Code's own Light+ theme and C# grammar, so it looks like the IDE.
export function SnippetView({ name }: { name: string }) {
  const [file, setFile] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    bff.snippet(name)
      .then(async (snippet) => {
        // **Name** in a snippet is shown bold, without the stars: for pointing at a few words, even inside a comment.
        const highlighted = (await codeToHtml(snippet.code, { lang: "csharp", theme: "light-plus" }))
          .replace(/\*\*([\w.]+)\*\*/g, "<strong>$1</strong>");
        if (!stopped) {
          setFile(snippet.file);
          setHtml(highlighted);
        }
      })
      .catch(() => setHtml(null));
    return () => {
      stopped = true;
    };
  }, [name]);

  if (!html) return null;
  return (
    <figure className="snippet">
      <figcaption>{file}</figcaption>
      <div className="code-panel" dangerouslySetInnerHTML={{ __html: html }} />
    </figure>
  );
}
