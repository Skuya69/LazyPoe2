import { describe, expect, it } from "vitest";
import modData from "../data/mod-data.json";
import gloves from "./fixtures/rare-gloves.txt?raw";
import uniqueBody from "./fixtures/unique-body.txt?raw";
import { parseItem } from "./parser";
import type { ModData } from "./possible-mods";
import { isKnownMod, matchWanted, modKey, modValue, parseWanted, wantedFromBuild, wantedUrl } from "./wanted";

const data = modData as unknown as ModData;
const item = parseItem(gloves)!;
const match = (list: string) => matchWanted(item, parseWanted(list), data);
const query = (url: string) => JSON.parse(new URL(url).searchParams.get("q")!).query;

describe("the list", () => {
  it("reads item types, how many lines are enough, minimums and tags", () => {
    const [ring, name] = parseWanted("```\n[Ring] 2\n- 20% increased Spell Damage\n+25% to Fire Resistance\nTag: Critical\n\n[Pale Sovereign's Demand]\n```");
    expect(ring).toMatchObject({ title: "Ring", need: 2 });
    expect(ring!.mods).toMatchObject([{ key: "spell damage", min: 20 }, { key: "fire resistance", min: 25, resistance: "fire" }, { tag: "Critical" }]);
    expect(name).toEqual({ title: "Pale Sovereign's Demand", need: 0, mods: [] });
  });
  it("needs every line unless told otherwise, and never more than there are", () => {
    expect(parseWanted("[Belt]\n+80 to maximum Life\n+30% to Cold Resistance")[0]!.need).toBe(2);
    expect(parseWanted("[Belt] 9\n+80 to maximum Life")[0]!.need).toBe(1);
  });
  it("ignores an empty list, and an item type without a modifier: every one would be wanted", () => {
    expect(parseWanted("")).toEqual([]);
    expect(parseWanted("[Gloves]\n[Rings]")).toEqual([]);
  });
  it("keeps apart modifiers whose texts look alike", () => {
    expect(modKey("15% increased Critical Spell Damage Bonus")).not.toBe(modKey("Spell Damage"));
    expect(modKey("Minions have +10% to Fire Resistance")).not.toBe(modKey("+10% to Fire Resistance"));
    expect(modKey("37(33-38)% increased Spell Damage (rune)")).toBe(modKey("Spell Damage"));
    expect([modValue("37(33-38)% increased X"), modValue("Adds 9(5-9) to 15(9-15) Fire Damage"), modValue("Spell Damage")]).toEqual([37, 12, undefined]);
  });
  it("tells the texts the trade site doesn't have", () => {
    expect(parseWanted("30% increased Spell Damage\n+5 to Coolness\nTag: Critical")[0]!.mods.map(isKnownMod)).toEqual([true, false, true]);
  });
});

describe("an item checked", () => {
  it("is wanted with enough of the lines", () => {
    const [m] = match("[Gloves] 2\n+30 to maximum Life\n+20% to Fire Resistance\n10% increased Attack Speed");
    expect(m).toMatchObject({ wanted: true, met: 2 });
    expect(m!.checks.map((c) => [c.ok, c.value])).toEqual([[true, 36], [true, 24], [false, undefined]]);
  });
  it("tells what is too low, and counts the runes' resistances", () => {
    expect(match("[Glove]\n+30 to maximum Life\n+30% to Fire Resistance")[0]).toMatchObject({ wanted: false, met: 1, checks: [{ ok: true }, { ok: false, value: 24 }] });
    expect(match("[Gloves]\n+18% to Lightning Resistance")[0]!.wanted).toBe(true);
  });
  it("finds a tag of the advanced copy", () => {
    expect(match("[Gloves]\nTag: Leech or so")).toEqual([]);
    expect(match("[Gloves]\nTag: physical")[0]!.wanted).toBe(true);
  });
  it("is compared with its own kind only, the best match first", () => {
    expect(match("[Ring]\n+30 to maximum Life")).toEqual([]);
    expect(match("[Gloves]\n+90 to maximum Life\n+20% to Fire Resistance\n\n[any]\n+20% to Fire Resistance").map((m) => m.item.title)).toEqual(["", "Gloves"]);
  });
  it("is found by its name", () => {
    const body = parseItem(uniqueBody)!;
    expect(matchWanted(body, parseWanted(`[${body.name}]`), data)[0]!.wanted).toBe(true);
    expect(matchWanted(item, parseWanted(`[${body.name}]`), data)).toEqual([]);
  });
});

describe("the trade site's search", () => {
  it("asks for the item type and at least that many of the modifiers", () => {
    const q = query(wantedUrl(parseWanted("[Ring] 1\n20% increased Spell Damage\n+25% to Fire Resistance")[0]!, "Standard")!);
    expect(q.filters.type_filters.filters.category).toEqual({ option: "accessory.ring" });
    expect(q.stats).toMatchObject([{ type: "count", value: { min: 1 }, filters: [{ id: "explicit.stat_2974417149", value: { min: 20 } }, { id: "pseudo.pseudo_total_fire_resistance", value: { min: 25 } }] }]);
  });
  it("leaves tags out, and has nothing for tags alone", () => {
    expect(query(wantedUrl(parseWanted("[Ring]\nSpell Damage\nTag: Critical")[0]!, "Standard")!).stats).toMatchObject([{ type: "and", filters: [{ id: "explicit.stat_2974417149" }] }]);
    expect(wantedUrl(parseWanted("[Ring]\nTag: Critical")[0]!, "Standard")).toBeUndefined();
  });
});

it("fills the list from the gear of an imported build", () => {
  const text = `Class: Witch, level 90

## Gear
### Helmet: Some Unique, Iron Crown [unique]
- +50 to maximum Life
### Ring 1: Doom Loop, Sapphire Ring [rare]
- Item Level: 80
- +30% to Cold Resistance (implicit)
- 30% increased Spell Damage
- +41% to Fire Resistance (fractured)
- +1 to Level of all Spell Skills
- Adds 10 to 20 Physical Damage to Attacks
- +12% to Chaos Resistance (rune)
### Flask 1: Flask of Things [magic]
- +50 to maximum Life

## Passive tree
nothing`;
  expect(wantedFromBuild(text, data)).toBe("[Some Unique]\n\n[Rings] 3\n24% increased Spell Damage\n+32% to Fire Resistance\n+1 to Level of all Spell Skills\nAdds 8 to 16 Physical Damage to Attacks");
  expect(wantedFromBuild("Class: Witch", data)).toBe("");
});
