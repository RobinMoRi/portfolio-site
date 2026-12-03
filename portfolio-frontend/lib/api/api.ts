// Calls from the browser to the FastAPI service. In production Caddy routes
// /api/v1 on romori.dev to the API container, so relative paths work.
// Set NEXT_PUBLIC_API_HOST to point somewhere else in development.

const API_HOST = process.env.NEXT_PUBLIC_API_HOST ?? "";
const API_BASE = `${API_HOST}/api/v1`;

export const paths = {
  repos: `${API_BASE}/github/repos`,
  threadInit: `${API_BASE}/discord/thread/init`,
  threadMessage: `${API_BASE}/discord/thread/message`,
  threadMessages: (threadId: string) =>
    `${API_BASE}/discord/thread/messages?thread_id=${encodeURIComponent(threadId)}`,
  threadKey: (threadId: string) =>
    `${API_BASE}/discord/thread/key?thread_id=${encodeURIComponent(threadId)}`,
  threadLogin: (loginId: string) =>
    `${API_BASE}/discord/thread/login?login_id=${encodeURIComponent(loginId)}`,
};

export async function fetchJson<T>(
  url: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    throw new ApiError(response.status, url);
  }

  return (await response.json()) as T;
}

/**
 * A request the API answered with an error. The message leaves out the query
 * string, which can carry a visitor's login ID, so the error is safe to report.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    const path = url.split("?")[0];
    super(`Request to ${path} failed with status ${status}`);
    this.name = "ApiError";
  }
}
