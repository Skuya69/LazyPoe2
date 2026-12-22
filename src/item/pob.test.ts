import { describe, expect, it } from "vitest";
import passives from "../data/passives.json";
import { claudeConnection } from "../claude";
import { decodeBuild, describeBuild, readBuild, type Passives } from "./pob";

const data = passives as Passives;
const idOf = (name: string) => Object.entries(data.nodes).find(([, n]) => n[1] === name)![0];
const small = Object.entries(data.nodes)
  .filter(([, n]) => n[0] === "s" && !n[2] && n.length === 4 && data.stats[n[3] as number] === "10% increased Attack Damage")
  .map(([id]) => id);

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
	<Build targetVersion="0_1" level="91" className="Ranger" ascendClassName="Deadeye" mainSocketGroup="2">
		<PlayerStat stat="CombinedDPS" value="123456.789"/>
		<PlayerStat stat="BleedDPS" value="0"/>
		<PlayerStat stat="CritMultiplier" value="2.5"/>
		<PlayerStat stat="FireResist" value="75"/><PlayerStat stat="FireResistOverCap" value="12"/>
		<PlayerStat stat="ChaosResist" value="-20"/>
		<PlayerStat stat="Str" value="50"/><PlayerStat stat="ReqStr" value="60"/>
	</Build>
	<Config activeConfigSet="2">
		<ConfigSet id="1"><Input name="conditionEnemyFrozen" boolean="true"/></ConfigSet>
		<ConfigSet id="2"><Input name="conditionEnemyShocked" boolean="true"/><Input name="conditionLowLife" boolean="false"/><Input name="questAct 1" string="x"/></ConfigSet>
	</Config>
	<Skills activeSkillSet="1">
		<SkillSet id="1">
			<Skill enabled="false"><Gem nameSpec="Barrage" level="9" enabled="true"/></Skill>
			<Skill enabled="true" label="^1Boss"><Gem nameSpec="Lightning Arrow" level="19" quality="20" enabled="true"/><Gem nameSpec="Martial Tempo" level="1" enabled="true"/><Gem nameSpec="Pierce" level="1" enabled="false"/></Skill>
		</SkillSet>
	</Skills>
	<Items activeItemSet="1">
		<Item id="1">
			Rarity: RARE
Storm &amp; Song
Gemini Bow
Unique ID: abc
Item Level: 80
Quality: 0
Implicits: 1
+1 to something
{crafted}{range:0.5}(10-20)% increased Attack Speed
{enchant}{rune}+9 to Dexterity
			<ModRange id="1" range="0.5"/>
		</Item>
		<Item id="2" variant="2">
			Rarity: UNIQUE
Some Ring
Gold Ring
Variant: Old
Variant: Current
Selected Variant: 1
Implicits: 0
{variant:1}Old line
{variant:2}Current line
		</Item>
		<Item id="3">
			Rarity: RARE
In the stash
Iron Ring
		</Item>
		<ItemSet id="1"><Slot name="Ring 1" itemId="2"/><Slot name="Weapon 1" itemId="1"/><Slot name="Ring 2" itemId="0"/></ItemSet>
	</Items>
	<Tree activeSpec="1">
		<Spec treeVersion="1_0" nodes="${[idOf("Killer Instinct"), idOf("Unwavering Stance"), ...small.slice(0, 3), "99999999"].join()}"><WeaponSet1 nodes="${small[0]}"/><Sockets/></Spec>
	</Tree>
	<Notes>^xFF0000Swap rings for bosses</Notes>
</PathOfBuilding2>`;

/** As Path of Building writes it: zlib, then base64 with - and _. */
async function encode(xml: string) {
  const bytes = new Uint8Array(await new Response(new Blob([xml]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}

describe("Path of Building import", () => {
  it("reads a code, even cut into lines, and a saved build", async () => {
    const code = await encode(XML);
    expect(await decodeBuild(code)).toBe(XML);
    expect(await decodeBuild(`\uFEFF ${code.replace(/(.{60})/g, "$1\r\n")}\n`)).toBe(XML);
    expect(await decodeBuild(XML)).toBe(XML);
    expect((await readBuild(code)).title).toBe("Deadeye, level 91");
  });

  it("says what is wrong", async () => {
    const code = await encode(XML);
    await expect(decodeBuild("  ")).rejects.toThrow("Paste");
    await expect(decodeBuild("https://pobb.in/abc")).rejects.toThrow("link");
    await expect(decodeBuild("hello there")).rejects.toThrow("complete");
    await expect(decodeBuild(code.slice(0, code.length / 2))).rejects.toThrow("complete");
    await expect(decodeBuild(await encode("<PathOfBuilding><Build/></PathOfBuilding>"))).rejects.toThrow("first Path of Exile");
    await expect(decodeBuild(await encode("<html></html>"))).rejects.toThrow("isn't a Path of Building build");
  });

  const { text } = describeBuild(XML, data);

  it("tells the numbers, and what they suppose", () => {
    expect(text).toContain("Class: Ranger (Deadeye), level 91");
    expect(text).toContain("Combined DPS (main skill): 123457");
    expect(text).toContain("Crit multiplier: x2.5");
    expect(text).toContain("Fire resistance: 75% (12% over the cap)");
    expect(text).toContain("Chaos resistance: -20%");
    expect(text).toContain("Strength: 50 (60 required)");
    expect(text).not.toContain("Bleed");
    expect(text).toContain("condition Enemy Shocked");
    expect(text).not.toMatch(/condition Enemy Frozen|condition Low Life|quest/);
  });

  it("tells the skills in use", () => {
    expect(text).toContain('- Lightning Arrow (level 19, 20% quality) + Martial Tempo — "Boss" [main skill]');
    expect(text).not.toMatch(/Barrage|Pierce/);
  });

  it("tells the gear worn, weapon first", () => {
    expect(text).toContain("### Weapon 1: Storm & Song, Gemini Bow [rare]\n- Item Level: 80\n- +1 to something (implicit)\n- 15% increased Attack Speed (crafted)\n- +9 to Dexterity (rune)\n### Ring 1");
    expect(text).toContain("Current line");
    expect(text).not.toMatch(/Old line|In the stash|Unique ID|Ring 2/);
  });

  it("tells the passives by name, and the notes", () => {
    expect(text).toMatch(/### Keystones\n- Unwavering Stance: Cannot be Light Stunned/);
    expect(text).toMatch(/### Notables\n- Killer Instinct: \d+% increased Attack Damage/);
    expect(text).toContain("- 2x 10% increased Attack Damage\n- 1x 10% increased Attack Damage [weapon set 1 only]");
    expect(text).toContain("6 passives allocated");
    expect(text).toContain("1 of them are not in this version's tree");
    expect(text).toContain("Swap rings for bosses");
    expect(text).not.toContain("^");
  });

  it("has no leftover markup in the passives", () => {
    expect(data.stats.filter((s) => /[[\]|<>{}]/.test(s))).toEqual([]);
  });
});

it("gives the Claude app a path it can read", () => {
  const program = String.raw`C:\Users\a b\LazyPoe2\lazy-poe2.exe`;
  expect(JSON.parse(claudeConnection(program))).toEqual({ mcpServers: { lazypoe2: { command: program, args: ["--mcp"] } } });
});
