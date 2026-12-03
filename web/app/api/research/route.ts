import { startResearch } from "@/lib/feed";
import { allow, clientIp, deny, requireSession, sameOrigin, tooMany } from "@/lib/guard";
import { fail, ok } from "@/lib/respond";

const text = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n).trim();
const STATES = new Set(["FL", "GA", "NC", "SC", "VA"]);

// Starts an on-demand search: firms in one city, or one named firm.
export async function POST(req: Request) {
  const session = requireSession(req);
  if (session instanceof Response) return session;
  if (!sameOrigin(req)) return deny(403, "Start searches from the Lodestar site.");
  // Each search spends SerpApi, Apify and OpenAI credit: 3 per hour per person, 20 per day per server instance.
  // n8n also enforces a hard daily cap across everyone.
  if (!allow(`research:${clientIp(req)}`, 3, 60 * 60_000)) return tooMany(600);
  if (!allow("research:all", 20, 24 * 60 * 60_000)) return deny(429, "The daily search limit is reached. Try again tomorrow.");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const mode = b.mode === "firm" ? "firm" : "area";
  const state = text(b.state, 2).toUpperCase();
  const input = {
    mode: mode as "area" | "firm",
    state,
    city: text(b.city, 60),
    query: text(b.query, 100),
    name: text(b.name, 120),
    user: session.name || text(b.user, 80),
  };
  const problem = !STATES.has(state)
    ? "Pick a state."
    : mode === "firm"
      ? input.name.length < 3
        ? "Enter the firm's name."
        : null
      : !input.city
        ? "Enter a city."
        : !input.query
          ? "Enter what to search for."
          : null;
  if (problem) return Response.json({ error: problem }, { status: 400 });
  try {
    return ok(await startResearch(input));
  } catch (err) {
    return fail(err);
  }
}
