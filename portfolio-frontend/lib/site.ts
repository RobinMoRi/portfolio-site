import { paths } from "./api/api";

/** The site's public address, for links that must be absolute: metadata, the sitemap, robots.txt and llms.txt. */
export const SITE_URL = "https://romori.dev";

/** The CV's path on romori.dev. `paths.cv` includes the API host in development; this never does. */
export const CV_PATH = new URL(paths.cv, SITE_URL).pathname;

/** An absolute URL on the site, from a path such as `/sitemap.xml`. Absolute URLs pass through unchanged. */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}
