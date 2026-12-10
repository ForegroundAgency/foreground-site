/**
 * "Book a free call" buttons open the Cal.com scheduler in a popup over the
 * page. Any link with data-book (the <Button book> prop) gets this.
 *
 * The href stays a real link: if the Cal.com script is blocked or still
 * loading, the click just opens the booking page in a new tab.
 * Change the event in src/config.ts (SITE.bookingUrl).
 */
import { SITE } from "@/config";

const CAL_LINK = new URL(SITE.bookingUrl).pathname.replace(/^\//, "");
const EMBED_SRC = "https://app.cal.com/embed/embed.js";
const NS = "fg";
const BRAND = { light: "#d400d4", dark: "#ff00ff" };

type CalFn = ((...args: unknown[]) => void) & {
  loaded?: boolean;
  ns: Record<string, (...args: unknown[]) => void>;
  q?: unknown[];
};
declare global {
  interface Window {
    Cal?: CalFn;
  }
}

const siteTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

/* Cal.com's official loader stub: queues calls until embed.js arrives. */
function loadCal() {
  /* eslint-disable */
  (function (C: any, A: string, L: string) {
    const p = (a: any, ar: any) => a.q.push(ar);
    const d = C.document;
    C.Cal =
      C.Cal ||
      function () {
        const cal = C.Cal;
        const ar = arguments;
        if (!cal.loaded) {
          cal.ns = {};
          cal.q = cal.q || [];
          d.head.appendChild(d.createElement("script")).src = A;
          cal.loaded = true;
        }
        if (ar[0] === L) {
          const api: any = function () {
            p(api, arguments);
          };
          const namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === "string") {
            cal.ns[namespace] = cal.ns[namespace] || api;
            p(cal.ns[namespace], ar);
            p(cal, ["initNamespace", namespace]);
          } else p(cal, ar);
          return;
        }
        p(cal, ar);
      };
  })(window, EMBED_SRC, "init");
  /* eslint-enable */

  window.Cal!("init", NS, { origin: "https://cal.com" });
  window.Cal!.ns[NS]("ui", {
    hideEventTypeDetails: false,
    layout: "month_view",
    cssVarsPerTheme: { light: { "cal-brand": BRAND.light }, dark: { "cal-brand": BRAND.dark } },
  });
}

const links = document.querySelectorAll<HTMLElement>("[data-book]");
if (links.length) {
  let ready = false;
  const start = () => {
    if (window.Cal) return;
    loadCal();
    document.querySelector(`script[src="${EMBED_SRC}"]`)?.addEventListener("load", () => (ready = true));
  };
  // Load after the page settles so it never slows the first paint
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 3000 });
  else setTimeout(start, 1500);
  // Hovering or focusing a button: start loading now
  links.forEach((a) => {
    a.addEventListener("pointerenter", start, { once: true });
    a.addEventListener("focus", start, { once: true });
  });

  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest("[data-book]");
    if (!a || !ready || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    window.Cal!.ns[NS]("modal", { calLink: CAL_LINK, config: { layout: "month_view", theme: siteTheme() } });
  });
}
