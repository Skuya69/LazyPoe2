// "Items I'm looking for" (Options → Claude and my build): a short list the user writes, fills from
// the Path of Building build they aim for, or pastes from Claude. Each item checked in game is
// compared with it. Everything stays on this computer; nothing is read from the game but the copy.
//
//   [Ring] 2                              an item type (or an item's name), and how many lines it needs
//   20% increased Spell Damage            a modifier as in the game, its number being the minimum
//   +25% to Fire Resistance
//   Tag: Critical                         any modifier with this tag

import { RESISTANCES, categoryOf, classKey, lineResistances, type Resistance } from "./trade";
import { STATS, emptySearch, findNames, setFilter, siteUrl } from "./advanced-trade";
import { classLabel } from "./french";
import type { ParsedItem } from "./parser";
import type { ModData } from "./possible-mods";

export interface WantedMod {
  /** As written. */
  text: string;
  min?: number;
  /** The modifier without its numbers; empty for a tag. */
  key: string;
  tag?: string;
  resistance?: Resistance;
}
export interface WantedItem {
  /** "Ring", an item's name, or "" for any item. */
  title: string;
  /** How many of the modifiers are enough. */
  need: number;
  mods: WantedMod[];
}

const NUMBER = /\d+(?:\.\d+)?/g;

/** "+20(15-25)% to Fire Resistance (rune)" and "Fire Resistance" → "fire resistance". */
export function modKey(line: string): string {
  return line
    .replace(/\([^)]*\)/g, "")
    .replace(/[+-]?(?:\d+(?:\.\d+)?|#)%?/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:to|increased) /, "");
}
/** The number a line is judged on: its first one, or the average of "Adds 5 to 9". */
export function modValue(line: string): number | undefined {
  const numbers = (line.replace(/\([^)]*\)/g, "").match(NUMBER) ?? []).map(Number);
  return /^adds \d/i.test(line.trim()) && numbers.length > 1 ? (numbers[0]! + numbers[1]!) / 2 : numbers[0];
}

const resistanceOf = (key: string) => RESISTANCES.find((r) => key === `${r} resistance`);

export function parseWanted(text: string): WantedItem[] {
  const items: (WantedItem & { asked?: number })[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "");
    if (!line || line.startsWith("```")) continue;
    const head = /^\[([^\]]*)\]\s*(\d+)?/.exec(line);
    if (head) {
      const title = head[1]!.trim();
      items.push({ title: /^any(?: item)?$/i.test(title) ? "" : title, need: 0, mods: [], asked: head[2] ? Number(head[2]) : undefined });
      continue;
    }
    if (!items.length) items.push({ title: "", need: 0, mods: [] });
    const tag = /^tag\s*:\s*(.+)$/i.exec(line)?.[1]?.trim();
    const key = tag ? "" : modKey(line);
    if (tag || key) items[items.length - 1]!.mods.push(tag ? { text: line, key, tag } : { text: line, key, min: modValue(line), resistance: resistanceOf(key) });
  }
  return items
    .map(({ asked, ...item }) => ({ ...item, need: Math.min(item.mods.length, Math.max(1, asked ?? item.mods.length)) }))
    .filter((item) => item.mods.length || (item.title && !categoryOf(item.title)));
}

export interface WantedCheck {
  mod: WantedMod;
  ok: boolean;
  /** What the item has; undefined: not at all. */
  value?: number;
}
export interface WantedMatch {
  item: WantedItem;
  checks: WantedCheck[];
  met: number;
  /** Enough of it: worth picking up. */
  wanted: boolean;
}

function isFor(wanted: WantedItem, item: ParsedItem): boolean {
  if (!wanted.title) return true;
  const title = wanted.title.toLowerCase();
  if (classKey(title) === classKey(item.itemClass)) return true;
  return [item.name, item.baseType].some((n) => n?.toLowerCase() === title);
}

function check(mod: WantedMod, item: ParsedItem, data: ModData): WantedCheck {
  if (mod.tag) {
    const n = item.mods.filter((m) => m.tags.some((tag) => tag.toLowerCase() === mod.tag!.toLowerCase())).length;
    return { mod, ok: n > 0 };
  }
  const lines = [...item.mods.flatMap((m) => m.lines), ...item.runes, ...item.enchants];
  const values = mod.resistance
    ? lines.flatMap((line) => lineResistances(line, data).filter((r) => r.resistance === mod.resistance).map((r) => r.value))
    : lines.filter((line) => modKey(line) === mod.key).map((line) => modValue(line) ?? 0);
  if (!values.length) return { mod, ok: false };
  const value = Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
  return { mod, ok: mod.min === undefined || value >= mod.min, value };
}

/** The wanted items this one can be, the best match first; those it has nothing of are left out. */
export function matchWanted(item: ParsedItem, wanted: WantedItem[], data: ModData): WantedMatch[] {
  return wanted
    .filter((w) => isFor(w, item))
    .map((w) => {
      const checks = w.mods.map((mod) => check(mod, item, data));
      const met = checks.filter((c) => c.ok).length;
      return { item: w, checks, met, wanted: met >= w.need };
    })
    .filter((m) => m.wanted || m.met > 0)
    .sort((a, b) => Number(b.wanted) - Number(a.wanted) || b.met / b.item.need - a.met / a.item.need);
}

/** The trade site's id of each modifier's text, as an ordinary (explicit) modifier. */
const STAT_IDS = new Map<string, string>();
for (const s of STATS) if (s.id.startsWith("explicit.") && !STAT_IDS.has(modKey(s.text))) STAT_IDS.set(modKey(s.text), s.id);

export const isKnownMod = (mod: WantedMod) => !!mod.tag || !!mod.resistance || STAT_IDS.has(mod.key);

/** The search of a wanted item on the trade site; undefined when nothing of it can be searched. Tags can't. */
export function wantedUrl(wanted: WantedItem, league: string): string | undefined {
  const search = emptySearch();
  const category = categoryOf(wanted.title);
  const name = wanted.title && !category ? findNames(wanted.title).found.find((n) => [n.name, n.type].some((x) => x.toLowerCase() === wanted.title.toLowerCase())) : undefined;
  if (category) setFilter(search, "type_filters", "category", { option: category });
  if (name) Object.assign(search, { name: name.name, type: name.type, disc: name.disc });
  const rows = wanted.mods.flatMap((mod) => {
    const id = mod.resistance ? `pseudo.pseudo_total_${mod.resistance}_resistance` : STAT_IDS.get(mod.key);
    return id ? [{ id, ...(mod.min !== undefined ? { min: mod.min } : {}) }] : [];
  });
  if (!rows.length && !name) return undefined;
  if (rows.length) {
    const need = Math.max(1, wanted.need - (wanted.mods.length - rows.length));
    search.stats = [need < rows.length ? { type: "count", min: need, rows } : { type: "and", rows }];
  }
  return siteUrl(search, league);
}

/** The list for the gear of an imported build (pob.ts): four fifths of each value, two thirds of the lines. */
export function wantedFromBuild(text: string, data: ModData): string {
  const gear = /^## Gear\n([\s\S]*?)(?=\n\n## |$(?![\s\S]))/m.exec(text)?.[1] ?? "";
  // Never 0: "+1 to Level of all Minion Skills" stays as it is.
  const lower = (n: string) => {
    const digits = n.includes(".") ? 10 : 1;
    return String(Math.max(Math.min(1, Number(n)), Math.floor(Number(n) * 0.8 * digits) / digits));
  };
  const blocks = gear.split(/^### /m).slice(1).flatMap((block) => {
    const [head = "", ...lines] = block.trim().split("\n");
    const [, slot, names, rarity] = /^(.+?): (.+?)(?: \[(\w+)\])?$/.exec(head) ?? [];
    if (!slot || !names || (rarity !== "rare" && rarity !== "unique")) return [];
    const [name = "", base = ""] = names.split(", ");
    if (rarity === "unique") return [`[${name}]`];
    const itemClass = data.bases[base]?.itemClass;
    const mods = lines.flatMap((l) => {
      const mod = l.replace(/^- /, "");
      if (/ \((?:rune|enchant|implicit)\)$/.test(mod)) return [];
      const written = mod.replace(/ \((?:fractured|desecrated|crafted|mutated)\)$/, "");
      const key = modKey(written);
      if (!resistanceOf(key) && !STAT_IDS.has(key)) return [];
      return [/^adds \d/i.test(written) ? written.replace(NUMBER, lower) : written.replace(/\d+(?:\.\d+)?/, lower)];
    });
    return mods.length ? [`[${itemClass ? classLabel(itemClass) : slot.replace(/ \d+$/, "")}] ${Math.ceil((mods.length * 2) / 3)}\n${mods.join("\n")}`] : [];
  });
  return blocks.join("\n\n");
}
