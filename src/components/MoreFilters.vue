<script setup lang="ts">
// "More filters" of the price check: the official trade site's item and trade filters. Based on
// FXKrueger's panel (andyanthoine/LazyPoe2 PR 14). Nothing set: the search is the usual one.
import { computed, nextTick, ref } from "vue";
import { activeFilters, INDEXED_TIMES, numberIn, PRICE_CURRENCIES, SALE_TYPES, type ExtraTradeFilters, type IndexedTime, type MinMax, type PriceCurrency, type TriState } from "../item/trade";
import { affixSlots, type ParsedItem } from "../item/parser";
import type { SaleType } from "../settings";
import { t } from "../i18n";

const props = defineProps<{ item: ParsedItem; /** The listings searched by default (Options). */ usualSale: SaleType }>();
const extra = defineModel<ExtraTradeFilters>({ required: true });
const sale = defineModel<SaleType>("sale", { required: true });
const emit = defineEmits<{ layout: [] }>();
const open = ref(false);

type RangeId = "emptyPrefixes" | "emptySuffixes" | "emptyModifiers" | "itemLevel" | "quality" | "runeSockets";
/** The rows with a lowest and a highest value; ticking one starts from the item's own. */
const ranges = computed(() => {
  const { prefixes, suffixes } = affixSlots(props.item);
  const free = (s: { used: number; max: number }) => Math.max(0, s.max - s.used);
  const affixed = !props.item.gem && props.item.rarity !== "Unique";
  const rows: { id: RangeId; title: string; label: string; own: number }[] = [
    ...(affixed
      ? ([
          { id: "emptyPrefixes", title: "Open modifiers", label: "Empty Prefixes", own: free(prefixes) },
          { id: "emptySuffixes", title: "Open modifiers", label: "Empty Suffixes", own: free(suffixes) },
          { id: "emptyModifiers", title: "Open modifiers", label: "Empty Modifiers", own: free(prefixes) + free(suffixes) },
        ] as const)
      : []),
    ...(props.item.gem ? [] : ([{ id: "itemLevel", title: "Item", label: "Item Level", own: props.item.itemLevel ?? 1 }] as const)),
    { id: "quality", title: "Item", label: "Quality", own: props.item.quality ?? 0 },
    ...(props.item.gem ? [] : ([{ id: "runeSockets", title: "Item", label: "Rune Sockets", own: props.item.augmentSockets ?? 1 }] as const)),
  ];
  return rows;
});
const STATES = [
  { id: "corrupted", label: "Corrupted" },
  { id: "mirrored", label: "Mirrored" },
  { id: "sanctified", label: "Sanctified" },
  { id: "fractured", label: "Fractured" },
  { id: "desecrated", label: "Desecrated" },
] as const;
const CHOICES: { id: TriState; label: string }[] = [{ id: "any", label: "Any" }, { id: "true", label: "Yes" }, { id: "false", label: "No" }];

const active = computed(() => activeFilters(extra.value, props.item) + (sale.value !== props.usualSale ? 1 : 0));
const set = (part: Partial<ExtraTradeFilters>) => (extra.value = { ...extra.value, ...part });
const ownState = (id: (typeof STATES)[number]["id"]): TriState => (id === "corrupted" ? (props.item.corrupted ? "true" : "false") : "any");
/** A range with neither value is no filter. */
function setBound(id: RangeId | "price", bound: keyof MinMax, e: Event) {
  const next = { ...extra.value[id], [bound]: numberIn((e.target as HTMLInputElement).value) };
  set({ [id]: next.min === undefined && next.max === undefined ? undefined : next });
}
function reset() {
  const { groups, tickedMin } = extra.value;
  extra.value = { groups, tickedMin };
  sale.value = props.usualSale;
}
function toggle() {
  open.value = !open.value;
  nextTick(() => emit("layout"));
}
</script>

<template>
  <div class="more">
    <div class="bar">
      <button class="toggle" :class="{ active }" :aria-expanded="open" @click="toggle">
        {{ open ? "▾" : "▸" }} {{ t("More filters") }}<span v-if="active" class="badge">{{ active }}</span>
      </button>
      <button v-if="active" :title="t('Back to the usual search')" @click="reset">{{ t("Reset") }}</button>
    </div>
    <div v-if="open" class="body">
      <template v-for="(r, i) in ranges" :key="r.id">
        <h3 v-if="r.title !== ranges[i - 1]?.title">{{ t(r.title) }}</h3>
        <label class="row" :class="{ on: extra[r.id] }">
          <input type="checkbox" :checked="!!extra[r.id]" @change="set({ [r.id]: extra[r.id] ? undefined : { min: r.own } })" />
          <span class="text">{{ t(r.label) }}</span>
          <input class="num" type="number" min="0" :value="extra[r.id]?.min" :placeholder="t('min')" :title="t('Lowest value searched')" @change="setBound(r.id, 'min', $event)" />
          <input class="num" type="number" min="0" :value="extra[r.id]?.max" :placeholder="t('max')" :title="t('Highest value searched')" @change="setBound(r.id, 'max', $event)" />
        </label>
      </template>
      <div class="states">
        <div v-for="s in STATES" :key="s.id" class="row" :class="{ on: extra[s.id] !== undefined }" role="group" :aria-label="t(s.label)">
          <span class="text">{{ t(s.label) }}</span>
          <span class="seg">
            <button
              v-for="c in CHOICES"
              :key="c.id"
              :class="{ active: (extra[s.id] ?? ownState(s.id)) === c.id }"
              :aria-pressed="(extra[s.id] ?? ownState(s.id)) === c.id"
              @click="set({ [s.id]: c.id === ownState(s.id) ? undefined : c.id })"
            >{{ t(c.label) }}</button>
          </span>
        </div>
      </div>
      <h3>{{ t("Trade") }}</h3>
      <label class="row" :class="{ on: sale !== usualSale }">
        <span class="text">{{ t("Listings") }}</span>
        <select v-model="sale">
          <option v-for="s in SALE_TYPES" :key="s.id" :value="s.id">{{ t(s.label) }}</option>
        </select>
      </label>
      <label class="row" :class="{ on: extra.indexed }">
        <span class="text">{{ t("Listed") }}</span>
        <select :value="extra.indexed ?? ''" @change="set({ indexed: (($event.target as HTMLSelectElement).value as IndexedTime) || undefined })">
          <option v-for="x in INDEXED_TIMES" :key="x.id" :value="x.id">{{ t(x.label) }}</option>
        </select>
      </label>
      <label class="row" :class="{ on: extra.price || extra.priceCurrency }">
        <span class="text">{{ t("Buyout Price") }}</span>
        <select :value="extra.priceCurrency ?? ''" :aria-label="t('Currency')" @change="set({ priceCurrency: (($event.target as HTMLSelectElement).value as PriceCurrency) || undefined })">
          <option v-for="c in PRICE_CURRENCIES" :key="c.id" :value="c.id">{{ t(c.label) }}</option>
        </select>
        <input class="num" type="number" min="0" step="any" :value="extra.price?.min" :placeholder="t('min')" :title="t('Lowest price')" @change="setBound('price', 'min', $event)" />
        <input class="num" type="number" min="0" step="any" :value="extra.price?.max" :placeholder="t('max')" :title="t('Highest price')" @change="setBound('price', 'max', $event)" />
      </label>
      <label class="row" :class="{ on: extra.collapse }">
        <input type="checkbox" :checked="!!extra.collapse" @change="set({ collapse: extra.collapse ? undefined : true })" />
        <span class="text">{{ t("Collapse listings by account") }}</span>
      </label>
    </div>
  </div>
</template>

<style scoped>
.bar { display: flex; gap: 0.3rem; }
button, select { background: #1e1a15; color: #c9c2ad; border: 1px solid #3a342a; border-radius: 4px; padding: 0.15rem 0.5rem; font: inherit; font-size: 0.85em; }
button { cursor: pointer; }
.toggle.active { border-color: #2fd6a6; color: #2fd6a6; }
.badge { margin-left: 0.4rem; padding: 0 0.35rem; border-radius: 0.6rem; background: #2fd6a6; color: #14110e; font-weight: 700; font-size: 0.9em; }
.body { margin-top: 0.25rem; padding-bottom: 0.3rem; border-bottom: 1px solid #3a342a; }
h3 { margin: 0.4rem 0 0.1rem; font-size: 0.8em; text-transform: uppercase; letter-spacing: 0.05em; color: #8a7c60; }
.row { display: flex; align-items: center; gap: 0.4rem; padding: 0.12rem 0.3rem; border-radius: 3px; font-size: 0.95em; }
.row.on { background: #1f2a24; }
.text { flex: 1; font-size: 0.9em; color: #a59e8a; }
.row.on .text { color: #e8e2d0; }
.num { width: 3.9rem; background: #17140f; color: #e8e2d0; border: 1px solid #3a342a; border-radius: 3px; padding: 0.1rem 0.25rem; font: inherit; font-size: 0.85em; text-align: right; }
.num::placeholder { color: #5a5446; }
.states { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); margin-top: 0.2rem; }
.seg { display: inline-flex; border: 1px solid #3a342a; border-radius: 4px; overflow: hidden; }
.seg button { border: 0; border-radius: 0; padding: 0.08rem 0.45rem; color: #8a8170; font-size: 0.8em; }
.seg button + button { border-left: 1px solid #3a342a; }
.seg button.active { background: #1f3a2f; color: #2fd6a6; font-weight: 600; }
</style>
