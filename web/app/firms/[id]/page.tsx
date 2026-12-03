import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FirmPage } from "@/components/firm/firm-page";
import { FeedError, getFirmDetail } from "@/lib/feed";

export const metadata: Metadata = { title: "Firm file" };

export default async function FirmRoute({ params }: PageProps<"/firms/[id]">) {
  const { id } = await params;
  const firmId = decodeURIComponent(id);
  // Unknown firm: answer 404. If the feed itself can't be read, let the page load and show its own error.
  let exists = true;
  try {
    exists = (await getFirmDetail(firmId)) !== null;
  } catch (err) {
    if (!(err instanceof FeedError)) throw err;
  }
  if (!exists) notFound();
  return <FirmPage id={firmId} />;
}
