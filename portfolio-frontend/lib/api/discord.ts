import { fetchJson, paths } from "./api";

// The chat sends messages to a Discord thread through the API. A visitor gets
// a login ID for their thread, so they can come back to the conversation later.

export type DiscordMessage = {
  id: string;
  content: string;
  timestamp: string;
  /** When Robin last edited the message in Discord, or null if he never did. */
  edited_timestamp?: string | null;
  author: { id: string; username: string; bot?: boolean };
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

export function getMessages(threadId: string) {
  return fetchJson<DiscordMessage[]>(paths.threadMessages(threadId));
}

export function getLoginId(threadId: string) {
  return fetchJson<string>(paths.threadKey(threadId));
}

export function loginToThread(loginId: string) {
  return fetchJson<string>(paths.threadLogin(loginId), { method: "POST" });
}
