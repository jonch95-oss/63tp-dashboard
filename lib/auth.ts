/**
 * Phase 1 single-user auth: a shared password (APP_PASSWORD) sets a signed
 * cookie. Intentionally minimal — a real auth system is out of scope for Phase
 * 1. Uses the Web Crypto API (globalThis.crypto.subtle) so the same code runs
 * in both the Edge middleware and Node route handlers. The cookie stores a hash
 * of the password + namespace, never the raw password.
 */
export const AUTH_COOKIE = "tp_session";

function secret(): string {
  return process.env.APP_PASSWORD ?? "";
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function expectedCookieValue(): Promise<string> {
  return sha256Hex(`63tp:${secret()}`);
}

export function checkPassword(password: string): boolean {
  const expected = secret();
  if (!expected) return false;
  return password === expected;
}

export async function isValidSession(
  cookieValue: string | undefined,
): Promise<boolean> {
  if (!cookieValue) return false;
  if (!secret()) return false;
  return cookieValue === (await expectedCookieValue());
}
