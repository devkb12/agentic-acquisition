import { gateConfigured } from "@/lib/session";

// Public health check: no data, no secrets. Says whether the site is up and its settings are in place.
export function GET() {
  return Response.json(
    { ok: true, signInConfigured: gateConfigured(), feedConfigured: Boolean(process.env.TRUEGRIT_ACCESS_KEY), time: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
