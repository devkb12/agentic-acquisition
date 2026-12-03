// Server-only: the team passcode gate. A correct passcode is exchanged for a signed, httpOnly session cookie.
// Fails closed: if DASHBOARD_PASSCODE or SESSION_SECRET is missing, nobody can sign in and every request is refused.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "lodestar_session";
export const SESSION_MAX_AGE = 12 * 60 * 60; // seconds

export interface Session {
  name: string;
  exp: number; // unix seconds
}

function secret(): string | null {
  const s = process.env.SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

export function gateConfigured(): boolean {
  return Boolean(secret() && process.env.DASHBOARD_PASSCODE);
}

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString("base64url");
}

function sign(body: string, key: string): string {
  return createHmac("sha256", key).update(body).digest("base64url");
}

function sameText(a: string, b: string): boolean {
  // Hash first so the comparison is constant-time whatever the lengths.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function passcodeMatches(input: string): boolean {
  const pass = process.env.DASHBOARD_PASSCODE;
  if (!pass || !secret()) return false;
  return sameText(input, pass);
}

export function createSessionToken(name: string): string {
  const key = secret();
  if (!key) throw new Error("SESSION_SECRET is not set");
  const body = b64url(JSON.stringify({ name, exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE } satisfies Session));
  return `${body}.${sign(body, key)}`;
}

export function readSessionToken(token: string | undefined | null): Session | null {
  const key = secret();
  if (!key || !token || !process.env.DASHBOARD_PASSCODE) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac || !sameText(mac, sign(body, key))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
    if (typeof s.exp !== "number" || s.exp < Date.now() / 1000) return null;
    return { name: String(s.name ?? "").slice(0, 80), exp: s.exp };
  } catch {
    return null;
  }
}

function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function sessionFromRequest(req: Request): Session | null {
  return readSessionToken(cookieValue(req.headers.get("cookie"), SESSION_COOKIE));
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
