# Foreground site

The Foreground website, rebuilt with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com).
Pages are being ported from the old static site (`NauticaHarvin/StealthMode`) one at a time.

- **Preview:** https://foregroundagency.github.io/foreground-site/
- **Live (after cutover):** https://foregroundagency.com

## Run it locally

Needs Node 22.23.4 or newer (`nvm use` picks it up from `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:4321/foreground-site/
```

| Command           | What it does                                  |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Local dev server with hot reload              |
| `npm run build`   | Type-check, then build the site into `dist/`  |
| `npm run preview` | Serve the built `dist/` locally               |
| `npm run check`   | Type-check `.astro` and `.ts` files           |
| `npm run format`  | Format everything with Prettier               |

## Where things live

```
src/
  config.ts            site name, email, booking link, nav, footer, socials
  styles/global.css    Tailwind + design tokens (colors, fonts, radii, type scale)
  layouts/
    BaseLayout.astro   <head>, link previews, fonts, header, footer
  components/          Header, Footer, ThemeSwitch, Button, Badge, CtaSection…
  pages/               one file per page (index.astro → /, services/index.astro → /services/)
  scripts/booking.ts   Cal.com popup for "Book a free call" buttons
  lib/url.ts           url() helper for internal links
public/                files served as-is (logo, favicon, share image)
```

### Styling

Tailwind utilities, with the brand tokens exposed as Tailwind names in `src/styles/global.css`:
`bg-bg`, `bg-surface`, `bg-surface-2`, `text-ink`, `text-muted`, `text-dim`, `border-line`,
`text-accent-ink`, `bg-gradient-accent`, `text-gradient-accent`, `rounded-card`, `shadow-inset`,
`font-display`, `py-section`, `container-site`, `surface`.

They follow light/dark on their own. For one-off tweaks use the `dark:` / `light:` variants.
Each page starts in light mode unless it passes `theme="dark"` to `BaseLayout`.

### Links

Always build internal links with `url()` so they work on the preview address and the real domain:

```astro
<a href={url("services/")}>Services</a>
```

## Workflow

- Branches and PRs: `FA/<purpose>-<number>`, e.g. `FA/services-page-02`.
- Every PR runs a type-check and build (`.github/workflows/ci.yml`).
- Merging to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Domain cutover (when every page is ported)

1. `astro.config.mjs`: set `site` to `https://foregroundagency.com` and delete `base`.
2. Add `public/CNAME` containing `foregroundagency.com`.
3. Repo **Settings → Pages**: custom domain `foregroundagency.com`.
4. Cloudflare: point the `www` CNAME at `foregroundagency.github.io`.
5. Remove the domain from the old repo, then turn on **Enforce HTTPS** here.
