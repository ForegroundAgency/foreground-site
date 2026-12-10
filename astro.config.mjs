// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// https://astro.build/config
//
// While the site is being rebuilt it's served from the org's GitHub Pages
// address: https://foregroundagency.github.io/foreground-site/
// At cutover to the real domain:
//   1. set site to "https://foregroundagency.com" and delete `base`
//   2. add public/CNAME containing: foregroundagency.com
// Links built with url() from src/lib/url.ts keep working either way.
export default defineConfig({
  site: "https://foregroundagency.github.io",
  base: "/foreground-site",
  // Keep the HTML whitespace as written: the ported pages rely on spaces
  // between inline elements (e.g. the split hero headline).
  compressHTML: false,
  vite: {
    plugins: [tailwindcss()],
  },
});
