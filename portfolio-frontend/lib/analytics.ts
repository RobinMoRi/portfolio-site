import posthog from "posthog-js";

import { ApiError, paths } from "./api/api";

/**
 * Custom events, so PostHog shows how visitors use the terminal and easter
 * eggs. The API only passes on these, so keep `ALLOWED` in api/site_events.py
 * in step. CV downloads are counted by the API when it serves the PDF.
 */
type Events = {
  terminal_opened: { via: "keyboard" | "button" };
  terminal_command: { command: string; known: boolean };
  easter_egg_found: { egg: string };
  chat_opened: { via: "button" | "terminal" };
  chat_started: Record<string, never>;
  chat_message_sent: Record<string, never>;
  game_played: { score: number; delivered: number; hallucinations: number; beat_agent: boolean };
};

/**
 * Sends an event through the site's own API, which passes it on to PostHog.
 * Ad blockers block PostHog's address for custom events, but not the API.
 * Off, like the rest of analytics, when PostHog isn't set up.
 */
export function track<E extends keyof Events>(event: E, properties: Events[E]) {
  if (!posthog.__loaded) return;
  fetch(paths.events, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, properties }),
    // Still sent if the visitor leaves the page right after.
    keepalive: true,
  }).catch(() => {});
}

const REPORT_EVERY_MS = 60_000;
const lastReported = new Map<string, number>();

/**
 * Sends an error the site handled itself, such as the chat failing to send,
 * to PostHog's error tracking. `where` names the feature, such as
 * "chat_send". Errors the visitor caused, such as a mistyped login ID (4xx),
 * aren't reported, and each feature reports at most once a minute, so a
 * polling chat can't flood it.
 */
export function reportError(error: unknown, where: string) {
  if (!posthog.__loaded) return;
  if (error instanceof ApiError && error.status < 500) return;
  const now = Date.now();
  if (now - (lastReported.get(where) ?? 0) < REPORT_EVERY_MS) return;
  lastReported.set(where, now);
  posthog.captureException(error, { where });
}
