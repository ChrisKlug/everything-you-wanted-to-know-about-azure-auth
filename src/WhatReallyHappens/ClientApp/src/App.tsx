import { Chapter1 } from "./Chapter1";

type ChapterPage = () => JSX.Element | null;

// Not built yet: chapter 2 is designed next.
function Placeholder() {
  return <p className="placeholder">Not built yet.</p>;
}

// One page per chapter, at /chapter-1, /chapter-2..., so any of them can be opened straight away. No menu: a ">" in the
// bottom right corner goes to the next chapter.
const chapters: { path: string; title: string; page: ChapterPage }[] = [
  { path: "/chapter-1", title: "Chapter 1: Signing in", page: Chapter1 },
  { path: "/chapter-2", title: "Chapter 2: One token, one audience", page: Placeholder },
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
      {next && <a className="next-chapter" href={next.path} title={next.title} aria-label={next.title}>&gt;</a>}
    </main>
  );
}
