import { defineMiddleware } from "astro:middleware";
import { LAUNCH } from "@/config";
import { url } from "@/lib/url";

/**
 * Until LAUNCH.live is true (src/config.ts), every page of the built site
 * shows the coming soon page instead (the designs picked in LAUNCH.comingSoon). `npm run dev` is left alone so the
 * real site can still be worked on locally.
 */
export const onRequest = defineMiddleware((context, next) => {
  const gated = import.meta.env.PROD && !LAUNCH.live;
  if (!gated || context.url.pathname.startsWith(url("coming-soon/"))) return next();
  return context.rewrite(url("coming-soon/"));
});
