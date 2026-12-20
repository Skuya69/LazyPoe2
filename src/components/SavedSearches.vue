<script setup lang="ts">
// The saved searches, in the price check and in the options: one click opens one on the official
// trade site, in the league chosen in the options.
import { onMounted, onUnmounted, ref } from "vue";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getSettings, type SavedSearch, type Settings } from "../settings";
import { deleteSearch } from "../saved-searches";
import { resolveLeague } from "../prices";
import { tradeUrl } from "../item/trade";
import { t } from "../i18n";

const emit = defineEmits<{ layout: [] }>();
const searches = ref<SavedSearch[]>([]);
const error = ref("");
let league = "";
let unlisten: UnlistenFn | undefined;
function use(settings: Settings) {
  searches.value = settings.savedSearches ?? [];
  league = settings.prices?.league ?? "";
  emit("layout");
}
onMounted(async () => {
  use(await getSettings());
  unlisten = await listen<Settings>("settings-changed", ({ payload }) => use(payload));
});
onUnmounted(() => unlisten?.());

async function attempt(action: () => Promise<unknown>) {
  error.value = "";
  try {
    await action();
  } catch (e) {
    error.value = String(e);
  }
}
const open = (s: SavedSearch) => attempt(async () => openUrl(tradeUrl(s.query, await resolveLeague(league).catch(() => "Standard"))));
const remove = (s: SavedSearch) => attempt(async () => use(await deleteSearch(s.id)));
</script>

<template>
  <div class="saved">
    <p v-if="!searches.length" class="help">{{ t("No saved search yet. In a price check (Alt + F), set your filters, then press “Save search”.") }}</p>
    <ul v-else>
      <li v-for="s in searches" :key="s.id">
        <button class="open" :title="t('Open on the trade site with these filters')" @click="open(s)">{{ s.name }} ↗</button>
        <button class="x" :title="t('Delete this search')" :aria-label="t('Delete this search')" @click="remove(s)">×</button>
      </li>
    </ul>
    <p v-if="searches.length" class="help">{{ t("The trade site opens with the filters filled in. For a sound when an item is listed, press “Activate Live Search” there and keep the tab open.") }}</p>
    <p v-if="error" class="error">{{ error }}</p>
  </div>
</template>

<style scoped>
ul { list-style: none; margin: 0.2rem 0; padding: 0; display: flex; flex-direction: column; gap: 0.2rem; }
li { display: flex; gap: 0.3rem; }
button { background: #1e1a15; color: #c9c2ad; border: 1px solid #3a342a; border-radius: 4px; padding: 0.15rem 0.5rem; cursor: pointer; font: inherit; font-size: 0.9em; }
.open { flex: 1; text-align: left; color: #2fd6a6; overflow-wrap: anywhere; }
.open:hover { border-color: #2fd6a6; }
.x:hover { color: #ff8a7a; }
.help { color: #8a8170; font-size: 0.8em; margin: 0.2rem 0; }
.error { color: #ff8a7a; font-size: 0.85em; }
</style>
