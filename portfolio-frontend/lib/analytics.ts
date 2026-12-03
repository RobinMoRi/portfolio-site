import posthog from "posthog-js";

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
