import * as prismic from "@prismicio/client";
import { enableAutoPreviews } from "@prismicio/next";

import config from "./prismic.config.json";

/** The project's Prismic repository name. */
export const repositoryName =
  process.env.NEXT_PUBLIC_PRISMIC_ENVIRONMENT || config.repositoryName;

/** All Prismic responses share this cache tag, so one webhook call refreshes the whole site. */
export const PRISMIC_CACHE_TAG = "prismic";

/** How a document's `url` field is resolved, from prismic.config.json. Only the home page has its own URL. */
const routes: prismic.ClientConfig["routes"] = config.routes;

/**
 * Creates a Prismic client for the project's repository.
 *
 * In production, responses are cached and refreshed when Prismic calls
 * `/api/revalidate` on publish, and at least once an hour in case a webhook
 * call is missed.
 */
export const createClient = (clientConfig: prismic.ClientConfig = {}) => {
  const client = prismic.createClient(repositoryName, {
    routes,
    fetchOptions:
      process.env.NODE_ENV === "production"
        ? { next: { tags: [PRISMIC_CACHE_TAG], revalidate: 3600 } }
        : { next: { revalidate: 5 } },
    ...clientConfig,
  });

  enableAutoPreviews({ client });

  return client;
};
