import { Chapter1 } from "./Chapter1";
import { Chapter2 } from "./Chapter2";

type ChapterPage = () => JSX.Element | null;


// One page per chapter, at /chapter-1, /chapter-2..., so any of them can be opened straight away. No menu: a ">" at the
// bottom of the page goes to the next chapter.
const chapters: { path: string; title: string; page: ChapterPage }[] = [
  { path: "/chapter-1", title: "Chapter 1: Signing in", page: Chapter1 },
  { path: "/chapter-2", title: "Chapter 2: One token, one audience", page: Chapter2 },
];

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
      <Chapter />
      {next && (
        <nav className="chapter-nav">
          <a className="next-chapter" href={next.path} title={next.title} aria-label={next.title}>&gt;</a>
        </nav>
      )}
    </main>
  );
}
