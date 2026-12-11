# Foreground site

The Foreground website, rebuilt with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com).
Pages are being ported from the old static site (`NauticaHarvin/StealthMode`) one at a time.

- **Live:** https://foregroundagency.com (shows the coming soon page until launch)

## Run it locally

Needs Node 22.23.4 or newer (`nvm use` picks it up from `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:4321/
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
  layouts/
    BaseLayout.astro   <head>, link previews, stylesheets, header, footer, page script
  components/          Header, Footer, CtaSection, Button, Badge, ThemeScript
  pages/               one file per page (index.astro → /, services/index.astro → /services/)
  scripts/
    main.js            page behaviour: theme switch, reveals, accordions, stage rail, forms…
    booking.js         Cal.com popup for any link with data-book
    case-preview.js    the live-site / before-screenshot viewer on case studies
  styles/global.css    Tailwind (prefixed tw:) for new work
  lib/url.ts           url() helper for internal links and files in /public
public/assets/
  css/                 the site's stylesheets, ported as-is from the old site
  img/                 images
```

### Styling

The pages were ported from the old site with their markup and stylesheets unchanged, so they
look and behave exactly the same. Those stylesheets live in `public/assets/css/` and
`BaseLayout` links them on every page (`tokens`, `base`, `components`, `home-light`), plus any
extras a page lists in its `css` prop, e.g. `css={["home.css", "services.css"]}`.

Tailwind is set up for new work, with a `tw:` prefix so it never clashes with the site's own
class names: `tw:flex tw:gap-4 tw:bg-surface tw:text-muted`. Brand tokens have short names
(`surface`, `ink`, `muted`, `dim`, `line`, `accent-ink`) and follow light/dark automatically.

Each page starts in dark mode unless it passes `theme="light"` to `BaseLayout`
(Home, Services, About and Case Studies start light, as before).

### Links

Always build internal links with `url()` so they work on the preview address and the real domain:

```astro
<a href={url("services/")}>Services</a>
<img src={url("assets/img/brand/og-image.png")} alt="" />
```

## Workflow

- Branches and PRs: `FA/<purpose>-<number>`, e.g. `FA/services-page-02`.
- Every PR runs a type-check and build (`.github/workflows/ci.yml`).
- Merging to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## Coming soon page

Until launch, the deployed site shows a coming soon page on every URL. `npm run dev` still shows the
real site so you can keep building.

- Switch it off: in `src/config.ts` set `LAUNCH.live` to `true`.
- Pick the design: `LAUNCH.comingSoon` = `"spotlight"`, `"search"`, `"focus"` or `"marquee"`.
- Preview all four: `/coming-soon/spotlight/`, `/coming-soon/search/`, `/coming-soon/focus/`, `/coming-soon/marquee/`
  (or `npm run build && npm run preview` to see exactly what will deploy).
- Designs live in `src/components/coming-soon/`; the switch is `src/middleware.ts`.

## Domain

foregroundagency.com points here: `public/CNAME` holds the domain, repo **Settings → Pages** has it as
the custom domain, and Cloudflare's `www` CNAME points at `foregroundagency.github.io` (the four A
records point at GitHub Pages). The old site lives on at nauticaharvin.github.io/StealthMode/.
