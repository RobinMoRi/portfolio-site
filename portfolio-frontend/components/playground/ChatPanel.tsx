"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { reportError, track } from "@/lib/analytics";
import {
  editMessage,
  getLoginId,
  getMessages,
  loginToThread,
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
import { emojify, QUICK_REACTIONS } from "@/lib/emoji";
import { useShortcodes } from "@/lib/emoji/useShortcodes";

import { EmojiPicker, EmojiSuggestions, PencilIcon } from "./Emoji";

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
  // The form's fields aren't controlled, so the hook edits the field itself.
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const shortcodes = useShortcodes(messageRef);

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
              message: emojify(String(form.get("message"))).trim(),
            });
          }}
        >
          <Field label="Name">
            <input name="name" required minLength={NAME_MIN} autoComplete="name" className={inputClass} />
          </Field>
          <Field label="Email" hint="So Robin can reply if you leave the page.">
            <input name="email" type="email" required autoComplete="email" className={inputClass} />
          </Field>
          <Field label="Message" hint="Type :heart: or :+1: for emoji.">
            <span className="relative flex">
              <EmojiSuggestions suggestions={shortcodes.suggestions} active={shortcodes.active} onPick={shortcodes.pick} />
              <textarea
              ref={messageRef}
              onChange={shortcodes.onChange}
              onKeyDown={(event) => void shortcodes.onKeyDown(event)}
              name="message"
              required
              minLength={MESSAGE_MIN}
              maxLength={MESSAGE_MAX}
              rows={5}
              defaultValue={draft}
              className={`${inputClass} resize-none`}
            />
            </span>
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
  const messageRef = useRef<HTMLInputElement>(null);
  const shortcodes = useShortcodes(messageRef, setMessage);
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

        <ol className="@container flex flex-1 flex-col gap-3" aria-label="Messages">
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
          className="relative flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const text = emojify(message).trim();
            if (!text) return;
            onSend(text);
            setMessage("");
          }}
        >
          <EmojiSuggestions suggestions={shortcodes.suggestions} active={shortcodes.active} onPick={shortcodes.pick} />
          <label className="sr-only" htmlFor="chat-message">
            Message
          </label>
          <input
            id="chat-message"
            ref={messageRef}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              shortcodes.onChange();
            }}
            onKeyDown={(event) => void shortcodes.onKeyDown(event)}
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

/** The picker's size, in pixels, for placing it: 19rem wide, about this tall. */
const PICKER_WIDTH = 304;
const PICKER_HEIGHT = 310;

/** How long a finger has to stay on a message to open its menu. */
const LONG_PRESS_MS = 450;

/**
 * One message with its reactions. Hovering it, or a long press on a phone,
 * shows a menu: a few reactions, "…" for every emoji, and on the visitor's
 * own messages a pencil to edit. The visitor gets one reaction per message.
 */
function ChatMessage({ item, receipt, onEdit, onReact }: ChatMessageProps) {
  const fromVisitor = isFromVisitor(item);
  const [editing, setEditing] = useState(false);
  // Opened by a long press; on hover the menu shows by CSS alone.
  const [menuOpen, setMenuOpen] = useState(false);
  // Where the picker floats, in viewport pixels, while it's open.
  const [pickerAt, setPickerAt] = useState<{ top: number; left: number } | null>(null);
  const pickerOpen = pickerAt !== null;
  const moreButton = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLLIElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: number; x: number; y: number; opened: boolean } | null>(null);
  const reactions = item.reactions ?? [];
  const mine = reactions.find((reaction) => reaction.visitor)?.emoji ?? "";

  // A click or tap anywhere but the menu and the picker closes them, and so
  // does Esc, wherever the focus is.
  useEffect(() => {
    if (!menuOpen && !pickerOpen) return;
    function close() {
      setMenuOpen(false);
      setPickerAt(null);
      // The menu also shows while one of its buttons has focus.
      if (wrapper.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (toolbar.current?.contains(target) || picker.current?.contains(target)) return;
      close();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    // The picker floats in place, so it closes when the chat scrolls under it.
    function onScroll(event: Event) {
      if (!picker.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [menuOpen, pickerOpen]);

  function startPress(event: React.PointerEvent) {
    if (event.pointerType !== "touch" || editing) return;
    const timer = window.setTimeout(() => {
      if (press.current) press.current.opened = true;
      setMenuOpen(true);
      navigator.vibrate?.(10);
    }, LONG_PRESS_MS);
    press.current = { timer, x: event.clientX, y: event.clientY, opened: false };
  }

  function movePress(event: React.PointerEvent) {
    // Scrolling isn't a long press.
    if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) endPress();
  }

  function endPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }

  /** Opens the picker as a popover by the "…" button: below it if it fits, else above. */
  function togglePicker() {
    setMenuOpen(false);
    const anchor = moreButton.current?.getBoundingClientRect();
    if (pickerOpen || !anchor) return setPickerAt(null);
    const width = Math.min(PICKER_WIDTH, window.innerWidth - 16);
    // Inside the chat's width when it fits there, else inside the screen.
    const chat = wrapper.current?.closest("ol")?.getBoundingClientRect();
    const [min, max] =
      chat && chat.width >= width ? [chat.left, chat.right - width] : [8, window.innerWidth - width - 8];
    const left = Math.min(Math.max(fromVisitor ? anchor.right - width : anchor.left, min), max);
    const below = anchor.bottom + 6;
    const top = below + PICKER_HEIGHT <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - 6 - PICKER_HEIGHT);
    setPickerAt({ top, left });
  }

  // Picking the current reaction again takes it away.
  function choose(emoji: string) {
    setMenuOpen(false);
    setPickerAt(null);
    // The menu also shows while one of its buttons has focus; let it go.
    if (wrapper.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    onReact(item.id, emoji === mine ? "" : emoji);
  }

  async function save(content: string) {
    const text = emojify(content).trim();
    setEditing(false);
    if (!text || text === item.content) return;
    // On failure the message goes back to its old text and the error shows below.
    await onEdit(item.id, text);
  }

  const showMenu = menuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none";

  return (
    <li ref={wrapper} className={`flex flex-col ${fromVisitor ? "items-end" : "items-start"}`}>
      {editing ? (
        <EditForm initial={item.content} onSave={(text) => void save(text)} onCancel={() => setEditing(false)} />
      ) : (
        <div
          className="group relative max-w-[85%]"
          onPointerDown={startPress}
          onPointerMove={movePress}
          onPointerUp={endPress}
          onPointerCancel={endPress}
          // A long press would otherwise open the browser's own menu.
          onContextMenu={(event) => {
            if (press.current?.opened || menuOpen) event.preventDefault();
          }}
        >
          <span
            className={`block rounded-2xl px-3.5 py-2 text-sm leading-relaxed [-webkit-touch-callout:none] pointer-coarse:select-none ${
              fromVisitor ? "bg-accent text-white" : "bg-card text-fg"
            }`}
          >
            {item.content}
          </span>

          <div
            ref={toolbar}
            role="toolbar"
            aria-label="Message actions"
            className={`absolute bottom-full z-10 -mb-1.5 flex items-center gap-0.5 rounded-full border border-line bg-card px-1 py-0.5 shadow-lg transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 ${
              fromVisitor ? "right-0" : "left-0"
            } ${showMenu}`}
          >
            {QUICK_REACTIONS.map((emoji, index) => (
              <button
                key={emoji}
                type="button"
                onClick={() => choose(emoji)}
                aria-label={emoji === mine ? `Remove your ${emoji} reaction` : `React with ${emoji}`}
                aria-pressed={emoji === mine}
                // Narrow windows show the first three; the rest are behind "…".
                className={`rounded-full px-1 text-base leading-6 hover:bg-white/10 ${emoji === mine ? "bg-white/15" : ""} ${
                  index >= 3 ? "hidden @sm:inline-block" : ""
                }`}
              >
                {emoji}
              </button>
            ))}
            <button
              ref={moreButton}
              type="button"
              onClick={togglePicker}
              aria-label="More reactions"
              aria-expanded={pickerOpen}
              className="rounded-full px-1.5 text-base leading-6 text-muted hover:bg-white/10 hover:text-fg"
            >
              …
            </button>
            {fromVisitor && (
              <>
                <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-line" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setPickerAt(null);
                    setEditing(true);
                  }}
                  aria-label="Edit message"
                  title="Edit"
                  className="rounded-full p-1.5 text-muted hover:bg-white/10 hover:text-fg"
                >
                  <PencilIcon className="size-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* In the page's body, so it floats over the chat instead of pushing messages down. */}
      {pickerAt &&
        createPortal(
          <div ref={picker} className="fixed z-[60]" style={{ top: pickerAt.top, left: pickerAt.left }}>
            <EmojiPicker current={mine} onPick={choose} onClose={() => setPickerAt(null)} />
          </div>,
          document.body,
        )}

      {reactions.length > 0 && (
        <span className="mt-1 flex flex-wrap gap-1 text-sm">
          {reactions.map((reaction) => (
            <button
              key={reaction.emoji}
              type="button"
              // Your own reaction: tap to take it away. Robin's: tap to react with the same.
              onClick={() => choose(reaction.emoji)}
              aria-label={reaction.visitor ? `Remove your ${reaction.emoji} reaction` : `React with ${reaction.emoji} too`}
              title={reaction.visitor ? (reaction.count > 1 ? "You and Robin" : "You") : "Robin"}
              className={`rounded-full bg-card px-1.5 hover:bg-white/10 ${reaction.visitor ? "ring-1 ring-accent" : ""}`}
            >
              {reaction.emoji}
              {reaction.count > 1 && <span className="ml-0.5 text-xs text-faint">{reaction.count}</span>}
            </button>
          ))}
        </span>
      )}

      <span className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-faint">
        {fromVisitor ? "You" : "Robin"} · {timeAgo(item.timestamp)}
        {item.edited_timestamp && " · edited"}
        {receipt && <Receipt kind={receipt} />}
      </span>
    </li>
  );
}

function EditForm({ initial, onSave, onCancel }: { initial: string; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(initial);
  const field = useRef<HTMLInputElement>(null);
  const shortcodes = useShortcodes(field, setText);

  return (
    <form
      className="relative flex w-full max-w-[85%] flex-col items-end gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(text);
      }}
    >
      {/* Unlike a sent bubble: a label, and a field with a dashed outline. */}
      <span className="flex items-center gap-1 font-mono text-[11px] text-accent">
        <PencilIcon className="size-3" />
        Editing message
      </span>
      <EmojiSuggestions suggestions={shortcodes.suggestions} active={shortcodes.active} onPick={shortcodes.pick} />
      <input
        ref={field}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          shortcodes.onChange();
        }}
        onKeyDown={(event) => {
          if (shortcodes.onKeyDown(event)) return;
          if (event.key === "Escape") onCancel();
        }}
        maxLength={MESSAGE_MAX}
        aria-label="Edit your message"
        autoFocus
        className="w-full rounded-2xl border border-dashed border-accent bg-accent/10 px-3.5 py-2 text-sm text-fg outline-none focus:border-solid focus:ring-2 focus:ring-accent/30"
      />
      <span className="flex items-center gap-3 font-mono text-[11px]">
        <span className="hidden text-faint pointer-fine:inline">Esc to cancel · Enter to save</span>
        <button type="button" onClick={onCancel} className="text-muted hover:text-fg">
          Cancel
        </button>
        <button type="submit" className="rounded-full bg-accent px-2.5 py-0.5 font-sans text-xs font-medium text-white hover:bg-accent/85">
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
