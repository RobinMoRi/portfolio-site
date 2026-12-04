// The editing behind the terminal's vim: a list of lines and a cursor, with
// vim's motions (h j k l w b e 0 ^ $ gg G) and operators (d c y). Pure
// functions, no React, so the rules are easy to follow and test.

export type Pos = { row: number; col: number };
export type Buffer = { lines: string[]; cursor: Pos };
export type Register = { text: string[]; linewise: boolean };

/** Where a motion lands, and how an operator should treat the text it covers. */
export type Motion = {
  to: Pos;
  /** j, k, G, gg: whole lines. */
  linewise?: boolean;
  /** e, $: the character under `to` is included. */
  inclusive?: boolean;
};

// ── Characters ─────────────────────────────────────────────────────────

/** 0 for blanks (and line ends), 1 for word characters, 2 for punctuation. */
function kind(char: string | undefined) {
  if (char === undefined || /\s/.test(char)) return 0;
  return /\w/.test(char) ? 1 : 2;
}

/** The character at a position; a line's end reads as a newline. */
function charAt(lines: string[], { row, col }: Pos) {
  return col < lines[row].length ? lines[row][col] : "\n";
}

function next(lines: string[], { row, col }: Pos): Pos | null {
  if (col < lines[row].length) return { row, col: col + 1 };
  return row < lines.length - 1 ? { row: row + 1, col: 0 } : null;
}

function prev(lines: string[], { row, col }: Pos): Pos | null {
  if (col > 0) return { row, col: col - 1 };
  return row > 0 ? { row: row - 1, col: lines[row - 1].length } : null;
}

export function firstNonBlank(line: string) {
  const index = line.search(/\S/);
  return index === -1 ? 0 : index;
}

/** Keeps the cursor on a character: in normal mode it can't sit past the last one. */
export function clamp(lines: string[], { row, col }: Pos, insert = false): Pos {
  const r = Math.min(Math.max(row, 0), lines.length - 1);
  const max = insert ? lines[r].length : Math.max(lines[r].length - 1, 0);
  return { row: r, col: Math.min(Math.max(col, 0), max) };
}

function before(a: Pos, b: Pos) {
  return a.row < b.row || (a.row === b.row && a.col < b.col);
}

// ── Motions ────────────────────────────────────────────────────────────

function wordForward(lines: string[], from: Pos): Pos {
  let pos: Pos | null = from;
  const start = kind(charAt(lines, from));
  if (start !== 0) {
    while (pos && kind(charAt(lines, pos)) === start) pos = next(lines, pos);
  }
  while (pos && kind(charAt(lines, pos)) === 0) {
    // An empty line is a word of its own.
    if (pos.row !== from.row && lines[pos.row].length === 0) break;
    pos = next(lines, pos);
  }
  // Past the last word: the end of the text, after its last character, so
  // `dw` deletes the whole word. Moving the cursor there clamps it back onto
  // the last character.
  return pos ?? { row: lines.length - 1, col: lines[lines.length - 1].length };
}

function wordEnd(lines: string[], from: Pos): Pos {
  let pos = next(lines, from);
  while (pos && kind(charAt(lines, pos)) === 0) pos = next(lines, pos);
  if (!pos) return from;
  const word = kind(charAt(lines, pos));
  for (let ahead = next(lines, pos); ahead && kind(charAt(lines, ahead)) === word; ahead = next(lines, ahead)) pos = ahead;
  return pos;
}

function wordBack(lines: string[], from: Pos): Pos {
  let pos = prev(lines, from);
  while (pos && kind(charAt(lines, pos)) === 0 && !(lines[pos.row].length === 0 && pos.row !== from.row)) {
    pos = prev(lines, pos);
  }
  if (!pos) return { row: 0, col: 0 };
  const word = kind(charAt(lines, pos));
  if (word === 0) return pos;
  for (let back = prev(lines, pos); back && kind(charAt(lines, back)) === word; back = prev(lines, back)) pos = back;
  return pos;
}

/**
 * Where a motion key lands from the cursor, `count` times. Returns null for
 * keys that aren't motions. `G` and `gg` take the count as a line number.
 */
export function motion(key: string, { lines, cursor }: Buffer, count: number, explicitCount: boolean): Motion | null {
  const { row, col } = cursor;
  const repeat = (step: (pos: Pos) => Pos) => {
    let pos = cursor;
    for (let i = 0; i < count; i++) pos = step(pos);
    return pos;
  };
  switch (key) {
    case "h":
    case "ArrowLeft":
      return { to: { row, col: Math.max(col - count, 0) } };
    case "l":
    case "ArrowRight":
      return { to: { row, col: Math.min(col + count, lines[row].length) } };
    case "j":
    case "ArrowDown":
      return { to: { row: Math.min(row + count, lines.length - 1), col }, linewise: true };
    case "k":
    case "ArrowUp":
      return { to: { row: Math.max(row - count, 0), col }, linewise: true };
    case "0":
    case "Home":
      return { to: { row, col: 0 } };
    case "^":
      return { to: { row, col: firstNonBlank(lines[row]) } };
    case "$":
    case "End":
      return { to: { row, col: Math.max(lines[row].length - 1, 0) }, inclusive: true };
    case "w":
      return { to: repeat((pos) => wordForward(lines, pos)) };
    case "e":
      return { to: repeat((pos) => wordEnd(lines, pos)), inclusive: true };
    case "b":
      return { to: repeat((pos) => wordBack(lines, pos)) };
    case "G": {
      const target = explicitCount ? Math.min(count, lines.length) - 1 : lines.length - 1;
      return { to: { row: target, col: firstNonBlank(lines[target]) }, linewise: true };
    }
    case "gg": {
      const target = explicitCount ? Math.min(count, lines.length) - 1 : 0;
      return { to: { row: target, col: firstNonBlank(lines[target]) }, linewise: true };
    }
    default:
      return null;
  }
}

// ── Operators ──────────────────────────────────────────────────────────

/** Deletes (d), changes (c) or yanks (y) from the cursor to where `move` lands. */
export function operate(
  operator: "d" | "c" | "y",
  buffer: Buffer,
  move: Motion,
  key: string,
): { buffer: Buffer; register: Register } {
  const { lines, cursor } = buffer;

  if (move.linewise) {
    const first = Math.min(cursor.row, move.to.row);
    const last = Math.max(cursor.row, move.to.row);
    return operateLines(operator, buffer, first, last);
  }

  let start = before(move.to, cursor) ? move.to : cursor;
  let end = before(move.to, cursor) ? cursor : move.to;
  if (move.inclusive) end = { row: end.row, col: Math.min(end.col + 1, lines[end.row].length) };
  // `dw` on a line's last word stops at the end of the line, like vim.
  if (key === "w" && end.row > start.row) end = { row: start.row, col: lines[start.row].length };
  if (start.row === end.row && start.col === end.col) return { buffer, register: { text: [""], linewise: false } };

  const register: Register = {
    text:
      start.row === end.row
        ? [lines[start.row].slice(start.col, end.col)]
        : [
            lines[start.row].slice(start.col),
            ...lines.slice(start.row + 1, end.row),
            lines[end.row].slice(0, end.col),
          ],
    linewise: false,
  };
  if (operator === "y") return { buffer: { lines, cursor: clamp(lines, start) }, register };

  const joined = lines[start.row].slice(0, start.col) + lines[end.row].slice(end.col);
  const nextLines = [...lines.slice(0, start.row), joined, ...lines.slice(end.row + 1)];
  start = clamp(nextLines, start, operator === "c");
  return { buffer: { lines: nextLines, cursor: start }, register };
}

/** `dd`, `cc`, `yy` and linewise motions: whole lines from `first` to `last`. */
export function operateLines(
  operator: "d" | "c" | "y",
  { lines, cursor }: Buffer,
  first: number,
  last: number,
): { buffer: Buffer; register: Register } {
  const register: Register = { text: lines.slice(first, last + 1), linewise: true };
  if (operator === "y") return { buffer: { lines, cursor }, register };
  if (operator === "c") {
    const nextLines = [...lines.slice(0, first), "", ...lines.slice(last + 1)];
    return { buffer: { lines: nextLines, cursor: { row: first, col: 0 } }, register };
  }
  const rest = [...lines.slice(0, first), ...lines.slice(last + 1)];
  const nextLines = rest.length > 0 ? rest : [""];
  const row = Math.min(first, nextLines.length - 1);
  return { buffer: { lines: nextLines, cursor: { row, col: firstNonBlank(nextLines[row]) } }, register };
}

/** `p` (after the cursor) and `P` (before it). */
export function paste({ lines, cursor }: Buffer, register: Register, after: boolean): Buffer {
  if (register.linewise) {
    const at = after ? cursor.row + 1 : cursor.row;
    const nextLines = [...lines.slice(0, at), ...register.text, ...lines.slice(at)];
    return { lines: nextLines, cursor: { row: at, col: firstNonBlank(nextLines[at]) } };
  }
  const line = lines[cursor.row];
  const col = after && line.length > 0 ? cursor.col + 1 : cursor.col;
  const head = line.slice(0, col);
  const tail = line.slice(col);
  if (register.text.length === 1) {
    const text = register.text[0];
    return { lines: lines.map((l, i) => (i === cursor.row ? head + text + tail : l)), cursor: { row: cursor.row, col: col + text.length - 1 } };
  }
  const inserted = [head + register.text[0], ...register.text.slice(1, -1), register.text[register.text.length - 1] + tail];
  return { lines: [...lines.slice(0, cursor.row), ...inserted, ...lines.slice(cursor.row + 1)], cursor: { row: cursor.row, col } };
}

/** `J`: joins the line below onto this one, with a space. */
export function joinLines({ lines, cursor }: Buffer): Buffer {
  if (cursor.row >= lines.length - 1) return { lines, cursor };
  const left = lines[cursor.row].replace(/\s+$/, "");
  const right = lines[cursor.row + 1].replace(/^\s+/, "");
  const joined = right ? `${left} ${right}` : left;
  return {
    lines: [...lines.slice(0, cursor.row), joined, ...lines.slice(cursor.row + 2)],
    cursor: { row: cursor.row, col: left.length },
  };
}

// ── Insert mode ────────────────────────────────────────────────────────

export function insertText({ lines, cursor }: Buffer, text: string): Buffer {
  const line = lines[cursor.row];
  const nextLine = line.slice(0, cursor.col) + text + line.slice(cursor.col);
  return { lines: lines.map((l, i) => (i === cursor.row ? nextLine : l)), cursor: { row: cursor.row, col: cursor.col + text.length } };
}

export function splitLine({ lines, cursor }: Buffer): Buffer {
  const line = lines[cursor.row];
  return {
    lines: [...lines.slice(0, cursor.row), line.slice(0, cursor.col), line.slice(cursor.col), ...lines.slice(cursor.row + 1)],
    cursor: { row: cursor.row + 1, col: 0 },
  };
}

export function backspace({ lines, cursor }: Buffer): Buffer {
  if (cursor.col > 0) {
    const line = lines[cursor.row];
    const nextLine = line.slice(0, cursor.col - 1) + line.slice(cursor.col);
    return { lines: lines.map((l, i) => (i === cursor.row ? nextLine : l)), cursor: { row: cursor.row, col: cursor.col - 1 } };
  }
  if (cursor.row === 0) return { lines, cursor };
  const above = lines[cursor.row - 1];
  return {
    lines: [...lines.slice(0, cursor.row - 1), above + lines[cursor.row], ...lines.slice(cursor.row + 1)],
    cursor: { row: cursor.row - 1, col: above.length },
  };
}
