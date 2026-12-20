import { describe, expect, it } from "vitest";
import { withSearch } from "./saved-searches";
import { tradeUrl } from "./item/trade";

describe("saved searches", () => {
  const one = { id: "1", name: "Wand", query: { a: 1 } };

  it("adds the newest first and replaces the same name", () => {
    expect(withSearch([one], " Ring ", { b: 2 }, "2")).toEqual([{ id: "2", name: "Ring", query: { b: 2 } }, one]);
    expect(withSearch([one], "wand", { b: 2 }, "2")).toEqual([{ id: "2", name: "wand", query: { b: 2 } }]);
  });
  it("needs a name", () => {
    expect(withSearch([one], "   ", {}, "2")).toEqual([one]);
  });
  it("opens with the whole query in the address, whatever it holds", () => {
    const query = { query: { name: "Zerphi's Genesis & more? #1 100%", stats: [{ type: "not", filters: [] }] } };
    const url = new URL(tradeUrl(query, "Conquerors of Wraeclast"));
    expect(url.pathname).toBe("/trade2/search/poe2/Conquerors%20of%20Wraeclast");
    expect(JSON.parse(url.searchParams.get("q")!)).toEqual(query);
  });
});
