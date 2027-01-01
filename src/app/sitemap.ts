import type { MetadataRoute } from "next";
import { getHomeSections, getSiteSettings } from "@/lib/queries/site";

// Rendered per request so admin edits show up without a redeploy. The DB reads
// behind it stay cached and are refreshed by the admin routes' revalidateTag().
export const dynamic = "force-dynamic";

function latestUpdate(rows: (Record<string, unknown> | null)[]): Date | undefined {
  const times = rows
    .map((row) => Date.parse(String(row?.updatedAt)))
    .filter((time) => !Number.isNaN(time));
  return times.length > 0 ? new Date(Math.max(...times)) : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [s, sections] = await Promise.all([getSiteSettings(), getHomeSections()]);
  const base = (s?.siteUrl as string | undefined) || "http://localhost:3000";
  const lastModified = latestUpdate([s, ...sections]);
  const entries: MetadataRoute.Sitemap = [
    { url: base, lastModified, changeFrequency: "weekly", priority: 1 },
  ];
  for (const sec of sections) {
    if (sec.isVisible === false) continue;
    entries.push({
      url: `${base}/#${sec.key}`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }
  return entries;
}
