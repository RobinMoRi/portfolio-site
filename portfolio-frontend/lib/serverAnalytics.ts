// PostHog on the Next.js server: errors while pages are built or refreshed,
// and warnings such as a failed place lookup. The browser side is in
// instrumentation-client.ts and lib/analytics.ts.
//
// Off unless NEXT_PUBLIC_POSTHOG_KEY is set at build time. Like the browser
// side, it keeps no personal profiles.

import { PostHog } from "posthog-node";

const DISTINCT_ID = "next-server";
const SERVICE = "portfolio-frontend";

let client: PostHog | null | undefined;

function posthog(): PostHog | null {
  if (client === undefined) {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    client = key
      ? new PostHog(key, {
          host: "https://eu.i.posthog.com",
          // Little traffic: send right away instead of batching.
          flushAt: 1,
          flushInterval: 0,
        })
      : null;
  }
  return client;
}

/** Sends a server error to PostHog's error tracking. Never throws. */
export function reportServerError(error: unknown, properties: Record<string, unknown> = {}) {
  try {
    posthog()?.captureException(error, {
      distinctId: DISTINCT_ID,
      properties: { ...properties, source: SERVICE, $process_person_profile: false },
    });
  } catch {
    // Reporting must never break a page.
  }
}

/** Logs a warning locally and to PostHog's Logs. Never throws. */
export function logWarning(message: string, attributes: Record<string, string | number | boolean> = {}) {
  console.warn(message, attributes);
  try {
    posthog()?.logger.warn(message, { ...attributes, service: SERVICE });
  } catch {
    // Reporting must never break a page.
  }
}
