import { Chapter1 } from "./Chapter1";
import { Chapter2 } from "./Chapter2";
import { bff } from "./bff";

type ChapterPage = () => JSX.Element | null;


// One page per chapter, at /chapter-1, /chapter-2..., so any of them can be opened straight away. No menu: a ">" at the
// bottom of the page goes to the next chapter.
const chapters: { path: string; title: string; page: ChapterPage }[] = [
  { path: "/chapter-1", title: "Chapter 1: Signing in", page: Chapter1 },
  { path: "/chapter-2", title: "Chapter 2: One token, one audience", page: Chapter2 },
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

export function App() {
  const path = window.location.pathname.replace(/\/$/, "");
  const index = chapters.findIndex((chapter) => chapter.path === path);
  if (index < 0) {
    window.location.replace(chapters[0].path);
    return null;
  }
  const Chapter = chapters[index].page;
  const next = chapters[index + 1];
  return (
    <main className="page">
      <button className="reset" onClick={reset} title="Start this chapter again" aria-label="Start this chapter again">↻</button>
      <Chapter />
      {next && (
        <nav className="chapter-nav">
          <a className="next-chapter" href={next.path} title={next.title} aria-label={next.title}>&gt;</a>
        </nav>
      )}
    </main>
  );
}
