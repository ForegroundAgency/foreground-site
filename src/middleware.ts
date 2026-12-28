import { defineMiddleware } from "astro:middleware";
import { LAUNCH } from "@/config";
import { url } from "@/lib/url";

/**
 * Until LAUNCH.live is true (src/config.ts), every page of the built site
 * shows the coming soon page instead (the designs picked in LAUNCH.comingSoon).
 * Pages in OPEN_BEFORE_LAUNCH stay reachable: the audit flow the coming soon
 * button leads to. `npm run dev` is left alone so the
 * real site can still be worked on locally.
 */
const OPEN_BEFORE_LAUNCH = ["coming-soon/", "audit/"].map((p) => url(p));

export const onRequest = defineMiddleware((context, next) => {
  const gated = import.meta.env.PROD && !LAUNCH.live;
  const path = context.url.pathname;
  if (!gated || OPEN_BEFORE_LAUNCH.some((p) => path.startsWith(p))) return next();
  return context.rewrite(url("coming-soon/"));
});
