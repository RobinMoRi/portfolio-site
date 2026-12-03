"use client";

import { useEffect, useRef, useState } from "react";

// A small vim inside the terminal: normal, insert and command-line modes, the
// intro screen, tildes and a status line. It edits nothing for real; the
// point is the classic joke of getting out, which takes `:q` like the real thing.

type Mode = "normal" | "insert" | "command";

type VimProps = {
  /** The file name after `vim`, if any. */
  file?: string;
  /** True while the terminal window is in front. */
  focused: boolean;
  /** Called when the visitor gets out; `discarded` is true for `:q!` with changes. */
  onQuit: (discarded: boolean) => void;
};

const INTRO = [
  "VIM - Vi IMproved",
  "",
  "version 9.1",
  "by Bram Moolenaar et al.",
  "Vim is open source and freely distributable",
  "",
  "type  :q<Enter>               to exit         ",
  "type  :help<Enter>            for help        ",
];

const QUIT_COMMANDS = new Set(["q", "quit", "wq", "x", "xit", "exit", "qa", "wqa", "xa"]);

export default function Vim({ file, focused, onQuit }: VimProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("normal");
  const [lines, setLines] = useState<string[]>([""]);
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(
    file ? { text: `"${file}" [New]` } : null,
  );
  const [modified, setModified] = useState(false);
  const [pendingZ, setPendingZ] = useState(false);

  useEffect(() => {
    if (focused) screenRef.current?.focus();
  }, [focused]);

  const showIntro = !file && !modified && lines.length === 1 && lines[0] === "" && mode !== "insert";

  function run(input: string) {
    const name = input.trim();
    if (!name) return;
    const force = name.endsWith("!");
    const base = force ? name.slice(0, -1) : name;

    if (base === "help" || base === "h") {
      return setMessage({ text: "Help is on the way. In the meantime: :q gets you out." });
    }
    if (base === "w" || base === "write") {
      if (!file) return setMessage({ text: "E32: No file name", error: true });
      setModified(false);
      return setMessage({ text: `"${file}" ${lines.length}L written (to /dev/null: this site is read-only)` });
    }
    if (QUIT_COMMANDS.has(base)) {
      const writes = base.startsWith("w") || base.startsWith("x");
      if (writes && !file && modified) return setMessage({ text: "E32: No file name", error: true });
      if (!writes && modified && !force) {
        return setMessage({ text: "E37: No write since last change (add ! to override)", error: true });
      }
      return onQuit(modified && !writes);
    }
    setMessage({ text: `E492: Not an editor command: ${name}`, error: true });
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    if (event.metaKey || (event.altKey && key.length > 1)) return;
    event.preventDefault();

    if (event.ctrlKey && key.toLowerCase() === "c") {
      setMode("normal");
      setCommand("");
      return setMessage({ text: "Type  :qa!  and press <Enter> to abandon all changes and exit Vim" });
    }

    if (mode === "insert") {
      if (key === "Escape") return setMode("normal");
      if (key === "Enter") return setLines((current) => [...current, ""]);
      if (key === "Backspace") {
        return setLines((current) => {
          const last = current[current.length - 1];
          if (last.length > 0) return [...current.slice(0, -1), last.slice(0, -1)];
          return current.length > 1 ? current.slice(0, -1) : current;
        });
      }
      const text = key === "Tab" ? "    " : key.length === 1 ? key : "";
      if (!text) return;
      setModified(true);
      return setLines((current) => [...current.slice(0, -1), current[current.length - 1] + text]);
    }

    if (mode === "command") {
      if (key === "Escape") {
        setCommand("");
        return setMode("normal");
      }
      if (key === "Enter") {
        const entered = command;
        setCommand("");
        setMode("normal");
        return run(entered);
      }
      if (key === "Backspace") {
        if (!command) return setMode("normal");
        return setCommand((current) => current.slice(0, -1));
      }
      if (key.length === 1) setCommand((current) => current + key);
      return;
    }

    // Normal mode.
    if (key === "Z") {
      if (pendingZ) return onQuit(false); // ZZ: write and quit
      return setPendingZ(true);
    }
    setPendingZ(false);
    if (key === ":") {
      setMessage(null);
      return setMode("command");
    }
    if (key === "i" || key === "a" || key === "A" || key === "I") {
      setMessage(null);
      return setMode("insert");
    }
    if (key === "o") {
      setMessage(null);
      setLines((current) => [...current, ""]);
      return setMode("insert");
    }
    if (key === "u") return setMessage({ text: "Already at oldest change" });
  }

  const cursorLine = lines.length - 1;
  const bottom =
    mode === "command" ? (
      <span>
        :{command}
        <Cursor />
      </span>
    ) : mode === "insert" ? (
      <span className="font-bold">-- INSERT --</span>
    ) : message ? (
      <span className={message.error ? "bg-[#d70000] text-white" : ""}>{message.text}</span>
    ) : null;

  return (
    <div
      ref={screenRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      // Keeps the page's shortcuts (` for the terminal, the Konami code) out of vim.
      data-captures-keys=""
      role="application"
      aria-label="vim. Type :q and press Enter to quit."
      className="flex h-full flex-col bg-[#1e1e1e] font-mono text-[13px] leading-relaxed text-white/90 outline-none"
    >
      <div className="relative min-h-0 flex-1 overflow-hidden px-3 pt-2">
        {lines.map((text, index) => (
          <div key={index} className="min-h-[1.6em] whitespace-pre-wrap break-all">
            {text}
            {index === cursorLine && mode !== "command" && <Cursor bar={mode === "insert"} />}
          </div>
        ))}
        {Array.from({ length: 40 }, (_, index) => (
          <div key={`tilde-${index}`} className="min-h-[1.6em] text-[#5f87d7]">
            ~
          </div>
        ))}
        {showIntro && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-white/80">
            {INTRO.map((text, index) => (
              <div key={index} className="min-h-[1.6em] whitespace-pre">
                {text}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-between gap-4 px-3 pb-1.5">
        <span className="min-w-0 truncate">{bottom}</span>
        <span className="shrink-0 text-white/60">
          {mode === "command" ? "" : `${cursorLine + 1},${lines[cursorLine].length + 1}`}
          {"      All"}
        </span>
      </div>
    </div>
  );
}

function Cursor({ bar = false }: { bar?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-[1.15em] translate-y-[0.18em] bg-white/85 ${bar ? "w-[2px]" : "w-[0.6em]"}`}
    />
  );
}
