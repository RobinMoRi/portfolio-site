"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getMessages } from "@/lib/api/discord";
import { isFromVisitor, readThreadId } from "@/lib/chatThread";

import { complete, runCommand, type CommandContext, type Line, type LineKind, type Printer } from "./commands";
import { usePlayground } from "./Playground";
import type { TerminalData } from "./types";

const PROMPT = "visitor@romori:~$";
const REPLY_POLL_MS = 10_000;

const LINE_STYLES: Record<LineKind, string> = {
  input: "text-white",
  text: "text-white/90",
  muted: "text-white/55",
  accent: "text-accent",
  error: "text-[#ff7b63]",
};

type TerminalProps = {
  data: TerminalData;
  /** True while this window is in front; the input takes focus then. */
  focused: boolean;
};

/** The contents of the Terminal window: a small shell over the site's content. */
export default function Terminal({ data, focused }: TerminalProps) {
  const actions = usePlayground();
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  // Greeting lines get negative ids, so they never clash with nextId.
  const [lines, setLines] = useState<Line[]>(() =>
    [...data.greeting, ""].map((text, index) => ({ id: -1 - index, kind: "muted" as const, text })),
  );
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // A question a command is waiting on, such as "Your name:".
  const [question, setQuestion] = useState<string | null>(null);
  const answerRef = useRef<((answer: string | null) => void) | null>(null);
  // The conversation whose replies get printed as they arrive.
  const [watchedThread, setWatchedThread] = useState<string | null>(null);

  const append = useCallback((kind: LineKind, text: string, href?: string) => {
    setLines((current) => [...current, { id: nextId.current++, kind, text, href }]);
  }, []);

  const prompt = useCallback((text: string) => {
    return new Promise<string | null>((resolve) => {
      answerRef.current = resolve;
      setQuestion(text);
    });
  }, []);

  function answer(value: string | null) {
    const resolve = answerRef.current;
    answerRef.current = null;
    setQuestion(null);
    resolve?.(value);
  }

  // A visitor who already has a conversation gets replies here too.
  useEffect(() => {
    const threadId = readThreadId();
    if (!threadId) return;
    const timer = window.setTimeout(() => setWatchedThread(threadId), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Print Robin's new replies. Messages that exist when watching starts count as seen.
  useEffect(() => {
    if (!watchedThread) return;
    let seen: Set<string> | null = null;
    let stopped = false;

    async function check() {
      try {
        const messages = await getMessages(watchedThread!);
        if (stopped) return;
        if (seen) {
          for (const message of messages) {
            if (!seen.has(message.id) && !isFromVisitor(message)) {
              append("accent", `📨 Robin: ${message.content}`);
            }
          }
        }
        seen = new Set(messages.map((message) => message.id));
      } catch {
        // Try again on the next tick; a failed poll isn't worth a message.
      }
    }

    void check();
    const timer = window.setInterval(() => void check(), REPLY_POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [watchedThread, append]);

  // An unanswered question is cancelled if the window closes.
  useEffect(() => () => answerRef.current?.(null), []);

  const print = useMemo<Printer>(
    () => ({
      text: (text) => append("text", text),
      muted: (text) => append("muted", text),
      accent: (text) => append("accent", text),
      error: (text) => append("error", text),
      link: (text, href) => append("text", text, href),
      blank: () => append("text", ""),
    }),
    [append],
  );

  // Focus the input when the window comes to the front, and when a command asks a question.
  useEffect(() => {
    if (focused) inputRef.current?.focus();
  }, [focused, question]);

  // Keep the newest line in view.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

  async function submit() {
    // Answering a question a command asked: the answer isn't saved in history.
    if (question !== null) {
      append("input", `${question} ${input}`);
      setInput("");
      answer(input);
      return;
    }

    const line = input.trim();
    append("input", `${PROMPT} ${input}`);
    setInput("");
    setHistoryIndex(null);
    if (!line) return;

    const nextHistory = [...history, line];
    setHistory(nextHistory);

    const context: CommandContext = {
      data,
      print,
      actions,
      history: nextHistory,
      clear: () => setLines([]),
      prompt,
      watchReplies: setWatchedThread,
    };

    setBusy(true);
    try {
      await runCommand(line, context);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (!busy || question !== null) void submit();
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "c" && question !== null) {
      event.preventDefault();
      append("input", `${question} ${input}^C`);
      setInput("");
      answer(null);
      return;
    }

    // History and completion are for commands, not for answers.
    if (question !== null) return;

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      if (history.length === 0) return;
      const step = event.key === "ArrowUp" ? -1 : 1;
      const start = historyIndex ?? history.length;
      const next = Math.min(Math.max(start + step, 0), history.length);
      setHistoryIndex(next === history.length ? null : next);
      setInput(next === history.length ? "" : history[next]);
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      const matches = complete(input, data);
      if (matches.length === 1) {
        const parts = input.split(/\s+/);
        parts[parts.length - 1] = matches[0];
        setInput(parts.join(" ") + (matches[0].endsWith("/") ? "" : " "));
      } else if (matches.length > 1) {
        append("input", `${PROMPT} ${input}`);
        print.muted(matches.join("  "));
      }
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      setLines([]);
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "c") {
      event.preventDefault();
      append("input", `${PROMPT} ${input}^C`);
      setInput("");
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === "d" && input === "") {
      event.preventDefault();
      actions.closeTerminal();
    }
  }

  return (
    <div
      ref={scrollRef}
      onClick={() => inputRef.current?.focus()}
      className="h-full overflow-y-auto bg-[#1e1e1e] px-3 py-2 font-mono text-[13px] leading-relaxed"
    >
      <div role="log" aria-live="polite">
        {lines.map((line) => (
          <div key={line.id} className={`min-h-[1.6em] whitespace-pre-wrap break-words ${LINE_STYLES[line.kind]}`}>
            {line.href ? (
              <a
                href={line.href}
                target={line.href.startsWith("mailto:") ? undefined : "_blank"}
                rel="noreferrer"
                className="underline decoration-white/30 underline-offset-2 hover:text-accent hover:decoration-accent"
              >
                {line.text}
              </a>
            ) : (
              line.text
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span
          className={`shrink-0 font-semibold ${question !== null ? "text-accent" : "text-[#8ae234]"}`}
          aria-hidden="true"
        >
          {question ?? PROMPT}
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          disabled={busy && question === null}
          aria-label={question ?? "Terminal command"}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-white caret-white outline-none focus-visible:outline-none"
        />
      </div>
    </div>
  );
}
