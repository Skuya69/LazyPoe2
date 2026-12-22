import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

/** Said in the title ("LazyPoe2 - Fork 1.2.3"), to tell this build from the original. */
const EDITION = "Fork";

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [vue()],
  define: { __EDITION__: JSON.stringify(EDITION) },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // The bundled mod data (~900 KB) is loaded locally by the desktop app: no need to split it.
  build: { chunkSizeWarningLimit: 1500 },
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // Sibling Cezar worktrees contain tsconfig.json files: watching them forces
      // full page reloads in every beta webview even though this app did not change.
      ignored: ["**/src-tauri/**", "**/.ai/**", "**/private/**"],
    },
  },
}));
