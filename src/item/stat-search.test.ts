import { describe, expect, it } from "vitest";
import { searchStats } from "./stat-search";

describe("searchStats", () => {
  const texts = (q: string) => searchStats(q).map((s) => s.text);

  it("finds the exact phrase first while typing (\"all spell\")", () => {
    const found = searchStats("all spell");
    expect(found[0]).toMatchObject({ text: "# to Level of all Spell Skills", ids: ["explicit.stat_124131830"], group: "Explicit" });
    expect(texts("all spell sk")[0]).toBe("# to Level of all Spell Skills");
  });

  it("matches words in any order, from their beginning, whatever the case", () => {
    expect(texts("SPELL level all")).toContain("# to Level of all Spell Skills");
    expect(texts("fire res").some((t) => /Fire Resistance/.test(t))).toBe(true);
    // "ell" is inside "spell", not the start of a word.
    expect(texts("ell")).not.toContain("# to Level of all Spell Skills");
  });

  it("finds by kind too, and the site's totals", () => {
    expect(searchStats("pseudo total life")[0].ids[0]).toBe("pseudo.pseudo_total_life");
    expect(searchStats("fractured all spell skills")[0].ids[0]).toBe("fractured.stat_124131830");
  });

  it("gives nothing for nothing, and stops at the limit", () => {
    expect(searchStats("")).toEqual([]);
    expect(searchStats("   ")).toEqual([]);
    expect(searchStats("zzzzqq")).toEqual([]);
    expect(searchStats("increased", 7)).toHaveLength(7);
    // Symbols alone or special characters never throw.
    expect(() => searchStats("+#% (")).not.toThrow();
  });
});
