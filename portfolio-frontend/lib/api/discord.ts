import { fetchJson, paths } from "./api";

// The chat sends messages to a Discord thread through the API. A visitor gets
// a login ID for their thread, so they can come back to the conversation later.

/** A reaction to a message. `visitor` is true for the visitor's own; the rest are Robin's. */
export type Reaction = { emoji: string; count: number; visitor: boolean };

/** The reactions a visitor can pick, one per message. The API accepts only these (REACTIONS in api/models.py). */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export type DiscordMessage = {
  id: string;
  content: string;
  timestamp: string;
  /** When Robin last edited the message in Discord, or null if he never did. */
  edited_timestamp?: string | null;
  author: { id: string; username: string; bot?: boolean };
  /** Left out of pushed messages; a pushed edit keeps the reactions already shown. */
  reactions?: Reaction[];
};

type InitThreadData = {
  name: string;
  phone: string;
  email: string;
  message: string;
  meta: string;
};

type InitThreadResponse = { id: string; name: string; message_count: number };

export function startThread(data: InitThreadData) {
  return fetchJson<InitThreadResponse>(paths.threadInit, {
    method: "POST",
    body: data,
  });
}

export function sendMessage(threadId: string, message: string) {
  return fetchJson<null>(paths.threadMessage, {
    method: "POST",
    body: { thread_id: threadId, message, meta: false },
  });
}

/** Changes the text of one of the visitor's own messages. */
export function editMessage(threadId: string, messageId: string, message: string) {
  return fetchJson<DiscordMessage>(paths.threadEdit, {
    method: "POST",
    body: { thread_id: threadId, message_id: messageId, message },
  });
}

/** Sets the visitor's reaction to a message, replacing any earlier one; "" takes it away. */
export function setReaction(threadId: string, messageId: string, emoji: string) {
  return fetchJson<DiscordMessage>(paths.threadReact, {
    method: "POST",
    body: { thread_id: threadId, message_id: messageId, emoji },
  });
}

export function getMessages(threadId: string) {
  return fetchJson<DiscordMessage[]>(paths.threadMessages(threadId));
}

export function getLoginId(threadId: string) {
  return fetchJson<string>(paths.threadKey(threadId));
}

export function loginToThread(loginId: string) {
  return fetchJson<string>(paths.threadLogin(loginId), { method: "POST" });
}
