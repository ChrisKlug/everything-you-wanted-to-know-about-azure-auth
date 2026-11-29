// Entra answers with the scopes the access token actually has, which isn't always what was asked for: with openid it
// adds email on its own, and with scopes for two APIs the token is only for the first. Said next to scope, so the
// difference from the request isn't a mystery.
export function scopeComment(asked: string[], responseBody: string | null): Record<string, string> {
  let got: string[] = [];
  try {
    got = String(JSON.parse(responseBody ?? "{}").scope ?? "").split(" ").filter(Boolean);
  } catch {
    return {};
  }
  // Scopes can come back as full URIs (https://graph.microsoft.com/User.Read), or without them: compare the names.
  const bare = (scope: string) => scope.replace(/^.*\//, "").toLowerCase();
  const special = ["openid", "profile", "offline_access", "email"];
  const added = got.filter((scope) => !asked.some((wanted) => bare(wanted) === bare(scope)));
  const missing = asked.filter((wanted) => !special.includes(bare(wanted)) && !got.some((scope) => bare(scope) === bare(wanted)));
  const notes = [
    ...(added.length ? [`Entra added ${added.map(bare).join(", ")}`] : []),
    ...(missing.length ? [`no ${missing.map(bare).join(", ")}: another API`] : []),
  ];
  return notes.length ? { scope: notes.join("; ") } : {};
}

// The scopes a request asked for: from an authorize URL's query, or a form post body.
export function askedScopes(urlOrBody: string | null | undefined): string[] {
  const query = urlOrBody?.includes("?") ? urlOrBody.split("?")[1] : urlOrBody ?? "";
  return new URLSearchParams(query).get("scope")?.split(" ") ?? [];
}
