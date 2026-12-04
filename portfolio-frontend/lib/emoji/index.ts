// Emoji with Slack's shortcodes (:heart:, :+1:, :joy:), for the chat: the
// reaction picker, suggestions while typing, and turning shortcodes into
// emoji. The list is emojibase-data's, trimmed by scripts/build-emoji-data.mjs,
// and it loads only once a chat opens.

export type Emoji = {
  emoji: string;
  /** Index into EmojiData.groups. */
  group: number;
  /** Slack's names for it, without colons: ["+1", "thumbsup"]. */
  shortcodes: string[];
};

export type EmojiData = {
  groups: string[];
  list: Emoji[];
  /** Shortcode (lowercase, no colons) to emoji. */
  byCode: Map<string, string>;
};

/** The reactions offered first, before the full picker. */
export const QUICK_REACTIONS = ["❤️", "😂", "👍", "😮", "🙏"];

/** A shortcode as Slack writes them: letters, digits, _ + - and '. */
const SHORTCODE = "[a-z0-9_+'-]+";
const FINISHED_CODE = new RegExp(`:(${SHORTCODE}):`, "gi");
// A code being typed: a colon at the start or after a space, then 2+ characters.
const CODE_IN_PROGRESS = new RegExp(`(^|\\s):(${SHORTCODE.slice(0, -1)}{2,})$`, "i");

let loaded: EmojiData | null = null;
let loading: Promise<EmojiData> | null = null;

/** Loads the emoji list once; later calls get the same promise. */
export function loadEmoji(): Promise<EmojiData> {
  loading ??= import("./data.json").then(({ default: raw }) => {
    const list = (raw.emoji as [string, number, string[]][]).map(([emoji, group, shortcodes]) => ({ emoji, group, shortcodes }));
    const byCode = new Map<string, string>();
    for (const item of list) for (const code of item.shortcodes) byCode.set(code, item.emoji);
    loaded = { groups: raw.groups, list, byCode };
    return loaded;
  });
  return loading;
}

/** The emoji list if it has loaded, or null. */
export function emojiData(): EmojiData | null {
  return loaded;
}

/** Turns every known :shortcode: in the text into its emoji; unknown ones stay as they are. */
export function emojify(text: string, data: EmojiData | null = loaded): string {
  if (!data) return text;
  return text.replace(FINISHED_CODE, (match, code: string) => data.byCode.get(code.toLowerCase()) ?? match);
}

/**
 * Emoji whose shortcodes match the query, best first: an exact name, then
 * names that start with it, then names that contain it; shorter names first
 * within each, so "hear" offers :heart: before :heart_eyes:.
 */
export function searchEmoji(query: string, data: EmojiData, limit = 8): { emoji: string; code: string }[] {
  const q = query.toLowerCase().replace(/^:|:$/g, "");
  if (!q) return [];
  const ranked: { emoji: string; code: string; rank: number; order: number }[] = [];
  data.list.forEach((item, order) => {
    let best: { code: string; rank: number } | null = null;
    for (const code of item.shortcodes) {
      const rank = code === q ? 0 : code.startsWith(q) ? 1 : code.includes(q) ? 2 : 3;
      if (rank < 3 && (!best || rank < best.rank)) best = { code, rank };
    }
    if (best) ranked.push({ emoji: item.emoji, ...best, order });
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.code.length - b.code.length || a.order - b.order)
    .slice(0, limit)
    .map(({ emoji, code }) => ({ emoji, code }));
}

/** The emoji for ":fire:", "fire" or "🔥" itself, or null if it isn't one the chat knows. */
export function findEmoji(text: string, data: EmojiData | null = loaded): string | null {
  if (!data) return null;
  const trimmed = text.trim();
  const byCode = data.byCode.get(trimmed.replace(/^:|:$/g, "").toLowerCase());
  if (byCode) return byCode;
  return data.list.some((item) => item.emoji === trimmed) ? trimmed : null;
}

/** The shortcode being typed just before the caret, such as "hea" in "I :hea", or null. */
export function codeAtCaret(text: string, caret: number): { start: number; query: string } | null {
  const match = CODE_IN_PROGRESS.exec(text.slice(0, caret));
  if (!match) return null;
  return { start: caret - match[2].length - 1, query: match[2] };
}

/** A :shortcode: that was just finished at the caret, as its start and emoji, or null. */
export function finishedCodeAtCaret(text: string, caret: number, data: EmojiData | null = loaded) {
  if (!data) return null;
  const match = new RegExp(`:(${SHORTCODE}):$`, "i").exec(text.slice(0, caret));
  const emoji = match && data.byCode.get(match[1].toLowerCase());
  return emoji ? { start: caret - match[0].length, emoji } : null;
}
