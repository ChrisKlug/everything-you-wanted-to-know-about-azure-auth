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
        // A line ending in //! is highlighted, without the marker: for pointing at whole lines (the config values).
        // Only the line's text is highlighted, not its indentation or the rest of the row, like the important values elsewhere.
        const { code: unmarked, lines } = lineMarkers(snippet.code);
        const { code, bold } = boldMarkers(unmarked);
        const highlighted = await codeToHtml(code, {
          lang: "csharp",
          theme: "light-plus",
          decorations: [
            ...bold.map(([start, end]) => ({ start, end, properties: { class: "snippet-bold" } })),
            ...lineRanges(code, lines).map(([start, end]) => ({ start, end, properties: { class: "snippet-highlight" } })),
          ],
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

// The code without its //! markers, and which lines (counted from 1) had one.
function lineMarkers(source: string): { code: string; lines: Set<number> } {
  const lines = new Set<number>();
  const code = source.split("\n").map((line, index) => {
    if (!/\s*\/\/!\s*$/.test(line)) return line;
    lines.add(index + 1);
    return line.replace(/\s*\/\/!\s*$/, "");
  }).join("\n");
  return { code, lines };
}

// Where the text of each of these lines (counted from 1) starts and ends in the code, without the indentation.
function lineRanges(code: string, lines: Set<number>): [number, number][] {
  const ranges: [number, number][] = [];
  let offset = 0;
  code.split("\n").forEach((line, index) => {
    const text = line.trim();
    if (lines.has(index + 1) && text.length > 0) {
      const start = offset + line.indexOf(text);
      ranges.push([start, start + text.length]);
    }
    offset += line.length + 1;
  });
  return ranges;
}
