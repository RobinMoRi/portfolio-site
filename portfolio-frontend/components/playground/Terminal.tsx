"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { complete, runCommand, type CommandContext, type Line, type LineKind, type Printer } from "./commands";
import { usePlayground } from "./Playground";
import type { TerminalData } from "./types";

const PROMPT = "visitor@romori.dev:~$";

const LINE_STYLES: Record<LineKind, string> = {
  input: "text-fg",
  text: "text-fg/90",
  muted: "text-muted",
  accent: "text-accent",
  error: "text-red-400",
};

type TerminalProps = {
  open: boolean;
  data: TerminalData;
};

/** A Quake-style console that drops down from the top of the page. */
export default function Terminal({ open, data }: TerminalProps) {
  const actions = usePlayground();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);
  const greeted = useRef(false);

  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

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

  // Open and close the native dialog together with the `open` prop.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      if (!greeted.current) {
        greeted.current = true;
        data.greeting.forEach((line) => print.muted(line));
        print.blank();
      }
      inputRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, data.greeting, print]);

  // Keep the newest line in view.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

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
      event.preventDefault();
      append("input", `${PROMPT} ${input}^C`);
      setInput("");
      return;
    }

    // The same key that opened the console closes it, when nothing is typed.
    if ((event.key === "`" || event.key === "§") && input === "") {
      event.preventDefault();
      actions.closeTerminal();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Terminal"
      onCancel={(event) => {
        event.preventDefault();
        actions.closeTerminal();
      }}
      onClose={() => actions.closeTerminal()}
      onClick={(event) => {
        // A click on the backdrop closes the console; a click inside focuses the input.
        if (event.target === dialogRef.current) actions.closeTerminal();
        else inputRef.current?.focus();
      }}
      className="console-drop fixed inset-x-0 top-0 bottom-auto m-0 h-[min(70dvh,560px)] max-h-none w-full max-w-none border-0 border-b border-line bg-surface/95 p-0 font-mono text-[13px] text-fg shadow-2xl shadow-black/60 backdrop-blur-md open:flex open:flex-col"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-faint">
        <span>romori.dev — terminal</span>
        <span className="hidden sm:inline">esc to close</span>
        <button
          type="button"
          onClick={() => actions.closeTerminal()}
          className="rounded px-1.5 text-muted hover:text-fg sm:hidden"
        >
          close
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 leading-relaxed">
        <div role="log" aria-live="polite">
          {lines.map((line) => (
            <div key={line.id} className={`min-h-[1.6em] whitespace-pre-wrap break-words ${LINE_STYLES[line.kind]}`}>
              {line.href ? (
                <a
                  href={line.href}
                  target={line.href.startsWith("mailto:") ? undefined : "_blank"}
                  rel="noreferrer"
                  className="underline decoration-faint underline-offset-2 hover:text-accent hover:decoration-accent"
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
          <span className="shrink-0 text-accent" aria-hidden="true">
            {PROMPT}
          </span>
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            disabled={busy}
            aria-label="Terminal command"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-fg caret-accent outline-none focus-visible:outline-none"
          />
        </div>
      </div>
    </dialog>
  );
}
