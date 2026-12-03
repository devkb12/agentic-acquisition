import { allow, clientIp, deny, sameOrigin, tooMany } from "@/lib/guard";
import { createSessionToken, gateConfigured, passcodeMatches, sessionCookie } from "@/lib/session";

const text = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n).trim();

// Exchanges the team passcode (and the reviewer's name) for a signed session cookie.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return deny(403, "Sign in from the Lodestar site.");
  const ip = clientIp(req);
  if (!allow(`login:${ip}`, 5, 60_000) || !allow(`login-h:${ip}`, 20, 60 * 60_000)) return tooMany(60);
  if (!gateConfigured()) return deny(503, "Sign-in is not set up yet. The site owner needs to set DASHBOARD_PASSCODE and SESSION_SECRET.");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = text(b.name, 80);
  const passcode = String(b.passcode ?? "").slice(0, 200);
  if (!name) return deny(400, "Add your name. It is recorded with every review you save.");
  if (!passcode || !passcodeMatches(passcode)) return deny(401, "That passcode is not right.");
  return Response.json(
    { ok: true, name },
    { headers: { "Cache-Control": "private, no-store", "Set-Cookie": sessionCookie(createSessionToken(name)) } },
  );
}
