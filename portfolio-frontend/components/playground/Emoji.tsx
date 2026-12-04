"use client";

import { useEffect, useMemo, useState } from "react";

import { emojiData, type EmojiData, loadEmoji, searchEmoji } from "@/lib/emoji";

// The emoji pieces of the Messages window: the full reaction picker behind
// "…", and the suggestions shown while typing a :shortcode:.

type PickerProps = {
  /** The visitor's current reaction, shown as picked. */
  current?: string;
  onPick: (emoji: string) => void;
  onClose: () => void;
};

/** Every emoji by group, with a search by Slack shortcode. */
export function EmojiPicker({ current, onPick, onClose }: PickerProps) {
  const [data, setData] = useState<EmojiData | null>(emojiData);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!data) void loadEmoji().then(setData);
  }, [data]);

  const byGroup = useMemo(
    () => data?.groups.map((name, index) => ({ name, items: data.list.filter((item) => item.group === index) })) ?? [],
    [data],
  );
  const results = data && query.trim() ? searchEmoji(query, data, 64) : null;
  // A phone's keyboard would cover the picker, so the search field waits for a tap there.
  const [focusSearch] = useState(() => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches);

  const cell = (emoji: string, code: string) => (
    <button
      key={emoji}
      type="button"
      onClick={() => onPick(emoji)}
      aria-label={`:${code}:`}
      title={`:${code}:`}
      aria-pressed={emoji === current}
      className={`rounded-md p-0.5 text-xl leading-none hover:bg-white/10 ${emoji === current ? "bg-white/15" : ""}`}
    >
      {emoji}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-label="Pick a reaction"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
      className="w-[19rem] max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-card p-2 shadow-xl"
    >
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && results?.[0]) onPick(results[0].emoji);
        }}
        autoFocus={focusSearch}
        placeholder="Search, like heart or +1"
        aria-label="Search emoji"
        className="w-full rounded-md bg-white/[0.08] px-2.5 py-1 text-sm text-fg placeholder:text-faint outline-none focus:outline-2 focus:outline-accent/60"
      />
      <div className="mt-2 max-h-56 overflow-y-auto pr-1">
        {!data ? (
          <p className="p-2 text-xs text-faint">Loading…</p>
        ) : results ? (
          results.length ? (
            <div className="grid grid-cols-8 gap-0.5">{results.map((item) => cell(item.emoji, item.code))}</div>
          ) : (
            <p className="p-2 text-xs text-faint">No emoji called “{query.trim()}”.</p>
          )
        ) : (
          byGroup.map((group) => (
            <section key={group.name} aria-label={group.name} className="mb-2">
              <h3 className="sticky top-0 bg-card py-1 text-[11px] font-medium text-faint">{group.name}</h3>
              <div className="grid grid-cols-8 gap-0.5">{group.items.map((item) => cell(item.emoji, item.shortcodes[0]))}</div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

type SuggestionsProps = {
  suggestions: { emoji: string; code: string }[];
  active: number;
  onPick: (emoji: string) => void;
};

/** Emoji matching the :shortcode: being typed, shown above the field. */
export function EmojiSuggestions({ suggestions, active, onPick }: SuggestionsProps) {
  if (suggestions.length === 0) return null;
  return (
    <ul
      role="listbox"
      aria-label="Emoji"
      className="absolute bottom-full left-0 z-20 mb-1 w-64 overflow-hidden rounded-lg border border-line bg-card py-1 text-sm shadow-lg"
    >
      {suggestions.map((item, index) => (
        <li
          key={item.emoji}
          role="option"
          aria-selected={index === active}
          // Keeps the focus in the field.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(item.emoji)}
          className={`flex cursor-pointer items-center gap-2 px-2.5 py-1 ${index === active ? "bg-accent/25 text-fg" : "text-muted"}`}
        >
          <span className="text-base leading-none">{item.emoji}</span>
          <span className="font-mono text-xs">:{item.code}:</span>
        </li>
      ))}
      <li className="px-2.5 pt-1 text-[11px] text-faint">Tab or Enter to pick</li>
    </ul>
  );
}

/** A pencil, for "edit", in the style of the desktop's symbolic icons. */
export function PencilIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <path d="M11.3 1.3a1 1 0 0 1 1.4 0l2 2a1 1 0 0 1 0 1.4l-8.5 8.5a1 1 0 0 1-.45.26l-3.5 1a.5.5 0 0 1-.62-.62l1-3.5a1 1 0 0 1 .26-.45zm-.3 2.1L4.1 10.3l-.6 2.2 2.2-.6L12.6 5z" />
    </svg>
  );
}
