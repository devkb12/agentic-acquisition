import { getFirmDetail } from "@/lib/feed";
import { requireSession } from "@/lib/guard";
import { fail, ok } from "@/lib/respond";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/firms/[id]">) {
  const session = requireSession(req);
  if (session instanceof Response) return session;
  try {
    const { id } = await ctx.params;
    const firm = await getFirmDetail(decodeURIComponent(id));
    if (!firm) return Response.json({ error: "No researched firm has that id." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    return ok(firm);
  } catch (err) {
    return fail(err);
  }
}
