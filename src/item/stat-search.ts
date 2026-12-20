// "Add modifier" in the price check: the trade site's modifiers found while typing. The list is
// bundled (scripts/build-trade-stats.mjs): typing sends no request.

import list from "../data/trade-stats.json";

export interface TradeStat {
  text: string;
  /** Every id the trade site lists this text under (a local and a global one…). */
  ids: string[];
  /** The trade site's kind: "Pseudo", "Explicit", "Augment"… */
  group: string;
}
interface Indexed extends TradeStat {
  words: string[];
  plain: string;
  /** The kind's place in the list: totals first, then explicit modifiers. */
  order: number;
}

/** Lowercase words and numbers, without signs nor punctuation. */
const wordsOf = (text: string) => text.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\d]+/gu) ?? [];

let index: Indexed[] | undefined;
const stats = () =>
  (index ??= list.groups.flatMap((group, order) =>
    group.stats.map(([text, ...ids]) => {
      const words = wordsOf(text);
      return { text, ids, group: group.label, order, words: [...words, ...wordsOf(group.label)], plain: words.join(" ") };
    }),
  ));

/** The modifiers with every word typed (or its beginning): the typed phrase first, then the shortest texts. */
export function searchStats(query: string, limit = 40): TradeStat[] {
  const typed = wordsOf(query);
  if (!typed.length) return [];
  const phrase = typed.join(" ");
  return stats()
    .filter((s) => typed.every((word) => s.words.some((w) => w.startsWith(word))))
    .map((s) => ({ s, rank: ` ${s.plain}`.includes(` ${phrase}`) ? 0 : 1 }))
    .sort((a, b) => a.rank - b.rank || a.s.words.length - b.s.words.length || a.s.order - b.s.order || a.s.text.localeCompare(b.s.text))
    .slice(0, limit)
    .map(({ s }) => ({ text: s.text, ids: s.ids, group: s.group }));
}
