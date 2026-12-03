import type { MetadataRoute } from "next";

// Private tool: ask every crawler to stay out. No sitemap.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}
