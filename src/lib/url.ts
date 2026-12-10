/**
 * Build an internal link that works with or without a `base` path.
 *
 *   url()                -> "/foreground-site/"        (home)
 *   url("services/")     -> "/foreground-site/services/"
 *
 * Today the site lives at foregroundagency.github.io/foreground-site, so every
 * internal link needs that prefix. After the domain cutover `base` goes away
 * and these return "/services/" etc. with no other code changes.
 */
export function url(path = ""): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}/${path.replace(/^\//, "")}`;
}

/** Same as url(), for files in /public (images, icons). */
export const asset = url;
