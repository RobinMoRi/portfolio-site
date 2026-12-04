"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { reportError, track } from "@/lib/analytics";
import {
  editMessage,
  getLoginId,
  getMessages,
  loginToThread,
  REACTIONS,
  sendMessage,
  setReaction,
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
  withEdit,
  withMessage,
} from "@/lib/chatThread";

const LOAD_ERROR = "Couldn't load the conversation. Try again in a moment.";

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
  // When Robin's "typing" indicator should disappear (ms since epoch), or 0.
  const [typingUntil, setTypingUntil] = useState(0);
  // The last time Robin was active in the conversation (typed or replied), for "Seen".
  const [robinActiveAt, setRobinActiveAt] = useState(0);
  // The visitor's messages on their way to Discord, shown before Discord has them.
  const [pending, setPending] = useState<Pending[]>([]);
  const nextKey = useRef(0);

  const refresh = useCallback(async (id: string) => {
    try {
      const latest = sortByTime(await getMessages(id));
      // The visitor may have left or switched conversations while this was loading.
      if (readThreadId() !== id) return;
      setMessages(latest);
      // It loaded, so an earlier failed load no longer applies. Other errors stay.
      setError((current) => (current === LOAD_ERROR ? "" : current));
    } catch (error) {
      reportError(error, "chat_load");
      setError(LOAD_ERROR);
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
        if (readThreadId() !== threadId) return;
        setMessages((current) => withMessage(current, message));
        // His reply is here, so he's done typing.
        if (!isFromVisitor(message)) setTypingUntil(0);
      },
      onEdit: (message) => {
        if (readThreadId() !== threadId) return;
        setMessages((current) => withEdit(current, message));
      },
      onTyping: (seconds) => {
        setTypingUntil(Date.now() + seconds * 1000);
        setRobinActiveAt(Date.now());
      },
    });
    return () => {
      stop();
      setTypingUntil(0);
      setRobinActiveAt(0);
      setPending([]);
    };
  }, [threadId, refresh]);

  // A pending message is done once Discord has it: it's then in `messages`.
  const unconfirmed = pending.filter((line) => line.status === "failed" || !arrived(line, messages));

  async function send(id: string, content: string) {
    const key = nextKey.current++;
    setError("");
    setPending((current) => [...current, { key, content, status: "sending", createdAt: Date.now() }]);
    try {
      await sendMessage(id, content);
      track("chat_message_sent", {});
      setPending((current) => current.map((line) => (line.key === key ? { ...line, status: "sent" } : line)));
      // With live updates the message also arrives through the stream; this covers polling.
      await refresh(id);
    } catch (error) {
      reportError(error, "chat_send");
      setPending((current) => current.map((line) => (line.key === key ? { ...line, status: "failed" } : line)));
      setError("Couldn't send that. Try again, or send an email instead.");
    }
  }

  /** Saves an edit to one of the visitor's messages; false if it failed. */
  async function edit(id: string, messageId: string, content: string) {
    setError("");
    try {
      setMessages((current) => withEdit(current, { ...current.find((m) => m.id === messageId)!, content }));
      const edited = await editMessage(id, messageId, content);
      setMessages((current) => withEdit(current, edited));
      return true;
    } catch (error) {
      reportError(error, "chat_edit");
      setError("Couldn't save that edit. Try again in a moment.");
      await refresh(id);
      return false;
    }
  }

  async function react(id: string, messageId: string, emoji: string) {
    setError("");
    try {
      const updated = await setReaction(id, messageId, emoji);
      setMessages((current) => withEdit(current, updated));
    } catch (error) {
      reportError(error, "chat_react");
      setError("Couldn't add that reaction. Try again in a moment.");
    }
  }

  // Hide the typing indicator when it runs out.
  useEffect(() => {
    if (!typingUntil) return;
    const timer = window.setTimeout(() => setTypingUntil(0), Math.max(0, typingUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [typingUntil]);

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
          pending={unconfirmed}
          typing={typingUntil > 0}
          robinActiveAt={robinActiveAt}
          loginId={loginId}
          error={error}
          onSend={(message) => void send(threadId, message)}
          onEdit={(messageId, content) => edit(threadId, messageId, content)}
          onReact={(messageId, emoji) => void react(threadId, messageId, emoji)}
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

type Pending = { key: number; content: string; status: "sending" | "sent" | "failed"; createdAt: number };

/** Whether Discord has this pending message yet. */
function arrived(line: Pending, messages: DiscordMessage[]) {
  return messages.some(
    (message) =>
      isFromVisitor(message) &&
      message.content === line.content &&
      // Allows for clock differences, without matching an older message with the same text.
      Date.parse(message.timestamp) >= line.createdAt - 60_000,
  );
}

type ConversationProps = {
  messages: DiscordMessage[];
  pending: Pending[];
  /** Robin is typing a reply. */
  typing: boolean;
  /** When Robin last typed or replied, in ms since epoch. */
  robinActiveAt: number;
  loginId: string;
  error: string;
  onSend: (message: string) => void;
  onEdit: (messageId: string, content: string) => Promise<boolean>;
  onReact: (messageId: string, emoji: string) => void;
  onLeave: () => void;
};

function Conversation(props: ConversationProps) {
  const { messages, pending, typing, robinActiveAt, loginId, error, onSend, onEdit, onReact, onLeave } = props;
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // Keep the newest message, or the typing dots, in view.
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length, pending.length, typing]);

  // Receipts go on the visitor's newest message only, like most chat apps.
  const lastVisitorId = pending.length === 0 ? messages.findLast(isFromVisitor)?.id : undefined;
  // Discord doesn't tell bots when a message is read, so "Seen" means Robin
  // typed or replied after it was sent.
  const receiptFor = (item: DiscordMessage): ReceiptKind => {
    const sentAt = Date.parse(item.timestamp);
    const repliedAfter = messages.some((other) => !isFromVisitor(other) && Date.parse(other.timestamp) > sentAt);
    return repliedAfter || robinActiveAt > sentAt ? "seen" : "delivered";
  };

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
          {messages.map((item) => (
            <ChatMessage
              key={item.id}
              item={item}
              receipt={item.id === lastVisitorId ? receiptFor(item) : undefined}
              onEdit={onEdit}
              onReact={onReact}
            />
          ))}
          {pending.map((line) => (
            <li key={`pending-${line.key}`} className="flex flex-col items-end">
              <span
                className={`max-w-[85%] rounded-2xl bg-accent px-3.5 py-2 text-sm leading-relaxed text-white ${
                  line.status === "sending" ? "opacity-70" : ""
                }`}
              >
                {line.content}
              </span>
              <span className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-faint">
                You · now
                <Receipt kind={line.status} />
              </span>
            </li>
          ))}
          {typing && (
            <li className="flex items-start">
              <span className="flex items-center gap-1 rounded-2xl bg-card px-3.5 py-3" role="status" aria-label="Robin is typing">
                {[0, 1, 2].map((dot) => (
                  <span key={dot} className="typing-dot size-1.5 rounded-full bg-muted" style={{ animationDelay: `${dot * 0.16}s` }} />
                ))}
              </span>
            </li>
          )}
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
          <SubmitButton loading={false}>Send</SubmitButton>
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

type ChatMessageProps = {
  item: DiscordMessage;
  /** Shown on the visitor's newest message only. */
  receipt?: ReceiptKind;
  onEdit: (messageId: string, content: string) => Promise<boolean>;
  onReact: (messageId: string, emoji: string) => void;
};

/**
 * One message with its reactions. Every message can get one reaction from the
 * visitor; their own messages can also be edited.
 */
function ChatMessage({ item, receipt, onEdit, onReact }: ChatMessageProps) {
  const fromVisitor = isFromVisitor(item);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const reactions = item.reactions ?? [];
  const mine = reactions.find((reaction) => reaction.visitor)?.emoji ?? "";

  async function save(content: string) {
    const text = content.trim();
    if (!text || text === item.content) return setEditing(false);
    setEditing(false);
    // On failure the message goes back to its old text and the error shows below.
    await onEdit(item.id, text);
  }

  // Picking the current reaction again takes it away.
  function choose(emoji: string) {
    setPicking(false);
    onReact(item.id, emoji === mine ? "" : emoji);
  }

  return (
    <li className={`flex flex-col ${fromVisitor ? "items-end" : "items-start"}`}>
      {editing ? (
        <EditForm initial={item.content} onSave={(text) => void save(text)} onCancel={() => setEditing(false)} />
      ) : (
        <span
          className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
            fromVisitor ? "bg-accent text-white" : "bg-card text-fg"
          }`}
        >
          {item.content}
        </span>
      )}

      {reactions.length > 0 && (
        <span className="mt-1 flex gap-1 text-sm">
          {reactions.map((reaction) =>
            reaction.visitor ? (
              <button
                key={reaction.emoji}
                type="button"
                onClick={() => choose(reaction.emoji)}
                aria-label={`Remove your ${reaction.emoji} reaction`}
                className="rounded-full bg-card px-1.5 ring-1 ring-accent"
              >
                {reaction.emoji}
                {reaction.count > 1 && <span className="ml-0.5 text-xs text-faint">{reaction.count}</span>}
              </button>
            ) : (
              <span key={reaction.emoji} className="rounded-full bg-card px-1.5" title="Robin reacted">
                {reaction.emoji}
                {reaction.count > 1 && <span className="ml-0.5 text-xs text-faint">{reaction.count}</span>}
              </span>
            ),
          )}
        </span>
      )}

      {picking && (
        <span role="group" aria-label="Pick a reaction" className="mt-1 flex gap-0.5 rounded-full bg-card px-1.5 py-0.5">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={emoji === mine}
              onClick={() => choose(emoji)}
              className={`rounded-full px-1 text-base hover:bg-line ${emoji === mine ? "bg-line" : ""}`}
            >
              {emoji}
            </button>
          ))}
        </span>
      )}

      <span className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-faint">
        {fromVisitor ? "You" : "Robin"} · {timeAgo(item.timestamp)}
        {item.edited_timestamp && " · edited"}
        {!editing && (
          <>
            <span aria-hidden="true">·</span>
            <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)} className="hover:text-accent">
              React
            </button>
            {fromVisitor && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setPicking(false);
                    setEditing(true);
                  }}
                  className="hover:text-accent"
                >
                  Edit
                </button>
              </>
            )}
          </>
        )}
        {receipt && <Receipt kind={receipt} />}
      </span>
    </li>
  );
}

function EditForm({ initial, onSave, onCancel }: { initial: string; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(initial);

  return (
    <form
      className="flex w-full max-w-[85%] flex-col items-end gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(text);
      }}
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
        maxLength={MESSAGE_MAX}
        aria-label="Edit your message"
        autoFocus
        className="w-full rounded-2xl bg-accent px-3.5 py-2 text-sm text-white outline-none ring-2 ring-accent/40"
      />
      <span className="flex gap-3 font-mono text-[11px]">
        <button type="button" onClick={onCancel} className="text-faint hover:text-fg">
          Cancel
        </button>
        <button type="submit" className="text-accent hover:underline">
          Save
        </button>
      </span>
    </form>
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


// ── Message receipts ───────────────────────────────────────────────────

type ReceiptKind = "sending" | "sent" | "failed" | "delivered" | "seen";

const RECEIPT_LABELS: Record<ReceiptKind, string> = {
  sending: "Sending",
  sent: "Sent",
  failed: "Not sent",
  delivered: "Delivered",
  seen: "Seen",
};

/**
 * Sending: on its way. Sent: Discord accepted it. Delivered: it came back
 * from Discord, so it's in Robin's thread. Seen: Robin typed or replied after it.
 */
function Receipt({ kind }: { kind: ReceiptKind }) {
  const label = RECEIPT_LABELS[kind];
  if (kind === "failed") return <span className="text-red-400">{label}</span>;
  return (
    <span className={`flex items-center gap-1 ${kind === "seen" ? "text-accent" : ""}`}>
      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
        {kind === "sending" ? (
          <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <circle cx="8" cy="8" r="5.5" />
            <path d="M8 5v3l2 1.5" />
          </g>
        ) : kind === "sent" ? (
          <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="m1 8.5 3 3 6-7" />
            <path d="m7.5 11 .5.5 6-7" />
          </g>
        )}
      </svg>
      {label}
    </span>
  );
}
