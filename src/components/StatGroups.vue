<script setup lang="ts">
// Modifiers added by hand to the price check, in the trade site's groups: And (all of them),
// Not (none of them), Count (at least some of them).
import { nextTick } from "vue";
import StatPicker from "./StatPicker.vue";
import { numberIn, type GroupType, type PickedStat, type StatGroup } from "../item/trade";
import type { TradeStat } from "../item/stat-search";
import { t } from "../i18n";

const groups = defineModel<StatGroup[]>({ required: true });
const emit = defineEmits<{ layout: [] }>();
const TYPES: { id: GroupType; label: string; help: string }[] = [
  { id: "and", label: "And", help: "Items with all of these modifiers" },
  { id: "not", label: "Not", help: "Items with none of these modifiers" },
  { id: "count", label: "Count", help: "Items with at least this many of these modifiers" },
];

function save(next: StatGroup[]) {
  groups.value = next;
  nextTick(() => emit("layout"));
}
const change = (index: number, part: Partial<StatGroup>) => save(groups.value.map((g, i) => (i === index ? { ...g, ...part } : g)));
const add = (type: GroupType) => save([...groups.value, { type, stats: [], ...(type === "count" ? { min: 1 } : {}) }]);
const remove = (index: number) => save(groups.value.filter((_, i) => i !== index));

function pick(index: number, stat: TradeStat) {
  const group = groups.value[index];
  if (group.stats.some((s) => s.ids[0] === stat.ids[0])) return;
  change(index, { stats: [...group.stats, stat] });
}
const setStat = (index: number, at: number, part: Partial<PickedStat>) =>
  change(index, { stats: groups.value[index].stats.map((s, i) => (i === at ? { ...s, ...part } : s)) });
const value = (e: Event) => numberIn((e.target as HTMLInputElement).value);
</script>

<template>
  <div class="groups">
    <div v-for="(g, i) in groups" :key="i" class="stat-group" :class="g.type">
      <div class="group-head">
        <select
          :value="g.type"
          :title="t(TYPES.find((x) => x.id === g.type)!.help)"
          :aria-label="t('Group type')"
          @change="change(i, { type: ($event.target as HTMLSelectElement).value as GroupType })"
        >
          <option v-for="x in TYPES" :key="x.id" :value="x.id">{{ t(x.label) }}</option>
        </select>
        <label v-if="g.type === 'count'" class="at-least">
          {{ t("at least") }}
          <input class="num" type="number" min="1" :max="Math.max(1, g.stats.length)" :value="g.min ?? 1" @change="change(i, { min: value($event) })" />
          {{ t("of {n}", { n: g.stats.length }) }}
        </label>
        <span v-else class="hint">{{ t(TYPES.find((x) => x.id === g.type)!.help) }}</span>
        <button class="x" :title="t('Remove this group')" :aria-label="t('Remove this group')" @click="remove(i)">×</button>
      </div>
      <div v-for="(s, j) in g.stats" :key="s.ids[0]" class="stat">
        <span class="text"><span class="kind">{{ s.group }}</span>{{ s.text }}</span>
        <!-- "Allocates …": there or not, no value to compare. -->
        <template v-if="s.text.includes('#')">
          <input class="num" type="number" step="any" :value="s.min" :placeholder="t('min')" :title="t('Lowest value searched')" @change="setStat(i, j, { min: value($event) })" />
          <input class="num" type="number" step="any" :value="s.max" :placeholder="t('max')" :title="t('Highest value searched')" @change="setStat(i, j, { max: value($event) })" />
        </template>
        <button class="x" :title="t('Remove this modifier')" :aria-label="t('Remove this modifier')" @click="change(i, { stats: g.stats.filter((_, k) => k !== j) })">×</button>
      </div>
      <StatPicker @pick="pick(i, $event)" @layout="emit('layout')" />
    </div>
    <div class="add">
      {{ t("Add a group:") }}
      <button v-for="x in TYPES" :key="x.id" :title="t(x.help)" @click="add(x.id)">+ {{ t(x.label) }}</button>
    </div>
  </div>
</template>

<style scoped>
.groups { display: flex; flex-direction: column; gap: 0.35rem; }
.stat-group { border-left: 2px solid #2fd6a6; padding: 0.1rem 0 0.1rem 0.45rem; }
.stat-group.not { border-left-color: #e05a4f; }
.stat-group.count { border-left-color: #d8b36a; }
.group-head, .stat, .add { display: flex; align-items: center; gap: 0.4rem; font-size: 0.85em; color: #c9c2ad; }
.group-head, .stat { margin-bottom: 0.2rem; }
.hint { color: #8a8170; font-size: 0.9em; }
.at-least { display: inline-flex; align-items: center; gap: 0.3rem; }
.text { flex: 1; color: #e8e2d0; line-height: 1.25; }
.kind { margin-right: 0.4rem; color: #8a8170; font-size: 0.85em; }
.num { width: 3.9rem; background: #17140f; color: #e8e2d0; border: 1px solid #3a342a; border-radius: 3px; padding: 0.1rem 0.25rem; font: inherit; text-align: right; }
.at-least .num { width: 2.8rem; }
.num::placeholder { color: #5a5446; }
select, button { background: #1e1a15; color: #c9c2ad; border: 1px solid #3a342a; border-radius: 4px; padding: 0.1rem 0.4rem; font: inherit; }
button { cursor: pointer; }
.group-head .x { margin-left: auto; }
.x { color: #8a8170; line-height: 1.1; }
.x:hover { color: #ff8a7a; }
</style>
