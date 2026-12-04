import type { MetadataRoute } from "next";

import { absoluteUrl, CV_PATH } from "@/lib/site";

// /robots.txt. Cloudflare adds its own lines on top of this file.
//
// Crawlers may read the page and the CV, but not the API's other routes (the
// chat, GitHub, events) or the site's own /api routes for Prismic previews.
// The CV is allowed by name: the most specific rule wins.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", CV_PATH],
      disallow: ["/api/", "/slice-simulator"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
