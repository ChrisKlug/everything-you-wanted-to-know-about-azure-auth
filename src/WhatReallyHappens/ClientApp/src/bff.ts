// Everything the page asks the backend for. The page never sees a token unless the backend recorded it on the wire.

export type User = { isAuthenticated: false } | { isAuthenticated: true; name: string; tokens: string[] };

export type TraceEntry = {
  id: number;
  time: string;
  kind: "browser" | "backchannel" | "api";
  title: string;
  method: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody: string | null;
  status: number | null;
  responseHeaders: Record<string, string>;
  responseBody: string | null;
};

export type Snippet = { name: string; file: string; code: string };

export type Mode = { key: string; label: string; value: string; valueLabel: string };

export type ResponseType = "id_token" | "code";

export type LoginChoice = { responseType: ResponseType; userRead: boolean; pause: boolean };

export type Photo = { tokenUsed: "id_token" | "access_token"; status: number; picture: string | null };

async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json() as Promise<T>;
}

// Changes carry X-Bff, which a cross-site form can't send.
async function change(method: "POST" | "DELETE", url: string): Promise<void> {
  const response = await fetch(url, { method, credentials: "same-origin", headers: { "X-Bff": "1" } });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
}

export const bff = {
  user: () => get<User>("/bff/user"),
  trace: (after: number) => get<TraceEntry[]>(`/bff/trace?after=${after}`),
  traceEntry: (id: number) => get<TraceEntry>(`/bff/trace/${id}`),
  photo: () => get<Photo>("/bff/ch1/photo"),
  clearTrace: () => change("DELETE", "/bff/trace"),
  snippetNames: () => get<string[]>("/bff/snippets"),
  snippet: (name: string) => get<Snippet>(`/bff/snippets/${encodeURIComponent(name)}`),
  modes: () => get<Mode[]>("/bff/modes"),
  logout: () => change("POST", "/bff/logout"),
  // A full page navigation: the browser itself goes to Entra (or, paused, comes straight back to show the request).
  login: (choice: LoginChoice) => {
    const query = new URLSearchParams({
      returnUrl: window.location.pathname,
      responseType: choice.responseType,
      userRead: String(choice.userRead),
      pause: String(choice.pause),
    });
    window.location.href = `/bff/login?${query}`;
  },
};
