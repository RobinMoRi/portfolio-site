import posthog from "posthog-js";

import { ApiError } from "./api/api";

/** Custom events, so PostHog shows how visitors use the terminal and easter eggs. */
type Events = {
  terminal_opened: { via: "keyboard" | "button" };
  terminal_command: { command: string; known: boolean };
  easter_egg_found: { egg: string };
  chat_opened: { via: "button" | "terminal" };
  chat_started: Record<string, never>;
  chat_message_sent: Record<string, never>;
  cv_downloaded: { via: "link" | "terminal" };
};

export function track<E extends keyof Events>(event: E, properties: Events[E]) {
  if (!posthog.__loaded) return;
  posthog.capture(event, properties);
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
