<script setup lang="ts">
// "Add a modifier": the trade site's modifiers found while typing. Arrows move, Enter adds,
// Escape clears. The list is part of the page (not floating): the overlay's window fits it.
import { computed, nextTick, ref, useId, watch } from "vue";
import { searchStats, type TradeStat } from "../item/stat-search";
import { t } from "../i18n";

const emit = defineEmits<{ pick: [stat: TradeStat]; layout: [] }>();
const text = ref("");
const current = ref(0);
const list = ref<HTMLElement | null>(null);
const listId = useId();
const found = computed(() => searchStats(text.value));
const typed = computed(() => text.value.trim() !== "");

watch(text, () => {
  current.value = 0;
  list.value?.scrollTo({ top: 0 });
});
watch([typed, () => found.value.length], () => nextTick(() => emit("layout")));

function move(by: number) {
  const n = found.value.length;
  if (!n) return;
  current.value = (current.value + by + n) % n;
  nextTick(() => list.value?.querySelector(".current")?.scrollIntoView({ block: "nearest" }));
}
function pick(stat: TradeStat | undefined) {
  if (!stat) return;
  emit("pick", stat);
  text.value = "";
}
</script>

<template>
  <div class="picker">
    <input
      v-model="text"
      type="text"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      :aria-expanded="typed"
      :aria-controls="listId"
      :aria-activedescendant="found.length ? `${listId}-${current}` : undefined"
      :aria-label="t('Add a modifier')"
      :placeholder="t('Add a modifier: type “all spell”…')"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="pick(found[current])"
      @keydown.esc="text = ''"
    />
    <!-- mousedown.prevent: the box keeps the keyboard while an entry is clicked. -->
    <ul v-if="typed && found.length" :id="listId" ref="list" role="listbox" @mousedown.prevent>
      <li
        v-for="(s, i) in found"
        :id="`${listId}-${i}`"
        :key="s.ids[0]"
        role="option"
        :aria-selected="i === current"
        :class="{ current: i === current }"
        @mousemove="current = i"
        @click="pick(s)"
      >
        <span class="kind">{{ s.group }}</span>{{ s.text }}
      </li>
    </ul>
    <p v-else-if="typed" class="none">{{ t("No modifier with these words.") }}</p>
  </div>
</template>

<style scoped>
input { width: 100%; box-sizing: border-box; background: #17140f; color: #e8e2d0; border: 1px solid #3a342a; border-radius: 3px; padding: 0.25rem 0.4rem; font: inherit; font-size: 0.85em; }
input:focus { outline: none; border-color: #d8b36a; }
ul { list-style: none; margin: 0.15rem 0 0; padding: 0; max-height: 13rem; overflow-y: auto; border: 1px solid #3a342a; border-radius: 3px; background: #15120e; }
li { padding: 0.2rem 0.4rem; font-size: 0.85em; line-height: 1.3; color: #c9c2ad; cursor: pointer; }
li.current { background: #1f3a2f; color: #e8e2d0; }
.kind { display: inline-block; min-width: 4.6rem; margin-right: 0.4rem; color: #8a8170; font-size: 0.85em; }
li.current .kind { color: #2fd6a6; }
.none { margin: 0.2rem 0 0; color: #8a8170; font-size: 0.8em; }
</style>
