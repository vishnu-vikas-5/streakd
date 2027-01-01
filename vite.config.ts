import { defineConfig } from "vite";
export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420, strictPort: true,
    watch: { ignored: ["**/src-tauri/**", "**/target/**", "**/core/**"] },
    proxy: { "/engine": "http://127.0.0.1:1421" },
  },
  build: { target: ["es2022", "safari16", "chrome105"] },
});
