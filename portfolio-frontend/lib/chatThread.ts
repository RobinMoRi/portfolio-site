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
