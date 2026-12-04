"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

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
  type Reaction,
} from "@/lib/api/discord";
import {
  EMAIL_PATTERN,
  isFromVisitor,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MIN,
  onThreadChange,
  readThreadId,
  saveThreadId,
  sortByTime,
  subscribeToThread,
  visitMeta,
  watchThread,
  withEdit,
  withMessage,
} from "@/lib/chatThread";
import { emojify, findEmoji } from "@/lib/emoji";
import { useShortcodes } from "@/lib/emoji/useShortcodes";

import { keepFocusUnlessSelecting } from "./focus";

const CHANNEL = "#robin";

// Words for /react, besides any emoji or :shortcode:.
const REACTION_WORDS: Record<string, string> = {
  like: "👍",
  love: "❤️",
  haha: "😂",
  wow: "😮",
  sad: "😢",
  thanks: "🙏",
};

/** What the chat should do as soon as it opens. */
export type ChatStart = { send?: string; login?: string };

type IrcChatProps = {
  start: ChatStart;
  email: string;
  /** Leaves the chat and goes back to the shell. */
  onQuit: () => void;
};

// A line that only exists on this screen: joins, errors, the login ID.
type SystemLine = { id: number; time: string; text: string; tone?: "error" | "accent"; copy?: string };

// Messages the visitor sent that the API hasn't returned yet.
type PendingLine = { id: number; time: string; text: string };

// Signing up asks for a name and an email, one at a time, before the first message goes out.
type Signup = { step: "name" | "email"; message: string; name?: string };

/**
 * `msg`: an IRC-style chat with Robin inside the terminal. Messages go to a
 * Discord thread; Robin's replies there appear here. Lines starting with "/"
 * are commands, everything else is a message.
 */
export default function IrcChat({ start, email, onQuit }: IrcChatProps) {
  const threadId = useSyncExternalStore(subscribeToThread, readThreadId, () => "");
  const [messages, setMessages] = useState<DiscordMessage[]>([]);
  const [system, setSystem] = useState<SystemLine[]>([]);
  const [pending, setPending] = useState<PendingLine[]>([]);
  const [signup, setSignup] = useState<Signup | null>(null);
  const [loginId, setLoginId] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);
  // Tab completes a :shortcode: being typed, and a finished one turns into its emoji.
  const inputRef = useRef<HTMLInputElement>(null);
  const shortcodes = useShortcodes(inputRef, setInput);
  const logRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const note = useCallback((text: string, extra: Partial<SystemLine> = {}) => {
    setSystem((current) => [...current, { id: nextId.current++, time: new Date().toISOString(), text, ...extra }]);
  }, []);

  const refresh = useCallback(async (id: string) => {
    const latest = sortByTime(await getMessages(id));
    // The visitor may have left or switched conversations while this was loading.
    if (readThreadId() !== id) return;
    setMessages(latest);
    // Drop pending lines the server now knows about.
    setPending((current) =>
      current.filter((line) => !latest.some((message) => isFromVisitor(message) && message.content === line.text)),
    );
  }, []);

  // Load the conversation, then follow it while the chat is open: replies are
  // pushed as they're posted.
  useEffect(() => {
    if (!threadId) return;
    const stop = watchThread(threadId, {
      // A failed load is retried on the next poll; it isn't worth a message.
      refresh: () => void refresh(threadId).catch((error) => reportError(error, "chat_load")),
      onMessage: (message) => {
        if (readThreadId() !== threadId) return;
        setMessages((current) => withMessage(current, message));
        // The visitor's own line is confirmed: drop its pending copy.
        if (isFromVisitor(message)) setPending((current) => current.filter((line) => line.text !== message.content));
      },
      onEdit: (message) => {
        if (readThreadId() !== threadId) return;
        setMessages((current) => withEdit(current, message));
      },
    });
    return stop;
  }, [threadId, refresh]);

  // Separate from the effect above, so getting the login ID doesn't reopen the stream.
  useEffect(() => {
    if (threadId && !loginId) getLoginId(threadId).then(setLoginId).catch(() => undefined);
  }, [threadId, loginId]);

  // When the Messages app (or another tab) leaves or switches the conversation,
  // clear what the chat shows, so it doesn't look logged in to the old one.
  useEffect(
    () =>
      onThreadChange((next, source) => {
        if (source === "terminal") return;
        setMessages([]);
        setPending([]);
        setLoginId("");
        setSignup(null);
        const where = source === "messages" ? "in the Messages app" : "in another tab";
        note(
          next
            ? `Switched to another conversation ${where}.`
            : `You left the conversation ${where}. Send a message to start a new one, or /login <id>.`,
        );
      }),
    [note],
  );

  // Keep the newest line in view.
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, system, pending]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [busy, signup]);

  // ── Sending ──────────────────────────────────────────────────────────

  const say = useCallback(
    async (text: string) => {
      const problem = checkMessage(text);
      if (problem) return note(problem, { tone: "error" });

      const current = readThreadId();
      if (!current) {
        // First message: ask who they are before it goes out.
        setSignup({ step: "name", message: text });
        note("Before your first message reaches Robin: what's your name?");
        return;
      }

      const line = { id: nextId.current++, time: new Date().toISOString(), text };
      setPending((existing) => [...existing, line]);
      try {
        await sendMessage(current, text);
        track("chat_message_sent", {});
        await refresh(current);
      } catch (error) {
        reportError(error, "chat_send");
        setPending((existing) => existing.filter((item) => item.id !== line.id));
        note(`Couldn't send that. Try again${email ? `, or email ${email}` : ""}.`, { tone: "error" });
      }
    },
    [email, note, refresh],
  );

  async function finishSignup(name: string, address: string, message: string) {
    note("Connecting to Robin…");
    try {
      const thread = await startThread({ name, email: address, message, phone: "", meta: JSON.stringify(visitMeta()) });
      saveThreadId(thread.id, "terminal");
      track("chat_started", {});
      const id = await getLoginId(thread.id).catch(() => "");
      setLoginId(id);
      note(`Sent. Robin gets it on Discord, and replies show up right here.`, { tone: "accent" });
      if (id) note(`Your login ID is ${id}. Use /login ${id} to continue on another device.`, { copy: id });
    } catch (error) {
      reportError(error, "chat_start");
      note(`Couldn't reach the message service. Try again${email ? `, or email ${email}` : ""}.`, { tone: "error" });
    }
  }

  const login = useCallback(
    async (id: string) => {
      if (!id) return note("Usage: /login <your login ID>", { tone: "error" });
      try {
        const thread = await loginToThread(id);
        saveThreadId(thread, "terminal");
        setLoginId(id);
        note("Logged in. Loading your conversation…", { tone: "accent" });
      } catch (error) {
        reportError(error, "chat_login");
        note("That login ID didn't work. Check it and try again.", { tone: "error" });
      }
    },
    [note],
  );

  // ── Start: welcome lines, then any message or login passed to `msg` ──

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const timer = window.setTimeout(() => {
      note(`You joined ${CHANNEL}. Messages go straight to Robin on Discord.`);
      if (!readThreadId() && !start.send && start.login === undefined) {
        note("Type a message and press Enter. Type /help for commands.");
      }
      if (start.login !== undefined) void login(start.login);
      else if (start.send) void say(start.send);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [start, note, login, say]);

  // ── Input ────────────────────────────────────────────────────────────

  async function submit() {
    const text = input.trim();
    setInput("");
    if (!text) return;

    if (signup) {
      if (text === "/quit" || text === "/cancel") {
        setSignup(null);
        return note("Cancelled. Nothing was sent.");
      }
      if (signup.step === "name") {
        if (text.length < NAME_MIN) return note(`Please enter at least ${NAME_MIN} characters.`, { tone: "error" });
        setSignup({ ...signup, step: "email", name: text });
        return note(`Nice to meet you, ${text}. Your email, so Robin can reply if you leave?`);
      }
      if (!EMAIL_PATTERN.test(text)) return note("That doesn't look like an email address.", { tone: "error" });
      const { name, message } = signup;
      setSignup(null);
      setBusy(true);
      await finishSignup(name!, text, message);
      setBusy(false);
      return;
    }

    if (text.startsWith("/")) return runSlash(text);

    setBusy(true);
    await say(emojify(text));
    setBusy(false);
  }

  async function runSlash(text: string) {
    const [command, ...args] = text.slice(1).split(/\s+/);
    switch (command.toLowerCase()) {
      case "help":
        note("/login <id>   continue a conversation from another device");
        note("/id           show your login ID");
        note("/edit <text>  change your last message");
        note("/react <emoji>  react to Robin's last message: /react :fire:, /react love; /react off removes it");
        note("Type :heart: or :+1: for emoji; Tab completes a name you've started, like :hea");
        note("/logout       leave the conversation on this device");
        note("/clear        clear the screen");
        note("/quit         back to the shell (or press Ctrl+C or Esc)");
        return;
      case "quit":
      case "exit":
      case "part":
      case "q":
        return onQuit();
      case "login":
        setBusy(true);
        await login(args[0] ?? "");
        setBusy(false);
        return;
      case "id": {
        const current = readThreadId();
        if (!current) return note("No conversation yet. Send a message to start one.");
        // The ID loads in the background when the chat opens; fetch it now if it isn't here yet.
        let id = loginId;
        if (!id) {
          setBusy(true);
          id = await getLoginId(current).catch(() => "");
          setBusy(false);
          if (id) setLoginId(id);
        }
        if (id) return note(`Your login ID is ${id}.`, { copy: id });
        return note("Couldn't fetch your login ID right now. Try /id again in a moment.", { tone: "error" });
      }
      case "edit": {
        const current = readThreadId();
        const last = messages.findLast(isFromVisitor);
        const newText = emojify(text.replace(/^\/\S+\s*/, "")).trim();
        if (!current || !last) return note("You haven't sent anything to edit yet.");
        if (!newText) return note("Usage: /edit <new text>. It replaces your last message.");
        if (newText.length > MESSAGE_MAX) return note(`Please keep it under ${MESSAGE_MAX} characters.`, { tone: "error" });
        setBusy(true);
        try {
          const edited = await editMessage(current, last.id, newText);
          setMessages((existing) => withEdit(existing, edited));
        } catch (error) {
          reportError(error, "chat_edit");
          note("Couldn't save that edit. Try again in a moment.", { tone: "error" });
        }
        setBusy(false);
        return;
      }
      case "react": {
        const current = readThreadId();
        const last = messages.findLast((message) => !isFromVisitor(message));
        const word = (args[0] ?? "").toLowerCase();
        const emoji = word === "off" || word === "none" ? "" : (REACTION_WORDS[word] ?? findEmoji(args[0] ?? ""));
        if (!current || !last) return note("Robin hasn't replied yet, so there's nothing to react to.");
        if (emoji === null) {
          return note("Usage: /react with an emoji or a name like :fire:, or like, love, haha, wow, sad, thanks. /react off removes it.");
        }
        setBusy(true);
        try {
          const updated = await setReaction(current, last.id, emoji);
          setMessages((existing) => withEdit(existing, updated));
        } catch (error) {
          reportError(error, "chat_react");
          note("Couldn't add that reaction. Try again in a moment.", { tone: "error" });
        }
        setBusy(false);
        return;
      }
      case "logout":
        saveThreadId("", "terminal");
        setMessages([]);
        setPending([]);
        setLoginId("");
        return note("Left the conversation on this device. Your login ID still works with /login.");
      case "clear":
        setSystem([]);
        setMessages([]);
        return;
      default:
        note(`Unknown command /${command}. Type /help.`, { tone: "error" });
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (shortcodes.onKeyDown(event)) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (!busy) void submit();
      return;
    }
    if (event.key === "Escape" || (event.ctrlKey && event.key.toLowerCase() === "c")) {
      // Ctrl+C with text selected copies it instead.
      if (event.key !== "Escape" && window.getSelection()?.toString()) return;
      event.preventDefault();
      if (signup) {
        setSignup(null);
        setInput("");
        return note("Cancelled. Nothing was sent.");
      }
      onQuit();
    }
  }

  // ── Render ───────────────────────────────────────────────────────────

  const lines = [
    ...messages.map((message) => ({
      key: `m-${message.id}`,
      time: message.timestamp,
      node: (
        <Said
          nick={isFromVisitor(message) ? "you" : "robin"}
          text={message.content}
          edited={Boolean(message.edited_timestamp)}
          reactions={message.reactions}
        />
      ),
    })),
    ...pending.map((line) => ({
      key: `p-${line.id}`,
      time: line.time,
      node: <Said nick="you" text={line.text} pending />,
    })),
    ...system.map((line) => ({
      key: `s-${line.id}`,
      time: line.time,
      node: <Notice line={line} />,
    })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const promptLabel = signup ? (signup.step === "name" ? "[name]" : "[email]") : `[${CHANNEL}]`;

  return (
    <div className="flex h-full flex-col bg-[#1e1e1e] font-mono text-[13px] leading-relaxed text-white/90">
      <div className="flex shrink-0 justify-between gap-4 bg-[#1a5fb4] px-3 py-0.5 text-white">
        <span className="truncate">romori-irc · {CHANNEL} · Messages go to Robin on Discord</span>
        <span className="hidden shrink-0 sm:inline">/help · Esc to leave</span>
      </div>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        onClick={() => keepFocusUnlessSelecting(inputRef.current)}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2 select-text"
      >
        {lines.map((line) => (
          <div key={line.key} className="flex gap-2 whitespace-pre-wrap break-words">
            <span className="shrink-0 text-white/40">{clock(line.time)}</span>
            <span className="min-w-0">{line.node}</span>
          </div>
        ))}
      </div>

      <div className="flex shrink-0 gap-3 bg-[#1a5fb4]/60 px-3 py-0.5 text-white/90">
        <span>[{clock(new Date().toISOString())}]</span>
        <span>[visitor{threadId ? "(+v)" : ""}]</span>
        <span>[2:{CHANNEL}]</span>
        {busy && <span className="text-white/70">[sending…]</span>}
      </div>

      {shortcodes.suggestions.length > 0 && (
        <div role="listbox" aria-label="Emoji" className="flex shrink-0 flex-wrap gap-x-3 px-3 pt-1 text-white/60">
          {shortcodes.suggestions.map((item, index) => (
            <span
              key={item.emoji}
              role="option"
              aria-selected={index === shortcodes.active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => shortcodes.pick(item.emoji)}
              className={`cursor-pointer ${index === shortcodes.active ? "bg-white/15 text-white" : ""}`}
            >
              {item.emoji} :{item.code}:
            </span>
          ))}
          <span className="text-white/40">Tab to pick</span>
        </div>
      )}

      <div className="flex shrink-0 items-center gap-2 px-3 py-1.5">
        <span className="shrink-0 font-semibold text-[#8ae234]">{promptLabel}</span>
        <input
          ref={inputRef}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            shortcodes.onChange();
          }}
          onKeyDown={onKeyDown}
          aria-label={signup ? `Your ${signup.step}` : "Message to Robin"}
          maxLength={signup ? 120 : MESSAGE_MAX + 50}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode={signup?.step === "email" ? "email" : "text"}
          className="min-w-0 flex-1 bg-transparent text-white caret-white outline-none"
        />
      </div>
    </div>
  );
}

function checkMessage(text: string): string | null {
  if (text.length < MESSAGE_MIN) return "Messages can't be empty.";
  if (text.length > MESSAGE_MAX) return `Messages can be at most ${MESSAGE_MAX} characters (yours is ${text.length}).`;
  return null;
}

type SaidProps = { nick: "you" | "robin"; text: string; pending?: boolean; edited?: boolean; reactions?: Reaction[] };

function Said({ nick, text, pending, edited, reactions }: SaidProps) {
  return (
    <span className={pending ? "opacity-50" : undefined}>
      <span className="text-white/40">&lt;</span>
      <span className={nick === "robin" ? "font-semibold text-[#8ae234]" : "font-semibold text-accent"}>{nick}</span>
      <span className="text-white/40">&gt;</span> {text}
      {edited && <span className="text-white/40"> (edited)</span>}
      {reactions && reactions.length > 0 && (
        <span className="text-white/60"> [{reactions.map((reaction) => reaction.emoji).join(" ")}]</span>
      )}
    </span>
  );
}

function Notice({ line }: { line: SystemLine }) {
  const [copied, setCopied] = useState(false);
  const tone = line.tone === "error" ? "text-[#ff7b63]" : line.tone === "accent" ? "text-accent" : "text-white/60";

  return (
    <span className={tone}>
      <span className="text-[#62a0ea]">-!-</span> {line.text}
      {line.copy && (
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(line.copy!).then(() => setCopied(true))}
          className="ml-2 rounded bg-white/10 px-1.5 text-xs text-white hover:bg-white/20"
        >
          {copied ? "copied" : "copy"}
        </button>
      )}
    </span>
  );
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
