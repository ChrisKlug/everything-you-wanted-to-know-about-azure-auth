import { useState } from "react";
import { Chapter1 } from "./Chapter1";
import { Chapter2 } from "./Chapter2";
import { Chapter3 } from "./Chapter3";
import { Chapter4 } from "./Chapter4";
import { Chapter5 } from "./Chapter5";
import { Chapter6 } from "./Chapter6";
import { Chapter7 } from "./Chapter7";
import { Chapter8 } from "./Chapter8";
import { Chapter9 } from "./Chapter9";
import { bff } from "./bff";

// onDone: the chapter calls it when its last step has worked, and the ">" to the next chapter shows.
type ChapterPage = (props: { onDone: () => void }) => JSX.Element | null;


// One page per chapter, at /chapter-1, /chapter-2..., so any of them can be opened straight away. No menu: a ">" at the
// bottom of the page goes to the next chapter.
// extra: a bonus chapter, only by typing its path. Nothing links to it.
const chapters: { path: string; title: string; page: ChapterPage; extra?: boolean }[] = [
  { path: "/chapter-1", title: "Chapter 1: Signing in", page: Chapter1 },
  { path: "/chapter-2", title: "Chapter 2: One token, one audience", page: Chapter2 },
  { path: "/chapter-3", title: "Chapter 3: On-Behalf-Of", page: Chapter3 },
  { path: "/chapter-4", title: "Chapter 4: An app with no user", page: Chapter4 },
  { path: "/chapter-5", title: "Chapter 5: Managed identity", page: Chapter5 },
  { path: "/chapter-6", title: "Chapter 6: How managed identities work", page: Chapter6 },
  { path: "/chapter-7", title: "Chapter 7: Cross-tenant, the web app", page: Chapter7 },
  { path: "/chapter-8", title: "Chapter 8: Cross-tenant, the digest", page: Chapter8 },
  { path: "/chapter-9", title: "Chapter 9: Federated credentials don't chain", page: Chapter9, extra: true },
];

// The small ↻ in the top right: forget the requests, sign out of this app (not Entra), forget the toggles, and load the
// chapter again from the start.
async function reset() {
  await Promise.allSettled([bff.clearTrace(), bff.logout()]);
  try {
    Object.keys(window.localStorage).filter((key) => key.startsWith("what-really-happens.")).forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Nothing stored, or storage blocked: nothing to forget.
  }
  window.location.replace(window.location.pathname);
}

// Remembered per chapter, so a reload keeps the ">". The reset icon forgets it with the rest.
const doneKey = (path: string) => `what-really-happens.done${path}`;
function wasDone(path: string): boolean {
  try {
    return window.localStorage.getItem(doneKey(path)) === "true";
  } catch {
    return false;
  }
}

export function App() {
  const path = window.location.pathname.replace(/\/$/, "");
  const [done, setDone] = useState(() => wasDone(path));
  const markDone = () => {
    setDone(true);
    try {
      window.localStorage.setItem(doneKey(path), "true");
    } catch {
      // Not remembered: the ">" shows until the next reload.
    }
  };
  const index = chapters.findIndex((chapter) => chapter.path === path);
  if (index < 0) {
    window.location.replace(chapters[0].path);
    return null;
  }
  const Chapter = chapters[index].page;
  const next = chapters[index + 1]?.extra ? undefined : chapters[index + 1];
  return (
    <main className="page">
      <button className="reset" onClick={reset} title="Start this chapter again" aria-label="Start this chapter again">↻</button>
      <Chapter onDone={markDone} />
      {next && done && (
        <nav className="chapter-nav">
          <a className="next-chapter" href={next.path} title={next.title} aria-label={next.title}>&gt;</a>
        </nav>
      )}
    </main>
  );
}
