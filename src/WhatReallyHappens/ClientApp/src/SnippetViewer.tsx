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
        // **Name** in a snippet is shown bold, without the stars: for pointing at a few words, in code or in a comment.
        // The stars go before highlighting (Shiki would split them from the name), and the words get a decoration.
        const { code, bold } = boldMarkers(snippet.code);
        const highlighted = await codeToHtml(code, {
          lang: "csharp",
          theme: "light-plus",
          decorations: bold.map(([start, end]) => ({ start, end, properties: { class: "snippet-bold" } })),
        });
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

// The code without its **markers**, and where each marked part is in it (offsets).
function boldMarkers(source: string): { code: string; bold: [number, number][] } {
  const bold: [number, number][] = [];
  let code = "";
  let last = 0;
  for (const match of source.matchAll(/\*\*([^*\n]+?)\*\*/g)) {
    code += source.slice(last, match.index);
    bold.push([code.length, code.length + match[1].length]);
    code += match[1];
    last = match.index! + match[0].length;
  }
  return { code: code + source.slice(last), bold };
}
