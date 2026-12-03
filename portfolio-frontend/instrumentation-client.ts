import posthog from "posthog-js";

// Runs once in the browser before the app starts. Analytics stay off until
// NEXT_PUBLIC_POSTHOG_KEY is set at build time.

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (key) {
  posthog.init(key, {
    // Proxied through next.config.ts rewrites to PostHog's EU cloud.
    api_host: "/ingest",
    ui_host: "https://eu.posthog.com",
    defaults: "2026-08-30",
    // No cookies or local storage, so no consent banner is needed. Turn on
    // cookieless mode in the PostHog project settings too, or these events
    // are dropped.
    cookieless_mode: "always",
    person_profiles: "never",
    capture_exceptions: true,
  });
}
