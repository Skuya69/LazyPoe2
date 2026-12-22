<script setup lang="ts">
// The items the user is looking for: their list, what LazyPoe2 understood of it, and each one's
// search on the trade site (opened in the browser, only when clicked).
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { openUrl } from "@tauri-apps/plugin-opener";
import AppIcon from "./AppIcon.vue";
import { modData } from "../mod-data";
import { followLeague, LEAGUE_UNKNOWN } from "../league";
import { isKnownMod, parseWanted, wantedFromBuild, wantedUrl, type WantedItem } from "../item/wanted";
import { t } from "../i18n";

const props = defineProps<{ list: string; target?: string; league?: string }>();
const emit = defineEmits<{ change: [list: string] }>();

const text = ref(props.list);
watch(() => props.list, (list) => (text.value = list));
const items = computed(() => parseWanted(text.value));
const unknown = computed(() => items.value.flatMap((i) => i.mods).filter((m) => !isKnownMod(m)));
const message = ref("");
const league = followLeague(() => props.league, () => (message.value = ""));
onMounted(league.check);
watch(() => props.league, league.check);
onUnmounted(league.stop);

function fill() {
  const found = wantedFromBuild(props.target ?? "", modData);
  message.value = found ? "" : "No rare or unique gear found in that build.";
  if (!found) return;
  // Added after what is written: nothing of the user's is lost.
  text.value = [text.value.trim(), found].filter(Boolean).join("\n\n");
  emit("change", text.value);
}
async function search(item: WantedItem) {
  message.value = "";
  const name = await league.resolve();
  const url = name && wantedUrl(item, name);
  if (url) await openUrl(url);
  else message.value = LEAGUE_UNKNOWN;
}
const EXAMPLE = "[Ring] 2\n20% increased Spell Damage\n+25% to Fire Resistance\nTag: Critical\n\n[Pale Sovereign's Demand]";
</script>

<template>
  <div class="wanted-list">
    <h3><label for="wanted-items">{{ t("Items I'm looking for") }}</label></h3>
    <p class="help">{{ t("When you check an item, a ★ banner tells you if it is one of these, and what it lacks.") }}</p>
    <p class="help">{{ t("One item type or item name in brackets, then its modifiers in English, as in the game: the number is the minimum. A number after the brackets says how many of the lines are enough. “Tag: Critical” accepts any modifier with that tag. Claude can write this list for you.") }}</p>
    <textarea id="wanted-items" v-model="text" rows="8" maxlength="8000" spellcheck="false" :placeholder="EXAMPLE" @change="emit('change', text)"></textarea>
    <div class="row">
      <button :disabled="!target" :title="t(target ? 'Adds the gear of the build I aim for, at 80% of its values.' : 'Load the build you aim for first, above.')" @click="fill">{{ t("Fill from the build I aim for") }}</button>
      <span v-if="message" class="error" role="alert">{{ t(message) }}</span>
    </div>
    <ul v-if="items.length">
      <li v-for="(item, i) in items" :key="i">
        <span>{{ item.title || t("Any item") }}<span v-if="item.mods.length" class="count"> · {{ t("{need} of {all} modifiers", { need: item.need, all: item.mods.length }) }}</span></span>
        <button v-if="wantedUrl(item, 'x')" @click="search(item)"><AppIcon name="globe" /> {{ t("Search on the trade site") }}</button>
      </li>
    </ul>
    <p v-if="unknown.length" class="error">{{ t("Not a modifier LazyPoe2 knows, check its text: {list}", { list: unknown.map((m) => m.text).join(" · ") }) }}</p>
  </div>
</template>

<style scoped>
h3 { font-size: 0.95rem; color: #e8e2d0; margin: 0.8rem 0 0.1rem; }
.help { color: #8a8170; font-size: 0.85em; margin: 0.1rem 0 0.3rem; }
textarea { width: 100%; box-sizing: border-box; resize: vertical; background: #14110d; color: #e8e2d0; border: 1px solid #3a342a; border-radius: 4px; padding: 0.35rem 0.5rem; font: inherit; }
.row, li { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin: 0.3rem 0; }
ul { list-style: none; margin: 0; padding: 0; }
.count { color: #8a8170; font-size: 0.9em; }
.error { color: #ff7a6b; font-size: 0.9em; margin: 0.2rem 0; }
button { background: #1e1a15; color: #c9c2ad; border: 1px solid #3a342a; border-radius: 4px; padding: 0.2rem 0.7rem; cursor: pointer; font: inherit; }
button:hover:not(:disabled) { border-color: #a8692c; }
button:disabled { opacity: 0.5; cursor: default; }
button svg { width: 0.95em; height: 0.95em; vertical-align: -0.12em; }
</style>
