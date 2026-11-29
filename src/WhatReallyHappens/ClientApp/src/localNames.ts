import { useEffect, useState } from "react";

// Local addresses on screen read as names, not port numbers: https://<Calendar API>/calendar. Display only; the real
// requests keep their real addresses. Loaded once from the backend, which knows where everything runs.
let names: Record<string, string> = {};
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loading ??= fetch("/bff/local-names", { credentials: "same-origin" })
    .then((response) => (response.ok ? response.json() : {}))
    .then((loaded: Record<string, string>) => {
      names = loaded;
      listeners.forEach((listener) => listener());
    })
    .catch(() => {});
}

export function displayLocal(text: string): string {
  let result = text;
  for (const [origin, name] of Object.entries(names)) {
    const host = origin.replace(/^https?:\/\//, "");
    result = result.split(origin).join(`${origin.split("://")[0]}://<${name}>`);
    // Also inside encoded values, like redirect_uri in a form post.
    result = result.split(encodeURIComponent(`https://${host}`)).join(encodeURIComponent(`https://<${name}>`));
  }
  return result;
}

// Re-renders when the names arrive.
export function useLocalNames() {
  const [, setVersion] = useState(0);
  useEffect(() => {
    load();
    const listener = () => setVersion((version) => version + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}
