// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
//
// Served at https://foregroundagency.com (custom domain on GitHub Pages;
// public/CNAME holds the domain). Links built with url() from src/lib/url.ts
// follow `site`/`base`, so nothing else needs changing if this moves.
export default defineConfig({
  site: "https://foregroundagency.com",
  // Keep the HTML whitespace as written: the ported pages rely on spaces
  // between inline elements (e.g. the split hero headline).
  compressHTML: false,
  vite: {
    plugins: [tailwindcss()],
  },
});
