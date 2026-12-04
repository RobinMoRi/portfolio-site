import type { MetadataRoute } from "next";

import { absoluteUrl, CV_PATH } from "@/lib/site";
import { createClient } from "@/prismicio";

// /sitemap.xml: the page and the CV, which are built from the same content.
// Rebuilt with the page: on a Prismic publish, or at least hourly.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = await lastContentChange();

  return [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "monthly", priority: 1 },
    { url: absoluteUrl(CV_PATH), lastModified, changeFrequency: "monthly", priority: 0.8 },
  ];
}

/** When anything in Prismic was last published. Without it, the sitemap leaves the date out. */
async function lastContentChange(): Promise<Date | undefined> {
  try {
    const { results } = await createClient().get({
      orderings: { field: "document.last_publication_date", direction: "desc" },
      pageSize: 1,
    });
    const date = results[0]?.last_publication_date;
    return date ? new Date(date) : undefined;
  } catch {
    return undefined;
  }
}
