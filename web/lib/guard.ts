// Server-only request guards used by the API routes: session check, same-origin check for writes,
// and a small per-IP rate limiter. The proxy (proxy.ts) checks the session too; this is the second layer.
import { sessionFromRequest, type Session } from "./session";

const NO_STORE = { "Cache-Control": "private, no-store" };

export function deny(status: number, error: string, extra: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers: { ...NO_STORE, ...extra } });
}

/** Returns the session, or a 401 response to send back. */
export function requireSession(req: Request): Session | Response {
  return sessionFromRequest(req) ?? deny(401, "Sign in to use the workspace.");
}

/** Writes must come from this site: the browser's Origin header has to match the host it was sent to. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

// Best effort: counts live in this server instance's memory, so a cold start resets them.
// n8n enforces its own daily cap on dashboard searches as the hard limit.
const buckets = new Map<string, number[]>();

/** True when the caller is still under `limit` hits in the last `windowMs`. Records the hit when allowed. */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  return true;
}

export function tooMany(retryAfterSec: number): Response {
  return deny(429, "Too many requests. Wait a little and try again.", { "Retry-After": String(retryAfterSec) });
}
