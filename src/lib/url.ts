/**
 * Build an internal link that works with or without a `base` path.
 *
 *   url()                -> "/"            (home)
 *   url("services/")     -> "/services/"
 *
 * The site lives at the domain root (foregroundagency.com). If it's ever served
 * from a sub-path again, set `base` in astro.config.mjs and every link built
 * with url() picks up the prefix automatically.
 */
export function url(path = ""): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}/${path.replace(/^\//, "")}`;
}

/** Same as url(), for files in /public (images, icons). */
export const asset = url;
