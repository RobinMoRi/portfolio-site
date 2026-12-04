"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

import { codeAtCaret, emojiData, type EmojiData, finishedCodeAtCaret, loadEmoji, searchEmoji } from ".";

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * Slack's shortcodes in a text field: typing ":hea" offers matching emoji,
 * and a finished ":heart:" turns into ❤️ right away. Pass setValue for a
 * field whose value React controls; without it, the hook changes the field
 * itself. Call `onChange` after every change to the field, and `onKeyDown`
 * before the field's own key handling.
 */
export function useShortcodes(ref: RefObject<Field | null>, setValue?: (value: string) => void, limit = 6) {
  const [data, setData] = useState<EmojiData | null>(emojiData);
  const [query, setQuery] = useState<{ start: number; end: number; text: string } | null>(null);
  const [active, setActive] = useState(0);
  // Where the caret goes once React has put a replaced value in the field.
  const caretAfter = useRef<number | null>(null);

  // Before the next key press, so fast typing continues after the emoji.
  useLayoutEffect(() => {
    if (caretAfter.current === null) return;
    ref.current?.setSelectionRange(caretAfter.current, caretAfter.current);
    caretAfter.current = null;
  });

  useEffect(() => {
    if (!data) void loadEmoji().then(setData);
  }, [data]);

  const suggestions = data && query ? searchEmoji(query.text, data, limit) : [];

  function replace(start: number, end: number, insert: string) {
    const field = ref.current;
    if (!field) return;
    const next = field.value.slice(0, start) + insert + field.value.slice(end);
    const caret = start + insert.length;
    setQuery(null);
    if (setValue) {
      setValue(next);
      caretAfter.current = caret;
    } else {
      field.value = next;
      field.setSelectionRange(caret, caret);
    }
  }

  function onChange() {
    const field = ref.current;
    if (!field) return;
    const caret = field.selectionStart ?? field.value.length;
    const finished = finishedCodeAtCaret(field.value, caret, data);
    if (finished) return replace(finished.start, caret, finished.emoji);
    const found = codeAtCaret(field.value, caret);
    setQuery(found && { start: found.start, end: caret, text: found.query });
    setActive(0);
  }

  function pick(emoji: string) {
    if (query) replace(query.start, query.end, emoji);
  }

  /** Moves through the suggestions and picks one; returns true if it used the key. */
  function onKeyDown(event: React.KeyboardEvent): boolean {
    if (suggestions.length === 0) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + suggestions.length) % suggestions.length);
      return true;
    }
    if (event.key === "Tab" || event.key === "Enter") {
      event.preventDefault();
      pick(suggestions[Math.min(active, suggestions.length - 1)].emoji);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setQuery(null);
      return true;
    }
    return false;
  }

  return { suggestions, active: Math.min(active, Math.max(suggestions.length - 1, 0)), pick, onChange, onKeyDown, close: () => setQuery(null) };
}
