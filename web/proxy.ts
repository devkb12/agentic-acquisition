// Access gate for the whole site. Every page and API route needs a signed session cookie,
// except the sign-in page, its API, the health check, robots.txt and static assets.
// API routes also check the session themselves (lib/guard.ts), so this is one of two layers.
import { NextResponse, type NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session";

const PUBLIC = new Set(["/login", "/api/login", "/api/logout", "/api/health", "/robots.txt", "/icon.svg", "/logo.svg", "/logo-mono.svg"]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = readSessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (!PUBLIC.has(pathname) && !session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Sign in to use the workspace." },
        { status: 401, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } },
      );
    }
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(login);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  const res = NextResponse.next();
  // Pages and data are private: never stored by shared caches, never indexed.
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
