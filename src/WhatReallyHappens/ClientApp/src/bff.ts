// Everything the page asks the backend for. The page never sees a token unless the backend recorded it on the wire.

export type User = { isAuthenticated: false } | { isAuthenticated: true; name: string; tokens: string[] };

export type TraceEntry = {
  id: number;
  time: string;
  kind: "browser" | "backchannel" | "api" | "inside-api" | "inside-digest" | "digest-run" | "chain" | "chain-run";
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

export type ResponseType = "id_token" | "code";

// offlineAccess and apiScope are chapter 2's.
export type LoginChoice = { responseType: ResponseType; userRead: boolean; offlineAccess?: boolean; apiScope?: boolean; apiDefault?: boolean; graphDefault?: boolean; promptConsent?: boolean };

export type AuthorizePreview = { endpoint: string; parameters: { key: string; value: string }[] };

export type Photo = { tokenUsed: "id_token" | "access_token"; status: number; picture: string | null; error: string | null };

async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json() as Promise<T>;
}

// 204: nothing there yet.
async function getOrNull<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (response.status === 204) return null;
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json() as Promise<T>;
}

// Changes carry X-Bff, which a cross-site form can't send.
async function post<T>(url: string): Promise<T> {
  const response = await fetch(url, { method: "POST", credentials: "same-origin", headers: { "X-Bff": "1" } });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json() as Promise<T>;
}

// A change with nothing to send back.
async function send(method: "POST" | "DELETE", url: string): Promise<void> {
  const response = await fetch(url, { method, credentials: "same-origin", headers: { "X-Bff": "1" } });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
}

function loginQuery(choice: LoginChoice): string {
  return new URLSearchParams({
    responseType: choice.responseType,
    userRead: String(choice.userRead),
    offlineAccess: String(!!choice.offlineAccess),
    apiScope: String(!!choice.apiScope),
    apiDefault: String(!!choice.apiDefault),
    graphDefault: String(!!choice.graphDefault),
    promptConsent: String(!!choice.promptConsent),
  }).toString();
}

export type PendingRequest = { url: string; body: string };

export const bff = {
  user: () => get<User>("/bff/user"),
  clearTrace: () => send("DELETE", "/bff/trace"),
  logout: () => send("POST", "/bff/logout"),
  trace: (after: number) => get<TraceEntry[]>(`/bff/trace?after=${after}`),
  photo: () => get<Photo>("/bff/ch1/photo"),
  names: () => get<Record<string, string>>("/bff/names"),
  authorizePreview: (choice: LoginChoice) => get<AuthorizePreview>(`/bff/ch1/authorize-preview?${loginQuery(choice)}`),
  refreshPreview: () => getOrNull<PendingRequest>("/bff/ch2/refresh-preview"),
  refresh: () => post<{ status: number }>("/bff/ch2/refresh"),
  apiUrl: () => get<{ url: string }>("/bff/ch2/api-url"),
  callApi: () => get<{ status: number; body: string }>("/bff/ch2/api"),
  calendarUrl: () => get<{ url: string }>("/bff/ch3/calendar-url"),
  calendar: () => get<{ status: number; body: string }>("/bff/ch3/calendar"),
  runDigest: () => post<{ status: number; body: string }>("/bff/ch4/digest"),
  managedIdentityUrl: () => get<{ url: string }>("/bff/ch9/mi-url"),
  managedIdentityToken: () => post<{ status: number }>("/bff/ch9/mi-token"),
  assertionPreview: () => getOrNull<PendingRequest>("/bff/ch9/assertion-preview"),
  sendAssertion: () => post<{ status: number }>("/bff/ch9/assertion"),
  laptopToken: () => post<{ status: number }>("/bff/ch9/laptop-token"),
  laptopAssertionPreview: () => getOrNull<PendingRequest>("/bff/ch9/laptop-assertion-preview"),
  sendLaptopAssertion: () => post<{ status: number }>("/bff/ch9/laptop-assertion"),
  snippetNames: () => get<string[]>("/bff/snippets"),
  snippet: (name: string) => get<Snippet>(`/bff/snippets/${encodeURIComponent(name)}`),
  // A full page navigation: the browser itself goes to Entra.
  login: (choice: LoginChoice) => {
    window.location.href = `/bff/login?returnUrl=${encodeURIComponent(window.location.pathname)}&${loginQuery(choice)}`;
  },
};
