// Finding and decoding the tokens in a request or response. A JWT is three base64url parts; the first two are JSON.

export type FoundToken = { name: string; raw: string };
export type DecodedToken = { header: Record<string, unknown>; payload: Record<string, unknown>; signature: string };

const jwtPattern = /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]*/g;

// "id_token": "eyJ…" or id_token=eyJ… names the token. Otherwise it's just "token".
export function findTokens(text: string | null): FoundToken[] {
  if (!text) return [];
  const found: FoundToken[] = [];
  for (const match of text.matchAll(jwtPattern)) {
    const before = text.slice(Math.max(0, match.index! - 40), match.index);
    const name = /"?([a-z_]+)"?\s*[:=]\s*"?$/i.exec(before)?.[1] ?? "token";
    if (!found.some((token) => token.raw === match[0])) found.push({ name, raw: match[0] });
  }
  return found;
}

function base64UrlJson(part: string): Record<string, unknown> {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function decode(raw: string): DecodedToken | null {
  const [header, payload, signature] = raw.split(".");
  try {
    return { header: base64UrlJson(header), payload: base64UrlJson(payload), signature };
  } catch {
    return null;
  }
}

// iat, nbf and exp are seconds since 1970. Shown as a time people can read.
export function describeClaim(name: string, value: unknown): string | null {
  if (["iat", "nbf", "exp"].includes(name) && typeof value === "number") {
    return new Date(value * 1000).toLocaleString();
  }
  return null;
}
