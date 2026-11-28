import { Chapter1 } from "./Chapter1";

// One page per chapter, at /chapter-1, /chapter-2..., so any of them can be opened straight away. No menu.
const chapters: Record<string, () => JSX.Element | null> = {
  "/chapter-1": Chapter1,
};

export function App() {
  const path = window.location.pathname.replace(/\/$/, "");
  const Chapter = chapters[path];
  if (!Chapter) {
    window.location.replace("/chapter-1");
    return null;
  }
  return (
    <main className="page">
      <Chapter />
    </main>
  );
}
