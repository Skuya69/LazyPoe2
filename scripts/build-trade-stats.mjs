// The trade site's modifier list, for the price check's "Add modifier" box: one compact entry per
// text, with every id it is listed under. Run after a game patch: npm run data:stats
import { writeFileSync } from "node:fs";

const URL = "https://www.pathofexile.com/api/trade2/data/stats";
const response = await fetch(URL, { headers: { "User-Agent": "LazyPoe2-fork data build (run by hand after a patch)" } });
if (!response.ok) throw new Error(`${URL}: HTTP ${response.status}`);
const { result } = await response.json();

const groups = result.map((group) => {
  /** Text → its ids: the same words can be several stats (a local and a global one…). */
  const byText = new Map();
  for (const { id, text } of group.entries) {
    const line = text.replace(/\s*\n\s*/g, " ").trim();
    byText.set(line, [...(byText.get(line) ?? []), id]);
  }
  return { id: group.id, label: group.label, stats: [...byText].map(([text, ids]) => [text, ...ids]) };
});
const count = groups.reduce((n, g) => n + g.stats.length, 0);
if (count < 1000) throw new Error(`Only ${count} modifiers: the list looks incomplete.`);

writeFileSync(new globalThis.URL("../src/data/trade-stats.json", import.meta.url), `${JSON.stringify({ generatedAt: new Date().toISOString(), groups })}\n`);
console.log(groups.map((g) => `${g.label}: ${g.stats.length}`).join(", "));
