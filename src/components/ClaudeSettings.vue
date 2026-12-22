<script setup lang="ts">
// "Claude and my build": the build and the goal the Claude app can read through this app
// (src-tauri/src/mcp.rs), and how to connect it. Nothing is sent from here.
import { computed, onMounted, onUnmounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getSettings, saveSettings, type Changes, type Settings } from "../settings";
import { claudeConnection } from "../claude";
import { t } from "../i18n";
import BuildImport from "./BuildImport.vue";
import WantedList from "./WantedList.vue";

type Claude = NonNullable<Settings["claude"]>;
const claude = ref<Claude>({ enabled: false, goal: "" });
const goal = ref("");
const league = ref<string>();
const program = ref("");
const copied = ref(false);
const error = ref("");
const connection = computed(() => claudeConnection(program.value));

let unlisten: UnlistenFn | undefined;
onMounted(async () => {
  const settings = await getSettings();
  claude.value = settings.claude ?? claude.value;
  league.value = settings.prices.league;
  goal.value = claude.value.goal;
  unlisten = await listen<Settings>("settings-changed", ({ payload }) => {
    claude.value = payload.claude ?? claude.value;
    league.value = payload.prices.league;
  });
  program.value = await invoke<string>("claude_program").catch(() => "");
});
onUnmounted(() => unlisten?.());

async function save(change: Changes<Claude>) {
  error.value = "";
  try {
    claude.value = (await saveSettings({ claude: change })).claude ?? claude.value;
  } catch (e) {
    error.value = String(e);
  }
}
async function copy() {
  error.value = "";
  try {
    await navigator.clipboard.writeText(connection.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 3000);
  } catch (e) {
    error.value = String(e);
  }
}
</script>

<template>
  <section class="claude">
    <p class="help">{{ t("Ask the Claude app about your build while you play. It reads your build, your goal, the items you look for and the last item you checked; it never acts in the game.") }}</p>

    <BuildImport
      :title="t('My build')"
      :help="t('In Path of Building: Import/Export Build → Generate → Copy. Import it again after a big change.')"
      :build="claude.build"
      @change="save({ build: $event })"
    />

    <h3><label for="claude-goal">{{ t("My goal") }}</label></h3>
    <p class="help">{{ t("What you want from this build, in any language: what to improve first, your budget, what you don't want to change.") }}</p>
    <textarea id="claude-goal" v-model="goal" rows="3" maxlength="4000" :placeholder="t('More life, chaos resistance to 75%, budget 20 divines, keep the same bow')" @change="save({ goal })"></textarea>

    <BuildImport
      :title="t('The build I aim for (optional)')"
      :help="t('The build of a guide, or your own plan: Claude can then tell what is missing.')"
      :build="claude.target"
      @change="save({ target: $event })"
    />

    <WantedList :list="claude.wanted ?? ''" :target="claude.target?.text" :league="league" @change="save({ wanted: $event })" />

    <h3>{{ t("Connection") }}</h3>
    <label class="check">
      <input type="checkbox" :checked="claude.enabled" @change="save({ enabled: ($event.target as HTMLInputElement).checked })" />
      <span>
        <span class="name">{{ t("Let Claude read my build") }}</span>
        <span class="help">{{ t("Off: Claude gets nothing, even connected. What it reads goes to Anthropic with your question, like anything you write to Claude.") }}</span>
      </span>
    </label>
    <ol>
      <li>{{ t("In the Claude app for Windows: Settings → Developer → Edit Config.") }}</li>
      <li>{{ t("Open the file it shows with Notepad, and paste these lines. If the file already has some, add only the “lazypoe2” part to its “mcpServers”.") }}</li>
      <li>{{ t("Quit Claude completely, from its icon next to the clock, and open it again.") }}</li>
    </ol>
    <pre>{{ connection }}</pre>
    <div class="row">
      <button :disabled="!program" @click="copy">{{ t("Copy these lines") }}</button>
      <span v-if="copied" class="ok" role="status">{{ t("Copied.") }}</span>
      <span v-if="error" class="error" role="alert">{{ error }}</span>
    </div>
  </section>
</template>

<style scoped>
h3 { font-size: 0.95rem; color: #e8e2d0; margin: 0.8rem 0 0.1rem; }
.help { display: block; color: #8a8170; font-size: 0.85em; margin: 0.1rem 0 0.3rem; }
textarea { width: 100%; box-sizing: border-box; resize: vertical; background: #14110d; color: #e8e2d0; border: 1px solid #3a342a; border-radius: 4px; padding: 0.35rem 0.5rem; font: inherit; }
.check { display: flex; align-items: flex-start; gap: 0.5rem; cursor: pointer; margin: 0.4rem 0; }
.check input { margin-top: 0.25rem; }
.name { display: block; color: #e8e2d0; }
ol { margin: 0.3rem 0; padding-left: 1.3rem; color: #c9c2ad; font-size: 0.9em; }
pre { overflow-x: auto; background: #14110d; border: 1px solid #3a342a; border-radius: 4px; padding: 0.5rem; color: #c9c2ad; font-size: 0.8em; }
.row { display: flex; align-items: center; gap: 0.5rem; }
button { background: #1e1a15; color: #c9c2ad; border: 1px solid #3a342a; border-radius: 4px; padding: 0.2rem 0.7rem; cursor: pointer; font: inherit; }
button:hover:not(:disabled) { border-color: #a8692c; }
.ok { color: #8fd6a8; font-size: 0.9em; }
.error { color: #ff7a6b; font-size: 0.9em; }
</style>
