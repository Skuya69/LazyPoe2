<script setup lang="ts">
// On an item just checked: what it has of the items the user is looking for (src/item/wanted.ts).
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";
import { modData } from "../mod-data";
import { matchWanted, parseWanted, type WantedCheck } from "../item/wanted";
import type { ParsedItem } from "../item/parser";
import { t } from "../i18n";

const props = defineProps<{ item: ParsedItem; list?: string }>();
const wanted = computed(() => parseWanted(props.list ?? ""));
/** Every item found, or else the closest one. */
const shown = computed(() => {
  const all = matchWanted(props.item, wanted.value, modData);
  const found = all.filter((m) => m.wanted);
  return found.length ? found : all.slice(0, 1);
});
const title = (name: string) => name || t("Any item");
const has = (c: WantedCheck) => (c.value === undefined || c.mod.min === undefined ? "" : t("(here: {value})", { value: c.value }));
</script>

<template>
  <div v-for="(m, i) in shown" :key="i" class="wanted" :class="{ found: m.wanted }">
    <p class="head">
      <template v-if="m.wanted">★ {{ t("Wanted for my build") }}</template>
      <template v-else>{{ t("Not enough for my build") }}</template>
      · {{ title(m.item.title) }}<template v-if="m.item.mods.length"> · {{ t("{met} of {all}, {need} needed", { met: m.met, all: m.item.mods.length, need: m.item.need }) }}</template>
    </p>
    <ul v-if="m.checks.length">
      <li v-for="(c, j) in m.checks" :key="j" :class="{ ok: c.ok }"><AppIcon :name="c.ok ? 'check' : 'x'" /> {{ c.mod.text }} <span class="value">{{ has(c) }}</span></li>
    </ul>
  </div>
</template>

<style scoped>
.wanted { margin: 0.35rem 0; padding: 0.3rem 0.5rem; border: 1px solid #3a342a; border-left: 3px solid #8a8170; border-radius: 4px; }
.wanted.found { border-color: #d8b36a; background: rgba(216, 179, 106, 0.12); }
.head { margin: 0; color: #a59d8a; }
.found .head { color: #f0cf8a; font-weight: 600; }
ul { list-style: none; margin: 0.2rem 0 0; padding: 0; font-size: 0.92em; }
li { color: #a59d8a; }
li.ok { color: #8fd6a8; }
li svg { width: 0.85em; height: 0.85em; vertical-align: -0.1em; }
.value { opacity: 0.8; }
</style>
