// Builds lib/emoji/data.json, the emoji the chat knows, from emojibase-data:
// every emoji that has a Slack shortcode (Slack's names come from iamcal's
// emoji-data), in the standard order, with its picker group. Emoji newer than
// MAX_VERSION are left out: most phones and computers can't draw them yet,
// and Discord may not accept them as reactions.
//
//   npm run emoji:data
//
// Run it after upgrading emojibase-data. The full dataset is about 600 KB;
// this keeps what the chat needs, about 50 KB, loaded only when it's used.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const compact = require("emojibase-data/en/compact.json");
const versions = new Map(require("emojibase-data/en/data.json").map((entry) => [entry.hexcode, entry.version]));
// Unicode 15.0 (2022), in fonts from about 2023 on.
const MAX_VERSION = 15.0;
const shortcodes = require("emojibase-data/en/shortcodes/iamcal.json");
const { groups } = require("emojibase-data/en/messages.json");

// "component" holds skin tones and hair styles, which aren't emoji of their own.
const pickerGroups = groups.filter((group) => group.key !== "component").sort((a, b) => a.order - b.order);
const groupIndex = new Map(pickerGroups.map((group, index) => [group.order, index]));

const emoji = compact
  .filter((entry) => shortcodes[entry.hexcode] && groupIndex.has(entry.group) && versions.get(entry.hexcode) <= MAX_VERSION)
  .sort((a, b) => a.order - b.order)
  .map((entry) => [entry.unicode, groupIndex.get(entry.group), [shortcodes[entry.hexcode]].flat()]);

const { version } = JSON.parse(readFileSync(require.resolve("emojibase-data/package.json"), "utf8"));
const data = {
  source: `emojibase-data ${version}, iamcal (Slack) shortcodes, emoji up to Unicode ${MAX_VERSION.toFixed(1)}`,
  groups: pickerGroups.map((group) => group.message[0].toUpperCase() + group.message.slice(1)),
  // [emoji, group index, shortcodes]
  emoji,
};

const out = new URL("../lib/emoji/data.json", import.meta.url);
writeFileSync(out, JSON.stringify(data) + "\n");
console.log(`Wrote ${emoji.length} emoji to ${out.pathname}`);
