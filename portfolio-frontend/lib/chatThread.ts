import { paths } from "./api/api";
import type { DiscordMessage } from "./api/discord";

// The visitor's conversation with Robin, shared by the Messages app and the
// terminal's `msg` commands. The thread ID lives in localStorage under the
// same key as the old site, so earlier conversations carry over.

const THREAD_KEY = "thread_id";

/** Which part of the site changed the conversation. */
export type ThreadSource = "terminal" | "messages" | "other-tab";

const listeners = new Set<() => void>();
const changeListeners = new Set<(threadId: string, source: ThreadSource) => void>();
let memoryThreadId = "";

/** The current thread ID, or "" when the visitor has no conversation. */
export function readThreadId(): string {
  try {
    const value = window.localStorage.getItem(THREAD_KEY);
    return value ? (JSON.parse(value) as string) : "";
  } catch {
    return memoryThreadId;
  }
}

/** Saves the thread ID ("" to leave the conversation) and tells every subscriber. */
export function saveThreadId(id: string, source: ThreadSource) {
  memoryThreadId = id;
  try {
    window.localStorage.setItem(THREAD_KEY, JSON.stringify(id));
  } catch {
    // Private browsing can block storage; memoryThreadId keeps this visit working.
  }
  listeners.forEach((listener) => listener());
  changeListeners.forEach((listener) => listener(id, source));
}

/**
 * Calls back when the conversation changes, with who changed it, so the chat
 * and the Messages app can each clear what they show when the other one logs
 * in or out. Changes made in another browser tab come in as "other-tab".
 */
export function onThreadChange(listener: (threadId: string, source: ThreadSource) => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THREAD_KEY) listener(readThreadId(), "other-tab");
  };
  changeListeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    changeListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** For useSyncExternalStore: calls back when the thread changes, in this tab or another. */
export function subscribeToThread(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Context for Robin about where the message came from. No IP lookup. */
export function visitMeta() {
  return {
    page: window.location.href,
    referrer: document.referrer || null,
    language: navigator.language,
    userAgent: navigator.userAgent,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

/** Visitor messages are posted by the bot; Robin replies from a personal account. */
export function isFromVisitor(message: DiscordMessage): boolean {
  return Boolean(message.author.bot);
}

export function sortByTime(messages: DiscordMessage[]) {
  return [...messages].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export function timeAgo(timestamp: string): string {
  const seconds = Math.round((new Date(timestamp).getTime() - Date.now()) / 1000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

// Limits for the chat. The API posts messages to Discord as they are, and
// Discord rejects messages over 2000 characters.
export const NAME_MIN = 2;
export const MESSAGE_MIN = 1;
export const MESSAGE_MAX = 2000;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// While the API pushes messages live, polling is only a safety net.
const FAST_POLL_MS = 5_000;
const SAFETY_POLL_MS = 60_000;

type WatchHandlers = {
  /** Fetches the whole conversation again. */
  refresh: () => void;
  /** A new message, pushed as soon as it's posted in Discord. */
  onMessage: (message: DiscordMessage) => void;
  /** A message was edited in Discord; it has the new text. */
  onEdit?: (message: DiscordMessage) => void;
  /** Robin is typing; show it for this many seconds unless his message comes first. */
  onTyping?: (seconds: number) => void;
};

/**
 * Keeps a conversation up to date while it's on screen. The API pushes new
 * messages over Server-Sent Events, so Robin's replies show up right away.
 * When the push isn't live (Discord's connection is down, or the browser
 * can't use EventSource), it polls every 5 seconds instead. Returns a
 * function that stops watching.
 */
export function watchThread(threadId: string, { refresh, onMessage, onEdit, onTyping }: WatchHandlers): () => void {
  let live = false;
  let timer = 0;
  const poll = () => {
    window.clearInterval(timer);
    timer = window.setInterval(refresh, live ? SAFETY_POLL_MS : FAST_POLL_MS);
  };
  const setLive = (next: boolean) => {
    if (next === live) return;
    live = next;
    poll();
  };

  refresh();
  poll();

  if (typeof EventSource === "undefined") return () => window.clearInterval(timer);

  const source = new EventSource(paths.threadStream(threadId));
  let opened = false;
  source.addEventListener("open", () => {
    // After a reconnect, catch up on anything sent while the stream was down.
    if (opened) refresh();
    opened = true;
  });
  source.addEventListener("status", (event) => setLive(Boolean(JSON.parse((event as MessageEvent).data).live)));
  source.addEventListener("resync", refresh);
  source.addEventListener("message", (event) => onMessage(JSON.parse((event as MessageEvent).data)));
  source.addEventListener("edit", (event) => onEdit?.(JSON.parse((event as MessageEvent).data)));
  // The event only says which message changed; the counts come with the conversation.
  source.addEventListener("reaction", refresh);
  source.addEventListener("typing", (event) => onTyping?.(Number(JSON.parse((event as MessageEvent).data).seconds) || 10));
  // EventSource reconnects by itself; poll quickly until it's back.
  source.addEventListener("error", () => setLive(false));

  return () => {
    window.clearInterval(timer);
    source.close();
  };
}

/**
 * Puts an edited message in place of the old one. A message that isn't
 * shown yet is left out: the next load brings it, already edited.
 */
export function withEdit(messages: DiscordMessage[], message: DiscordMessage): DiscordMessage[] {
  return messages.map((existing) =>
    existing.id === message.id ? { ...message, reactions: message.reactions ?? existing.reactions } : existing,
  );
}

/** Adds a pushed message to a conversation, once, in time order. */
export function withMessage(messages: DiscordMessage[], message: DiscordMessage): DiscordMessage[] {
  return messages.some((existing) => existing.id === message.id) ? messages : sortByTime([...messages, message]);
}
