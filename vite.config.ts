import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths, so the built site works wherever it's served from:
  // https://liambeckman.com/mystery/ on GitHub Pages, or any other folder.
  base: "./",
});
