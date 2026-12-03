"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { track } from "@/lib/analytics";

import { complete, runCommand, type CommandContext, type Line, type LineKind, type Printer } from "./commands";
import { keepFocusUnlessSelecting } from "./focus";
import IrcChat, { type ChatStart } from "./IrcChat";
import { usePlayground } from "./Playground";
import type { TerminalData } from "./types";
import Vim from "./Vim";

const PROMPT = "visitor@romori:~$";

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

/**
 * The contents of the Terminal window: a small shell over the site's content.
 * `msg` swaps the shell for the chat program until the visitor quits it, so
 * chat messages never show up in the shell.
 */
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
  // While set, the chat program runs instead of the shell.
  const [chat, setChat] = useState<ChatStart | null>(null);
  // While set, vim runs instead of the shell: { file } from `vim <file>`.
  const [vim, setVim] = useState<{ file?: string } | null>(null);

  const append = useCallback((kind: LineKind, text: string, href?: string) => {
    setLines((current) => [...current, { id: nextId.current++, kind, text, href }]);
  }, []);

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

  function quitChat() {
    setChat(null);
    append("muted", "Left #robin. Replies wait for you there: type `msg` to go back.");
  }

  function quitVim(discarded: boolean) {
    setVim(null);
    track("easter_egg_found", { egg: "vim" });
    append("accent", discarded ? "Changes discarded, but you escaped vim. Not everyone does." : "You escaped vim. Not everyone does.");
  }

  // Focus the input when the window comes to the front, and back in the shell after the chat or vim.
  useEffect(() => {
    if (focused && !chat && !vim) inputRef.current?.focus();
  }, [focused, chat, vim]);

  // Keep the newest line in view.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines, chat, vim]);

  async function submit() {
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
      startChat: setChat,
      startVim: (file) => setVim({ file }),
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
      if (!busy) void submit();
      return;
    }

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
      // Ctrl+C with text selected copies it, as in a real terminal; otherwise it cancels the line.
      if (window.getSelection()?.toString()) return;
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

  if (chat) return <IrcChat start={chat} email={data.email} onQuit={quitChat} />;
  if (vim) return <Vim file={vim.file} focused={focused} onQuit={quitVim} />;

  return (
    <div
      ref={scrollRef}
      onClick={() => keepFocusUnlessSelecting(inputRef.current)}
      className="h-full overflow-y-auto bg-[#1e1e1e] px-3 py-2 font-mono text-[13px] leading-relaxed select-text"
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
        <span className="shrink-0 font-semibold text-[#8ae234]" aria-hidden="true">
          {PROMPT}
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          // Read-only, not disabled, while a command runs: a disabled input
          // loses focus, so the visitor had to click back in after slow commands.
          readOnly={busy}
          aria-busy={busy}
          aria-label="Terminal command"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-white caret-white outline-none"
        />
      </div>
    </div>
  );
}
