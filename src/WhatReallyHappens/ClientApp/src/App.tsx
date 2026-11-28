import { Chapter1 } from "./Chapter1";

// Damon's screen. One chapter at a time, top to bottom.
export function App() {
  return (
    <>
      <header className="bar">
        <span className="brand">What really happens</span>
        <span className="pill">Chapter 1: Signing in</span>
      </header>
      <main className="page">
        <Chapter1 />
      </main>
    </>
  );
}
