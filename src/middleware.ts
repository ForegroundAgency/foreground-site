import { defineMiddleware } from "astro:middleware";
import { LAUNCH } from "@/config";
import { url } from "@/lib/url";

/**
 * Until LAUNCH.live is true (src/config.ts), every page of the built site
 * shows the coming soon page instead (the designs picked in LAUNCH.comingSoon). `npm run dev` is left alone so the
 * real site can still be worked on locally. The free audit pages (/audit/) stay
 * open so the coming soon page's "Book a free call" button can send people there.
 */
export const onRequest = defineMiddleware((context, next) => {
  const gated = import.meta.env.PROD && !LAUNCH.live;
  const open = ["coming-soon/", "audit/"].some((p) => context.url.pathname.startsWith(url(p)));
  if (!gated || open) return next();
  return context.rewrite(url("coming-soon/"));
});
