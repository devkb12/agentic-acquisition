import { clearedSessionCookie } from "@/lib/session";

// Signs out: clears the session cookie and returns to the sign-in page.
export function GET(req: Request) {
  return new Response(null, {
    status: 303,
    headers: { Location: new URL("/login", req.url).toString(), "Set-Cookie": clearedSessionCookie(), "Cache-Control": "private, no-store" },
  });
}
