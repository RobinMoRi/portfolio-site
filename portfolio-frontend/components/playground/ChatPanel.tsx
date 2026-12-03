"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { reportError, track } from "@/lib/analytics";
import {
  getLoginId,
  getMessages,
  loginToThread,
  sendMessage,
  startThread,
  type DiscordMessage,
} from "@/lib/api/discord";
import {
  isFromVisitor,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MIN,
  onThreadChange,
  readThreadId,
  saveThreadId,
  sortByTime,
  subscribeToThread,
  timeAgo,
  visitMeta,
  watchThread,
  withMessage,
} from "@/lib/chatThread";

/**
 * The contents of the Messages window. Messages go to a Discord thread, and
 * Robin's replies there show up here. It polls only while the window is open.
 */
export default function ChatPanel({ draft }: { draft: string }) {
  // The thread lives in localStorage, so a visitor can pick up a conversation
  // from an earlier visit. The server always renders the "new message" form.
  const threadId = useSyncExternalStore(subscribeToThread, readThreadId, () => "");
  const [loginId, setLoginId] = useState("");
  const [messages, setMessages] = useState<DiscordMessage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async (id: string) => {
    try {
      const latest = sortByTime(await getMessages(id));
      // The visitor may have left or switched conversations while this was loading.
      if (readThreadId() === id) setMessages(latest);
    } catch (error) {
      reportError(error, "chat_load");
      setError("Couldn't load the conversation. Try again in a moment.");
    }
  }, []);

  // When the terminal chat (or another tab) leaves or switches the conversation,
  // drop what this window shows of the old one.
  useEffect(
    () =>
      onThreadChange((_next, source) => {
        if (source === "messages") return;
        setMessages([]);
        setLoginId("");
      }),
    [],
  );

  // Load the conversation, then follow it: replies are pushed as they're posted.
  useEffect(() => {
    if (!threadId) return;
    const stop = watchThread(threadId, {
      refresh: () => void refresh(threadId),
      onMessage: (message) => {
        if (readThreadId() === threadId) setMessages((current) => withMessage(current, message));
      },
    });
    return stop;
  }, [threadId, refresh]);

  // Separate from the effect above, so getting the login ID doesn't reopen the stream.
  useEffect(() => {
    if (threadId && !loginId) getLoginId(threadId).then(setLoginId).catch(() => undefined);
  }, [threadId, loginId]);

  function rememberThread(id: string) {
    saveThreadId(id, "messages");
  }

  async function run(action: () => Promise<void>) {
    setLoading(true);
    setError("");
    try {
      await action();
    } catch (error) {
      reportError(error, "chat_send");
      setError("Something went wrong. Please try again, or send an email instead.");
    } finally {
      setLoading(false);
    }
  }

  function leave() {
    saveThreadId("", "messages");
    setLoginId("");
    setMessages([]);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <p className="border-b border-line px-5 py-3 text-sm text-muted">
        It goes straight to Robin on Discord, and replies show up here.
      </p>

      {threadId ? (
        <Conversation
          messages={messages}
          loginId={loginId}
          loading={loading}
          error={error}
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
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <Start
            key={draft}
            draft={draft}
            loading={loading}
            error={error}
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
        </div>
      )}
    </div>
  );
}

// ── New conversation or log in ─────────────────────────────────────────

type StartProps = {
  draft: string;
  loading: boolean;
  error: string;
  onStart: (values: { name: string; email: string; message: string }) => void;
  onLogin: (loginId: string) => void;
};

function Start({ draft, loading, error, onStart, onLogin }: StartProps) {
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
            <input name="name" required minLength={NAME_MIN} autoComplete="name" className={inputClass} />
          </Field>
          <Field label="Email" hint="So Robin can reply if you leave the page.">
            <input name="email" type="email" required autoComplete="email" className={inputClass} />
          </Field>
          <Field label="Message">
            <textarea
              name="message"
              required
              minLength={MESSAGE_MIN}
              maxLength={MESSAGE_MAX}
              rows={5}
              defaultValue={draft}
              className={`${inputClass} resize-none`}
            />
          </Field>
          <ErrorMessage error={error} />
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
          <ErrorMessage error={error} />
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
  error: string;
  onSend: (message: string) => void;
  onLeave: () => void;
};

function Conversation({ messages, loginId, loading, error, onSend, onLeave }: ConversationProps) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {loginId && (
          <div className="mb-5 rounded-xl bg-card p-3 text-sm">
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
            const fromVisitor = isFromVisitor(item);
            return (
              <li key={item.id} className={`flex flex-col ${fromVisitor ? "items-end" : "items-start"}`}>
                <span
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                    fromVisitor ? "bg-accent text-white" : "bg-card text-fg"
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
      </div>

      <div className="flex flex-col gap-2 border-t border-line px-5 py-3">
        <ErrorMessage error={error} />
        <form
          className="flex gap-2"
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
            maxLength={MESSAGE_MAX}
            placeholder="Write a message"
            className={`${inputClass} flex-1`}
          />
          <SubmitButton loading={loading}>Send</SubmitButton>
        </form>

        <button type="button" onClick={onLeave} className="self-start text-xs text-faint hover:text-muted">
          Leave this conversation
        </button>
      </div>
    </div>
  );
}

// ── Small pieces ───────────────────────────────────────────────────────

const inputClass =
  "w-full rounded-md bg-white/[0.08] px-3 py-1.5 text-sm text-fg placeholder:text-faint outline-none focus:outline-2 focus:outline-accent/60";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      {children}
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </label>
  );
}

function ErrorMessage({ error }: { error: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-400">
      {error}
    </p>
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
      className="rounded-md bg-accent px-4 py-1.5 text-sm font-bold text-white transition-[filter] hover:brightness-110 disabled:opacity-50"
    >
      {loading ? "Sending…" : children}
    </button>
  );
}

