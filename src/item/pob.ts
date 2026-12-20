// A Path of Building export code (PoB: Import/Export Build → Generate → Copy), read into a plain
// text anyone can read: the character, PoB's own numbers, the gear, the skills and the passives.
// The code is the build's XML, compressed (zlib) then in base64. Nothing is sent anywhere.

/** Node number → kind (k keystone, n notable, j jewel socket, a attribute, s small), name, ascendancy, indexes in `stats`. */
export interface Passives {
  version: string;
  stats: string[];
  nodes: Record<string, (string | number)[]>;
}

export interface BuildText {
  /** "Martial Artist, level 56". */
  title: string;
  text: string;
}

interface Xml {
  tag: string;
  attrs: Record<string, string>;
  children: Xml[];
  /** Its own text, without its children's. */
  text: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    const code = hex ? parseInt(hex, 16) : dec ? Number(dec) : null;
    if (code !== null) return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    return ENTITIES[name] ?? all;
  });

function parseXml(source: string): Xml {
  const root: Xml = { tag: "", attrs: {}, children: [], text: "" };
  const open = [root];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const [, closing, tag, attrs, alone, text] of source.matchAll(token)) {
    const parent = open[open.length - 1];
    if (text !== undefined) parent.text += unescape(text);
    else if (closing) {
      if (open.length > 1 && parent.tag === tag) open.pop();
    } else if (tag) {
      const node: Xml = { tag, attrs: {}, children: [], text: "" };
      for (const [, name, a, b] of attrs.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[name] = unescape(a ?? b);
      parent.children.push(node);
      if (!alone) open.push(node);
    }
  }
  return root;
}

const all = (node: Xml | undefined, tag: string) => node?.children.filter((c) => c.tag === tag) ?? [];
const one = (node: Xml | undefined, tag: string) => node?.children.find((c) => c.tag === tag);
/** The one in use among the sets PoB keeps (items, skills, config): by its id, else the first. */
const active = (node: Xml | undefined, tag: string, id: string | undefined) => all(node, tag).find((c) => c.attrs.id === id) ?? one(node, tag);
/** PoB's colour codes ("^7", "^xFF0000") in names and notes. */
const uncoloured = (s: string) => s.replace(/\^(?:x[0-9a-f]{6}|\d)/gi, "");

/** The build's XML, from an export code or a build saved by PoB. */
export async function decodeBuild(input: string): Promise<string> {
  const text = input.replace(/^\uFEFF/, "").trim();
  if (!text) throw new Error("Paste a Path of Building code first.");
  let xml = text;
  if (!text.startsWith("<")) {
    if (/^https?:\/\//i.test(text)) throw new Error("This is a link. In Path of Building, use Import/Export Build → Generate, then Copy, and paste the long code.");
    try {
      const bytes = Uint8Array.from(atob(text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      xml = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"))).text();
    } catch {
      throw new Error("This isn't a complete Path of Building code. Copy it again with Import/Export Build → Generate → Copy.");
    }
  }
  if (/<PathOfBuilding>/.test(xml)) throw new Error("This build is from Path of Building for the first Path of Exile.");
  if (!/<PathOfBuilding2[\s>]/.test(xml)) throw new Error("This isn't a Path of Building build.");
  return xml;
}

/** PoB's numbers worth telling, in this order; the others are details of its calculations. */
const STATS: [stat: string, label: string, unit?: string][] = [
  ["FullDPS", "Full DPS"], ["CombinedDPS", "Combined DPS (main skill)"], ["TotalDPS", "Hit DPS (main skill)"], ["AverageDamage", "Average damage"],
  ["TotalDotDPS", "Damage over time DPS"], ["BleedDPS", "Bleed DPS"], ["IgniteDPS", "Ignite DPS"], ["PoisonDPS", "Poison DPS"],
  ["Speed", "Attack or cast rate", "/s"], ["Cooldown", "Cooldown", " s"], ["PreEffectiveCritChance", "Crit chance", "%"], ["CritMultiplier", "Crit multiplier", "x"], ["HitChance", "Hit chance", "%"],
  ["ManaCost", "Mana cost"], ["Life", "Life"], ["EnergyShield", "Energy shield"], ["Mana", "Mana"], ["ManaUnreserved", "Unreserved mana"], ["Ward", "Runic ward"],
  ["Spirit", "Spirit"], ["SpiritUnreserved", "Unreserved spirit"], ["LifeRegenRecovery", "Life recovery", "/s"], ["ManaRegenRecovery", "Mana recovery", "/s"], ["EnergyShieldRegenRecovery", "Energy shield recovery", "/s"],
  ["Armour", "Armour"], ["Evasion", "Evasion"], ["EvadeChance", "Evade chance", "%"], ["MeleeEvadeChance", "Melee evade chance", "%"], ["ProjectileEvadeChance", "Projectile evade chance", "%"], ["DeflectChance", "Deflect chance", "%"],
  ["PhysicalDamageReduction", "Physical damage reduction", "%"], ["EffectiveBlockChance", "Block chance", "%"], ["EffectiveMovementSpeedMod", "Movement speed", "x"],
  ["TotalEHP", "Effective hit pool"], ["PhysicalMaximumHitTaken", "Largest physical hit survived"], ["FireMaximumHitTaken", "Largest fire hit survived"], ["ColdMaximumHitTaken", "Largest cold hit survived"],
  ["LightningMaximumHitTaken", "Largest lightning hit survived"], ["ChaosMaximumHitTaken", "Largest chaos hit survived"],
];
const number = (value: string) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return String(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 100) / 100);
};
const withUnit = (value: string, unit = "") => (unit === "x" ? `x${number(value)}` : `${number(value)}${unit}`);

function statLines(build: Xml | undefined): string[] {
  const values = new Map(all(build, "PlayerStat").map((s) => [s.attrs.stat, s.attrs.value]));
  const out = STATS.filter(([stat]) => Number(values.get(stat) ?? 0) !== 0).map(([stat, label, unit]) => `${label}: ${withUnit(values.get(stat)!, unit)}`);
  // Told even at 0 or below: what a build lacks matters as much as what it has.
  for (const type of ["Fire", "Cold", "Lightning", "Chaos"]) {
    const value = values.get(`${type}Resist`);
    if (value === undefined) continue;
    const over = Number(values.get(`${type}ResistOverCap`) ?? 0);
    const missing = Number(values.get(`Missing${type}Resist`) ?? 0);
    out.push(`${type} resistance: ${number(value)}%${over > 0 ? ` (${number(String(over))}% over the cap)` : missing > 0 ? ` (${number(String(missing))}% below the cap)` : ""}`);
  }
  for (const [stat, label] of [["Str", "Strength"], ["Dex", "Dexterity"], ["Int", "Intelligence"]]) {
    const value = values.get(stat);
    if (value !== undefined) out.push(`${label}: ${number(value)} (${number(values.get(`Req${stat}`) ?? "0")} required)`);
  }
  for (const skill of all(build, "FullDPSSkill")) out.push(`DPS of ${skill.attrs.stat}${skill.attrs.skillPart ? ` (${skill.attrs.skillPart})` : ""}: ${number(skill.attrs.value)}`);
  for (const minion of all(build, "MinionStat")) if (minion.attrs.stat === "TotalDPS" || minion.attrs.stat === "Life") out.push(`Minion ${minion.attrs.stat === "Life" ? "life" : "hit DPS"}: ${number(minion.attrs.value)}`);
  return out;
}

/** Lines of an item PoB keeps for itself. */
const ITEM_DETAILS = /^(?:Unique ID|LevelReq|Implicits|Variant|Selected Variant|Selected Alt Variant.*|Has Alt Variant.*|Variant Group.*|League|Source|Crafted|Prefix|Suffix|Sockets|Quality: 0$|Item Level: 0$|Talisman Tier|Requires Class)(?::|$)/;
const MOD_KINDS = ["rune", "fractured", "desecrated", "crafted", "mutated", "enchant"];

/** "(10-20)% increased" with PoB's roll (0 to 1) → "15% increased". */
const rolled = (line: string, roll: number) =>
  line.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (_, min, max) => {
    const value = Number(min) + (Number(max) - Number(min)) * roll;
    return String(/\./.test(min + max) ? Math.round(value * 100) / 100 : Math.round(value));
  });

function itemLines(item: Xml): string[] {
  const lines = item.text.split("\n").map((l) => l.trim()).filter(Boolean);
  const selected = item.attrs.variant ?? /^Selected Variant: (\d+)/m.exec(lines.join("\n"))?.[1];
  const rarity = /^Rarity: (\w+)/.exec(lines[0] ?? "")?.[1].toLowerCase();
  const out: string[] = [];
  const implicitsAt = lines.findIndex((l) => l.startsWith("Implicits:"));
  const implicits = Number(lines[implicitsAt]?.slice(10) ?? 0);
  lines.slice(rarity ? 1 : 0).forEach((line, i) => {
    const at = i + (rarity ? 1 : 0);
    if (/^Quality: 0$|^Item Level: 0$/.test(line) || ITEM_DETAILS.test(line)) return;
    const [, marks, body] = /^((?:\{[^}]*\})*)(.*)$/.exec(line)!;
    const variants = /\{variant:([\d,]+)\}/.exec(marks)?.[1].split(",");
    if (!body || (variants && selected && !variants.includes(selected))) return;
    const kind = MOD_KINDS.find((k) => marks.includes(`{${k}}`)) ?? (implicitsAt >= 0 && at > implicitsAt && at <= implicitsAt + implicits ? "implicit" : "");
    out.push(uncoloured(rolled(body, Number(/\{range:([\d.]+)\}/.exec(marks)?.[1] ?? 0.5))) + (kind ? ` (${kind})` : ""));
  });
  // A rare's name then its base; the others have their base in the name.
  const names = rarity === "rare" || rarity === "unique" ? 2 : 1;
  return [`${out.slice(0, names).join(", ")}${rarity ? ` [${rarity}]` : ""}`, ...out.slice(names)];
}

function gearText(root: Xml, spec: Xml | undefined): string {
  const items = one(root, "Items");
  const byId = new Map(all(items, "Item").map((i) => [i.attrs.id, i]));
  const set = active(items, "ItemSet", items?.attrs.activeItemSet);
  const worn = all(set, "Slot").map((s) => [s.attrs.name, s.attrs.itemId]);
  const jewels = all(one(spec, "Sockets"), "Socket").map((s, i) => [`Jewel ${i + 1}`, s.attrs.itemId]);
  const order = ["Weapon", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring", "Belt", "Flask", "Charm", "Jewel"];
  const place = (name: string) => order.findIndex((o) => name.startsWith(o)) + (order.some((o) => name.startsWith(o)) ? 0 : 99);
  return [...worn, ...jewels]
    .filter(([, id]) => byId.has(id))
    .sort(([a], [b]) => place(a) - place(b) || a.localeCompare(b))
    .map(([slot, id]) => {
      const [name, ...rest] = itemLines(byId.get(id)!);
      return [`### ${slot}: ${name}`, ...rest.map((l) => `- ${l}`)].join("\n");
    })
    .join("\n");
}

function skillsText(root: Xml): string {
  const skills = one(root, "Skills");
  const main = Number(one(root, "Build")?.attrs.mainSocketGroup ?? 0);
  return all(active(skills, "SkillSet", skills?.attrs.activeSkillSet), "Skill")
    .map((group, i) => ({ group, main: i + 1 === main }))
    .filter(({ group }) => group.attrs.enabled !== "false" && group.attrs.removed !== "true")
    .map(({ group, main }) => {
      const gems = all(group, "Gem").filter((g) => g.attrs.enabled !== "false" && g.attrs.nameSpec);
      if (!gems.length) return "";
      const level = (g: Xml) => [Number(g.attrs.level) > 1 && `level ${g.attrs.level}`, Number(g.attrs.quality) > 0 && `${g.attrs.quality}% quality`].filter(Boolean).join(", ");
      const label = uncoloured(group.attrs.label ?? "").trim();
      return `- ${gems.map((g) => g.attrs.nameSpec + (level(g) ? ` (${level(g)})` : "")).join(" + ")}${label ? ` — "${label}"` : ""}${main ? " [main skill]" : ""}`;
    })
    .filter(Boolean)
    .join("\n");
}

function passivesText(spec: Xml | undefined, passives: Passives): string {
  const ids = [...new Set((spec?.attrs.nodes ?? "").split(",").filter(Boolean))];
  if (!ids.length) return "";
  const inSet = new Map<string, number>();
  for (const n of [1, 2]) for (const id of (one(spec, `WeaponSet${n}`)?.attrs.nodes ?? "").split(",")) inSet.set(id, n);
  const groups: Record<"k" | "n" | "asc", string[]> = { k: [], n: [], asc: [] };
  const small = new Map<string, number>();
  let attributes = 0;
  let sockets = 0;
  let unknown = 0;
  for (const id of ids) {
    const node = passives.nodes[id];
    if (!node) {
      unknown++;
      continue;
    }
    const [kind, name, ascendancy, ...indexes] = node;
    const stats = indexes.map((i) => passives.stats[i as number]);
    const where = inSet.has(id) ? ` [weapon set ${inSet.get(id)} only]` : "";
    if (ascendancy) groups.asc.push(`- ${name}: ${stats.join("; ")}${where}`);
    else if (kind === "k" || kind === "n") groups[kind].push(`- ${name}: ${stats.join("; ")}${where}`);
    else if (kind === "a") attributes++;
    else if (kind === "j") sockets++;
    else for (const s of stats) small.set(s + where, (small.get(s + where) ?? 0) + 1);
  }
  const part = (title: string, lines: string[]) => (lines.length ? `### ${title}\n${lines.join("\n")}` : "");
  const version = spec?.attrs.treeVersion;
  const total = `${ids.length} passives allocated, ascendancy included${sockets ? `, ${sockets} jewel sockets` : ""}${attributes ? `, ${attributes} attribute passives` : ""}.`;
  const old = version && version !== passives.version ? ` The build was made on the tree of version ${version.replace("_", ".")}; names and effects here are those of ${passives.version.replace("_", ".")}, so some may have changed.` : "";
  const lost = unknown ? ` ${unknown} of them are not in this version's tree, or have no effect of their own.` : "";
  return [
    total + old + lost,
    part("Ascendancy", groups.asc),
    part("Keystones", groups.k),
    part("Notables", groups.n),
    part("Small passives", [...small].sort((a, b) => b[1] - a[1]).map(([s, n]) => `- ${n}x ${s}`)),
  ]
    .filter(Boolean)
    .join("\n");
}

/** What PoB supposes in its numbers ("enemy is shocked"…): a DPS means nothing without it. */
function configText(root: Xml): string {
  const config = one(root, "Config");
  const inputs = all(active(config, "ConfigSet", config?.attrs.activeConfigSet) ?? config, "Input");
  return inputs
    .filter(({ attrs }) => !attrs.name?.startsWith("quest") && attrs.boolean !== "false" && (attrs.boolean || attrs.string || attrs.number))
    .map(({ attrs }) => `- ${attrs.name.replace(/([a-z\d])([A-Z])/g, "$1 $2")}${attrs.boolean ? "" : `: ${(attrs.string ?? attrs.number).trim().replace(/\s*\n\s*/g, "; ")}`}`)
    .join("\n");
}

/** Longest text kept: a normal build takes 5 000 to 15 000 characters. */
const MAX_TEXT = 60_000;

export function describeBuild(xml: string, passives: Passives): BuildText {
  const root = one(parseXml(xml), "PathOfBuilding2");
  const build = one(root, "Build");
  if (!root || !build) throw new Error("This isn't a Path of Building build.");
  const tree = one(root, "Tree");
  const spec = all(tree, "Spec")[Number(tree?.attrs.activeSpec ?? 1) - 1] ?? one(tree, "Spec");
  const { className = "", ascendClassName = "", level = "?" } = build.attrs;
  const ascendancy = ascendClassName && ascendClassName !== "None" ? ascendClassName : "";
  const section = (title: string, body: string) => (body ? `## ${title}\n${body}` : "");
  const text = [
    `Class: ${className}${ascendancy ? ` (${ascendancy})` : ""}, level ${level}`,
    section("Numbers calculated by Path of Building", statLines(build).map((l) => `- ${l}`).join("\n")),
    section("What these numbers suppose (Path of Building's configuration)", configText(root)),
    section("Skills", skillsText(root)),
    section("Gear", gearText(root, spec)),
    section("Passive tree", passivesText(spec, passives)),
    section("Notes written in Path of Building", uncoloured(one(root, "Notes")?.text ?? "").trim()),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { title: `${ascendancy || className}, level ${level}`, text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n(cut here: too long)` : text };
}

/** Reads a code (or a saved build's XML) into its text. */
export async function readBuild(input: string): Promise<BuildText> {
  const xml = await decodeBuild(input);
  // 300 KB, only needed here: loaded when a build is read.
  const { default: passives } = await import("../data/passives.json");
  return describeBuild(xml, passives as Passives);
}
