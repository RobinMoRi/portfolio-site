"use client";

import { useEffect, useRef, useState } from "react";

import {
  backspace,
  type Buffer,
  clamp,
  firstNonBlank,
  insertText,
  joinLines,
  motion,
  operate,
  operateLines,
  paste,
  type Register,
  splitLine,
} from "./vimBuffer";

// A small vim inside the terminal: normal, insert and command-line modes, with
// vim's motions, operators, counts, registers and undo (the rules are in
// vimBuffer.ts). It saves nothing; getting out takes `:q`, like the real thing.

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
const HISTORY_LIMIT = 100;

export default function Vim({ file, focused, onQuit }: VimProps) {
  // A hidden text box takes the keys: phones only open their keyboard for a text field.
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // What the text box held after the last input event (see onInput).
  const typed = useRef("");
  const [mode, setMode] = useState<Mode>("normal");
  const [buffer, setBuffer] = useState<Buffer>({ lines: [""], cursor: { row: 0, col: 0 } });
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(
    file ? { text: `"${file}" [New]` } : null,
  );
  const [modified, setModified] = useState(false);
  // Keys typed so far in normal mode that don't make a command yet, such as "2d" or "g".
  const [pending, setPending] = useState("");
  const register = useRef<Register>({ text: [""], linewise: false });
  const undo = useRef<Buffer[]>([]);
  const redo = useRef<Buffer[]>([]);
  // The column j and k aim for, as in vim, so moving through a short line doesn't lose it.
  const wantCol = useRef(0);

  useEffect(() => {
    if (focused) focusInput();
  }, [focused]);

  function focusInput() {
    inputRef.current?.focus({ preventScroll: true });
  }

  const { lines, cursor } = buffer;
  const showIntro = !file && !modified && lines.length === 1 && lines[0] === "" && mode !== "insert";

  /** Applies an edit, remembering the old text for `u`. */
  function edit(next: Buffer) {
    undo.current = [...undo.current.slice(-HISTORY_LIMIT), buffer];
    redo.current = [];
    setModified(true);
    setBuffer({ lines: next.lines, cursor: clamp(next.lines, next.cursor) });
    wantCol.current = next.cursor.col;
  }

  function moveTo(next: Buffer["cursor"], vertical = false) {
    const target = vertical ? { row: next.row, col: wantCol.current } : next;
    setBuffer({ lines, cursor: clamp(lines, target) });
    if (!vertical) wantCol.current = clamp(lines, target).col;
  }

  /** A change while typing in insert mode: part of the undo step startInsert made. */
  function type(next: Buffer) {
    setModified(true);
    setBuffer({ lines: next.lines, cursor: clamp(next.lines, next.cursor, true) });
  }

  function startInsert(next: Buffer = buffer) {
    // One undo step for the whole insert, like vim.
    undo.current = [...undo.current.slice(-HISTORY_LIMIT), buffer];
    redo.current = [];
    setBuffer({ lines: next.lines, cursor: clamp(next.lines, next.cursor, true) });
    setMessage(null);
    setMode("insert");
  }

  function runCommandLine(input: string) {
    const name = input.trim();
    if (!name) return;
    if (/^\d+$/.test(name)) return moveTo({ row: Number(name) - 1, col: firstNonBlank(lines[Math.min(Number(name), lines.length) - 1] ?? "") });
    const force = name.endsWith("!");
    const base = force ? name.slice(0, -1) : name;

    if (base === "help" || base === "h") {
      return setMessage({ text: "hjkl to move, i to type, Esc to stop, dd to delete a line, u to undo, :q to quit." });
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

  function onInsertKey(key: string) {
    if (key === "Escape") {
      setMode("normal");
      setBuffer({ lines, cursor: clamp(lines, { row: cursor.row, col: cursor.col - 1 }) });
      return;
    }
    if (key === "Enter") return type(splitLine(buffer));
    if (key === "Backspace") return type(backspace(buffer));
    if (key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown") {
      const move = motion({ ArrowLeft: "h", ArrowRight: "l", ArrowUp: "k", ArrowDown: "j" }[key], buffer, 1, false)!;
      return setBuffer({ lines, cursor: clamp(lines, move.to, true) });
    }
    const text = key === "Tab" ? "    " : key.length === 1 ? key : "";
    if (text) type(insertText(buffer, text));
  }

  function onCommandKey(key: string) {
    if (key === "Escape") {
      setCommand("");
      return setMode("normal");
    }
    if (key === "Enter") {
      const entered = command;
      setCommand("");
      setMode("normal");
      return runCommandLine(entered);
    }
    if (key === "Backspace") {
      if (!command) return setMode("normal");
      return setCommand((current) => current.slice(0, -1));
    }
    if (key.length === 1) setCommand((current) => current + key);
  }

  function onNormalKey(key: string) {
    // Counts: 3dd, d2w, 10j. A 0 on its own is the "start of line" motion.
    if (/^[1-9]$/.test(key) || (key === "0" && /\d$/.test(pending))) return setPending(pending + key);
    if (pending.endsWith("r")) {
      setPending("");
      if (key.length !== 1 || cursor.col >= lines[cursor.row].length) return;
      const line = lines[cursor.row];
      return edit({ lines: lines.map((l, i) => (i === cursor.row ? line.slice(0, cursor.col) + key + line.slice(cursor.col + 1) : l)), cursor });
    }

    const parts = /^(\d*)([dcy]?)(\d*)(g?)$/.exec(pending) ?? ["", "", "", "", ""];
    const [, first, operator, second, g] = parts;
    const count = (Number(first) || 1) * (Number(second) || 1);
    const explicit = Boolean(first || second);
    const keyName = g ? `g${key}` : key;
    if (key === "g" && !g) return setPending(pending + "g");
    // d, c and y wait for a motion (dw, c$, y2j) or themselves (dd, cc, yy).
    if (!operator && !g && (key === "d" || key === "c" || key === "y")) return setPending(pending + key);
    setPending("");
    setMessage(null);

    if (operator === "d" || operator === "c" || operator === "y") {
      // dd, cc, yy: whole lines.
      if (keyName === operator) {
        const result = operateLines(operator, buffer, cursor.row, Math.min(cursor.row + count - 1, lines.length - 1));
        register.current = result.register;
        if (operator === "y") return setMessage(count > 1 ? { text: `${count} lines yanked` } : null);
        if (operator === "c") return startInsert(result.buffer);
        return edit(result.buffer);
      }
      // cw changes to the end of the word, like ce.
      const motionKey = operator === "c" && keyName === "w" && lines[cursor.row][cursor.col]?.trim() ? "e" : keyName;
      const move = motion(motionKey, buffer, count, explicit);
      if (!move) return;
      const result = operate(operator, buffer, move, motionKey);
      register.current = result.register;
      if (operator === "y") return setBuffer({ lines, cursor: clamp(lines, result.buffer.cursor) });
      if (operator === "c") return startInsert(result.buffer);
      return edit(result.buffer);
    }

    const move = motion(keyName, buffer, count, explicit);
    if (move) return moveTo(move.to, keyName === "j" || keyName === "k" || key === "ArrowUp" || key === "ArrowDown");

    const deleteBy = (motionKey: string, op: "d" | "c" = "d") => {
      const result = operate(op, buffer, motion(motionKey, buffer, count, explicit)!, motionKey);
      register.current = result.register;
      return op === "c" ? startInsert(result.buffer) : edit(result.buffer);
    };

    switch (keyName) {
      case "x":
        return lines[cursor.row].length > 0 ? deleteBy("l") : undefined;
      case "X":
        return cursor.col > 0 ? deleteBy("h") : undefined;
      case "D":
        return deleteBy("$");
      case "C":
        return deleteBy("$", "c");
      case "s":
        return deleteBy("l", "c");
      case "S": {
        const result = operateLines("c", buffer, cursor.row, Math.min(cursor.row + count - 1, lines.length - 1));
        register.current = result.register;
        return startInsert(result.buffer);
      }
      case "J":
        return edit(joinLines(buffer));
      case "p":
      case "P":
        return edit(paste(buffer, register.current, key === "p"));
      case "~": {
        const line = lines[cursor.row];
        const char = line[cursor.col];
        if (!char) return;
        const flipped = char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase();
        return edit({
          lines: lines.map((l, i) => (i === cursor.row ? line.slice(0, cursor.col) + flipped + line.slice(cursor.col + 1) : l)),
          cursor: { row: cursor.row, col: cursor.col + 1 },
        });
      }
      case "u": {
        const previous = undo.current.pop();
        if (!previous) return setMessage({ text: "Already at oldest change" });
        redo.current.push(buffer);
        setBuffer(previous);
        return setModified(undo.current.length > 0);
      }
      case "r":
        return setPending("r");
      case "i":
        return startInsert();
      case "I":
        return startInsert({ lines, cursor: { row: cursor.row, col: firstNonBlank(lines[cursor.row]) } });
      case "a":
        return startInsert({ lines, cursor: { row: cursor.row, col: Math.min(cursor.col + 1, lines[cursor.row].length) } });
      case "A":
        return startInsert({ lines, cursor: { row: cursor.row, col: lines[cursor.row].length } });
      case "o":
      case "O": {
        const at = key === "o" ? cursor.row + 1 : cursor.row;
        return startInsert({ lines: [...lines.slice(0, at), "", ...lines.slice(at)], cursor: { row: at, col: 0 } });
      }
      case ":":
        return setMode("command");
      case "Z":
        return setPending("Z");
      case "ZZ":
        return onQuit(false);
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    const { key } = event;
    if (event.metaKey || (event.altKey && key.length > 1)) return;
    // Android keyboards send "Unidentified" for letters; onInput reads those instead.
    if (key === "Unidentified" || key === "Process" || event.nativeEvent.isComposing) return;
    event.preventDefault();

    if (event.ctrlKey) {
      if (key.toLowerCase() === "c") {
        setMode("normal");
        setCommand("");
        setPending("");
        return setMessage({ text: "Type  :qa!  and press <Enter> to abandon all changes and exit Vim" });
      }
      if (key.toLowerCase() === "r" && mode === "normal") {
        const next = redo.current.pop();
        if (!next) return setMessage({ text: "Already at newest change" });
        undo.current.push(buffer);
        setBuffer(next);
        return setModified(true);
      }
      return;
    }

    onKey(key);
  }

  function onKey(key: string) {
    if (mode === "insert") return onInsertKey(key);
    if (mode === "command") return onCommandKey(key);
    if (pending === "Z") return key === "Z" ? onQuit(false) : setPending("");
    onNormalKey(key);
  }

  /**
   * Text that reached the text box without a usable keydown, as on Android.
   * Its keyboard can build up a word in the box before committing it, so only
   * the new part counts, and the box is emptied once the word is done.
   */
  function onInput(event: React.FormEvent<HTMLTextAreaElement>) {
    const field = event.currentTarget;
    const value = field.value;
    const before = typed.current;
    if (!(event.nativeEvent as InputEvent).isComposing) {
      field.value = "";
      typed.current = "";
    } else {
      typed.current = value;
    }

    if (value.length < before.length && before.startsWith(value)) return onKey("Backspace");
    const text = value.startsWith(before) ? value.slice(before.length) : value;
    if (!text) return;
    if (text === "\n") return onKey("Enter");
    const line = text.replace(/\n/g, "");
    if (mode === "insert") return type(insertText(buffer, line));
    if (mode === "command") return setCommand((current) => current + line);
    // In normal mode every key is a command, so take them one at a time.
    if (line.length === 1) onKey(line);
  }

  function onCompositionEnd(event: React.CompositionEvent<HTMLTextAreaElement>) {
    event.currentTarget.value = "";
    typed.current = "";
  }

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
      // A tap brings the keyboard back on phones.
      onClick={focusInput}
      // Keeps the page's shortcuts (` for the terminal, the Konami code) out of vim.
      data-captures-keys=""
      role="application"
      className="relative flex h-full flex-col bg-[#1e1e1e] font-mono text-[13px] leading-relaxed text-white/90 outline-none"
    >
      <textarea
        ref={inputRef}
        onKeyDown={onKeyDown}
        onInput={onInput}
        onCompositionEnd={onCompositionEnd}
        aria-label="vim. Type :q and press Enter to quit."
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        rows={1}
        // 16px stops iOS from zooming in on focus.
        className="pointer-events-none absolute top-0 left-0 size-px resize-none overflow-hidden text-[16px] opacity-0"
      />
      <div className="relative min-h-0 flex-1 overflow-hidden px-3 pt-2">
        {lines.map((text, row) => (
          <div key={row} className="min-h-[1.6em] whitespace-pre">
            {row === cursor.row && mode !== "command" ? (
              <>
                {text.slice(0, cursor.col)}
                {mode === "insert" ? (
                  <>
                    <Cursor bar />
                    {text.slice(cursor.col)}
                  </>
                ) : (
                  <>
                    <span className="bg-white/85 text-[#1e1e1e]">{text[cursor.col] ?? " "}</span>
                    {text.slice(cursor.col + 1)}
                  </>
                )}
              </>
            ) : (
              text
            )}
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
        {/* Phone keyboards have no Esc key. */}
        <button
          type="button"
          // Keeps the keyboard open.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => onKey("Escape")}
          className="hidden shrink-0 rounded border border-white/30 px-2 text-white/80 pointer-coarse:inline"
        >
          Esc
        </button>
        <span className="shrink-0 whitespace-pre text-white/60">
          {pending.padEnd(6)}
          {`${cursor.row + 1},${cursor.col + 1}`.padEnd(10)}All
        </span>
      </div>
    </div>
  );
}

function Cursor({ bar = false }: { bar?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-[1.15em] translate-y-[0.18em] bg-white/85 ${bar ? "-mr-[2px] w-[2px]" : "w-[0.6em]"}`}
    />
  );
}
