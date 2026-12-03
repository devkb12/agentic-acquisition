import { getWorkspaceData } from "@/lib/feed";
import { requireSession } from "@/lib/guard";
import { fail, ok } from "@/lib/respond";

export const maxDuration = 60;

export async function GET(req: Request) {
  const session = requireSession(req);
  if (session instanceof Response) return session;
  try {
    return ok(await getWorkspaceData());
  } catch (err) {
    return fail(err);
  }
}
