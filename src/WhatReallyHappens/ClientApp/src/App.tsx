import { Chapter1 } from "./Chapter1";

type NextChapter = { path: string; title: string };
type ChapterPage = (props: { nextChapter?: NextChapter }) => JSX.Element | null;

// One page per chapter, at /chapter-1, /chapter-2..., so any of them can be opened straight away. No menu: the end of
// each chapter has a Next to the following one, once it exists.
const chapters: { path: string; title: string; page: ChapterPage }[] = [
  { path: "/chapter-1", title: "Chapter 1: Signing in", page: Chapter1 },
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
      <Chapter nextChapter={next && { path: next.path, title: next.title }} />
    </main>
  );
}
