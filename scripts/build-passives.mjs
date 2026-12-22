// The passive tree's names and effects, to tell them in an imported Path of Building build (which
// only holds node numbers). From Path of Building's own tree export (MIT licence). Run after a
// game patch, with the new tree's version: npm run data:passives 1_0
import { writeFileSync } from "node:fs";

const version = process.argv[2] ?? "1_0";
const URL = `https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/TreeData/${version}/tree.json`;
const response = await fetch(URL);
if (!response.ok) throw new Error(`${URL}: HTTP ${response.status}`);
const tree = await response.json();

/** "[Armour|Armour Rating]" → "Armour Rating", "[Armour]" → "Armour". */
const plain = (text) => text.replace(/\[(?:[^\]|]*\|)?([^\]|]*)\]/g, "$1").replace(/\s*\n\s*/g, " ").trim();
const stats = [];
const indexes = new Map();
const statIndex = (text) => {
  if (!indexes.has(text)) indexes.set(text, stats.push(text) - 1);
  return indexes.get(text);
};
const nodes = {};
for (const [id, node] of Object.entries(tree.nodes)) {
  const kind = node.isKeystone ? "k" : node.isNotable ? "n" : node.isJewelSocket ? "j" : node.isAttribute ? "a" : "s";
  const lines = (node.stats ?? []).map(plain).filter(Boolean).map(statIndex);
  if (kind === "s" && !lines.length) continue; // a class start, a decoration
  nodes[id] = [kind, plain(node.name ?? ""), node.ascendancyName ?? "", ...lines];
}
const count = Object.keys(nodes).length;
if (count < 3000) throw new Error(`Only ${count} passives: the tree looks incomplete.`);
writeFileSync(new globalThis.URL("../src/data/passives.json", import.meta.url), `${JSON.stringify({ version, stats, nodes })}\n`);
console.log(`${count} passives, ${stats.length} effects (tree ${version})`);
