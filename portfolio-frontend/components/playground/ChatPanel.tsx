"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { track } from "@/lib/analytics";
import {
  getLoginId,
  getMessages,
  loginToThread,
  sendMessage,
  startThread,
  type DiscordMessage,
} from "@/lib/api/discord";

import { Close } from "../Icons";

// Same storage key as the old site, so visitors keep their conversation.
const THREAD_KEY = "thread_id";
const POLL_MS = 5000;

type ChatPanelProps = {
  open: boolean;
  draft: string;
  onClose: () => void;
};

/**
 * A side panel for messaging Robin. Messages go to a Discord thread, and
 * Robin's replies there show up here.
 */
export default function ChatPanel({ open, draft, onClose }: ChatPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The thread lives in localStorage, so a visitor can pick up a conversation
  // from an earlier visit. The server always renders the "new message" form.
  const threadId = useSyncExternalStore(subscribeToThread, readThreadId, () => "");
  const [loginId, setLoginId] = useState("");
  const [messages, setMessages] = useState<DiscordMessage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const refresh = useCallback(async (id: string) => {
    try {
      setMessages(sortByTime(await getMessages(id)));
    } catch {
      setError("Couldn't load the conversation. Try again in a moment.");
    }
  }, []);

  // While the panel is open, load the conversation and check for replies.
  useEffect(() => {
    if (!open || !threadId) return;
    const poll = () => void refresh(threadId);
    const first = window.setTimeout(poll, 0);
    const timer = window.setInterval(poll, POLL_MS);
    if (!loginId) getLoginId(threadId).then(setLoginId).catch(() => undefined);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [open, threadId, loginId, refresh]);

  function rememberThread(id: string) {
    saveThreadId(id);
  }

  async function run(action: () => Promise<void>) {
    setLoading(true);
    setError("");
    try {
      await action();
    } catch {
      setError("Something went wrong. Please try again, or send an email instead.");
    } finally {
      setLoading(false);
    }
  }

  function leave() {
    saveThreadId("");
    setLoginId("");
    setMessages([]);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="chat-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md border-0 border-l border-line bg-surface p-0 text-fg open:flex open:flex-col"
    >
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
        <div>
          <h2 id="chat-title" className="font-medium">
            Message Robin
          </h2>
          <p className="mt-1 text-sm text-muted">It goes straight to Robin on Discord, and replies show up here.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded p-1 text-muted transition-colors hover:text-fg"
        >
          <Close />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {threadId ? (
          <Conversation
            messages={messages}
            loginId={loginId}
            loading={loading}
            onSend={(message) =>
              run(async () => {
                await sendMessage(threadId, message);
                track("chat_message_sent", {});
                await refresh(threadId);
              })
            }
            onLeave={leave}
          />
        ) : (
          <Start
            key={draft}
            draft={draft}
            loading={loading}
            onStart={(values) =>
              run(async () => {
                const thread = await startThread({ ...values, phone: "", meta: JSON.stringify(visitMeta()) });
                track("chat_started", {});
                rememberThread(thread.id);
              })
            }
            onLogin={(id) =>
              run(async () => {
                const thread = await loginToThread(id);
                setLoginId(id);
                rememberThread(thread);
              })
            }
          />
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-400">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}

// ── New conversation or log in ─────────────────────────────────────────

type StartProps = {
  draft: string;
  loading: boolean;
  onStart: (values: { name: string; email: string; message: string }) => void;
  onLogin: (loginId: string) => void;
};

function Start({ draft, loading, onStart, onLogin }: StartProps) {
  const [mode, setMode] = useState<"new" | "login">("new");

  return (
    <div>
      <div role="tablist" aria-label="Chat" className="mb-6 flex gap-4 text-sm">
        <TabButton active={mode === "new"} onClick={() => setMode("new")}>
          New message
        </TabButton>
        <TabButton active={mode === "login"} onClick={() => setMode("login")}>
          I have a login ID
        </TabButton>
      </div>

      {mode === "new" ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            onStart({
              name: String(form.get("name")).trim(),
              email: String(form.get("email")).trim(),
              message: String(form.get("message")).trim(),
            });
          }}
        >
          <Field label="Name">
            <input name="name" required minLength={2} autoComplete="name" className={inputClass} />
          </Field>
          <Field label="Email" hint="So Robin can reply if you leave the page.">
            <input name="email" type="email" required autoComplete="email" className={inputClass} />
          </Field>
          <Field label="Message">
            <textarea
              name="message"
              required
              minLength={5}
              maxLength={200}
              rows={5}
              defaultValue={draft}
              className={`${inputClass} resize-none`}
            />
          </Field>
          <SubmitButton loading={loading}>Send</SubmitButton>
        </form>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onLogin(String(new FormData(event.currentTarget).get("loginId")).trim());
          }}
        >
          <Field label="Login ID" hint="You got it when you started your conversation.">
            <input name="loginId" required minLength={2} autoComplete="off" className={inputClass} />
          </Field>
          <SubmitButton loading={loading}>Continue conversation</SubmitButton>
        </form>
      )}
    </div>
  );
}

// ── Ongoing conversation ───────────────────────────────────────────────

type ConversationProps = {
  messages: DiscordMessage[];
  loginId: string;
  loading: boolean;
  onSend: (message: string) => void;
  onLeave: () => void;
};

function Conversation({ messages, loginId, loading, onSend, onLeave }: ConversationProps) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex h-full flex-col">
      {loginId && (
        <div className="mb-5 rounded-lg border border-line p-3 text-sm">
          <p className="text-muted">Save your login ID to continue on another device:</p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <code className="font-mono text-fg">{loginId}</code>
            <button
              type="button"
              className="text-xs text-muted hover:text-accent"
              onClick={() => {
                void navigator.clipboard.writeText(loginId).then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      <ol className="flex flex-1 flex-col gap-3" aria-label="Messages">
        {messages.map((item) => {
          // Visitor messages are posted by the bot; Robin replies from a personal account.
          const fromVisitor = Boolean(item.author.bot);
          return (
            <li key={item.id} className={`flex flex-col ${fromVisitor ? "items-end" : "items-start"}`}>
              <span
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                  fromVisitor ? "bg-accent text-bg" : "bg-line text-fg"
                }`}
              >
                {item.content}
              </span>
              <span className="mt-1 font-mono text-[11px] text-faint">
                {fromVisitor ? "You" : "Robin"} · {timeAgo(item.timestamp)}
              </span>
            </li>
          );
        })}
      </ol>

      <form
        className="mt-6 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!message.trim()) return;
          onSend(message.trim());
          setMessage("");
        }}
      >
        <label className="sr-only" htmlFor="chat-message">
          Message
        </label>
        <input
          id="chat-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={200}
          placeholder="Write a message"
          className={`${inputClass} flex-1`}
        />
        <SubmitButton loading={loading}>Send</SubmitButton>
      </form>

      <button type="button" onClick={onLeave} className="mt-4 self-start text-xs text-faint hover:text-muted">
        Leave this conversation
      </button>
    </div>
  );
}

// ── Small pieces ───────────────────────────────────────────────────────

const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-faint focus:border-faint focus:outline-none";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      {children}
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </label>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`border-b pb-1 transition-colors ${active ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"}`}
    >
      {children}
    </button>
  );
}

function SubmitButton({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="rounded-lg bg-fg px-4 py-2 text-sm font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {loading ? "Sending…" : children}
    </button>
  );
}

function readThreadId(): string {
  try {
    const value = window.localStorage.getItem(THREAD_KEY);
    return value ? (JSON.parse(value) as string) : "";
  } catch {
    return memoryThreadId;
  }
}

const threadListeners = new Set<() => void>();
let memoryThreadId = "";

function subscribeToThread(listener: () => void) {
  threadListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    threadListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function saveThreadId(id: string) {
  memoryThreadId = id;
  try {
    window.localStorage.setItem(THREAD_KEY, JSON.stringify(id));
  } catch {
    // Private browsing can block storage; memoryThreadId keeps this visit working.
  }
  threadListeners.forEach((listener) => listener());
}

/** Context for Robin about where the message came from. No IP lookup. */
function visitMeta() {
  return {
    page: window.location.href,
    referrer: document.referrer || null,
    language: navigator.language,
    userAgent: navigator.userAgent,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

function sortByTime(messages: DiscordMessage[]) {
  return [...messages].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

function timeAgo(timestamp: string): string {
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
