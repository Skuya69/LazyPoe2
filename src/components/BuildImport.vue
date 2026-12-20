<script setup lang="ts">
// One imported Path of Building build: paste its code or pick a .txt file holding it.
import { ref } from "vue";
import type { ImportedBuild } from "../settings";
import { readBuild } from "../item/pob";
import { t } from "../i18n";

const props = defineProps<{ title: string; help: string; build?: ImportedBuild | null }>();
const emit = defineEmits<{ change: [build: ImportedBuild | null] }>();

const code = ref("");
const error = ref("");
const busy = ref(false);

async function load(text: string) {
  error.value = "";
  busy.value = true;
  try {
    emit("change", { ...(await readBuild(text)), importedAt: Math.floor(Date.now() / 1000) });
    code.value = "";
  } catch (e) {
    error.value = t(e instanceof Error ? e.message : String(e));
  } finally {
    busy.value = false;
  }
}
async function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) await load(await file.text());
  // Emptied, so the same file can be picked again after a change.
  input.value = "";
}
const date = (seconds: number) => new Date(seconds * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
</script>

<template>
  <div class="build">
    <h3>{{ t(props.title) }}</h3>
    <p class="help">{{ t(props.help) }}</p>
    <div v-if="props.build" class="row loaded">
      <span class="ok">✓ {{ props.build.title }}</span>
      <span class="help">{{ t("imported {date}", { date: date(props.build.importedAt) }) }}</span>
      <button @click="emit('change', null)">{{ t("Remove") }}</button>
    </div>
    <div class="row">
      <input
        v-model="code"
        type="text"
        spellcheck="false"
        :placeholder="t(props.build ? 'Paste a newer code to replace it' : 'Paste the Path of Building code')"
        :aria-label="t(props.title)"
        @keydown.enter.prevent="load(code)"
      />
      <button :disabled="busy || !code.trim()" @click="load(code)">{{ t("Load") }}</button>
      <label class="file">
        {{ t("From a .txt file…") }}
        <input type="file" accept=".txt,.xml" @change="pick" />
      </label>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <details v-if="props.build">
      <summary>{{ t("See what Claude reads") }}</summary>
      <pre>{{ props.build.text }}</pre>
    </details>
  </div>
</template>

<style scoped>
h3 { font-size: 0.95rem; color: #e8e2d0; margin: 0.8rem 0 0.1rem; }
.help { color: #8a8170; font-size: 0.85em; margin: 0.1rem 0 0.3rem; }
.row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin: 0.3rem 0; }
.loaded .help { margin: 0; }
.ok { color: #8fd6a8; }
.error { color: #ff7a6b; font-size: 0.9em; margin: 0.2rem 0; }
input[type="text"] { flex: 1; min-width: 12rem; background: #14110d; color: #e8e2d0; border: 1px solid #3a342a; border-radius: 4px; padding: 0.25rem 0.5rem; font: inherit; }
button, .file { background: #1e1a15; color: #c9c2ad; border: 1px solid #3a342a; border-radius: 4px; padding: 0.2rem 0.7rem; cursor: pointer; font: inherit; }
button:hover:not(:disabled), .file:hover, .file:focus-within { border-color: #a8692c; }
button:disabled { opacity: 0.5; cursor: default; }
.file { position: relative; overflow: hidden; }
.file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
summary { cursor: pointer; color: #8a8170; font-size: 0.85em; }
pre { max-height: 18rem; overflow: auto; white-space: pre-wrap; background: #14110d; border: 1px solid #3a342a; border-radius: 4px; padding: 0.5rem; color: #c9c2ad; font-size: 0.8em; }
</style>
