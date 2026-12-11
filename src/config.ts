/**
 * Site-wide settings. Change something here once and every page updates.
 */
export const SITE = {
  name: "Foreground",
  tagline: "From overlooked to the foreground of local search.",
  email: "hello@foregroundagency.com",
  /** Cal.com event the "Book a free call" buttons open */
  bookingUrl: "https://cal.com/foregroundagency/30min",
  /** Default description for link previews and search results */
  description:
    "We help med spas get found, look the part and get booked: websites, Google ranking, reviews and booking.",
  /** Share image for link previews (in /public) */
  ogImage: "assets/img/brand/og-image.png",
} as const;

/**
 * Launch switch.
 *   live: false  -> the deployed site shows the coming soon page on every URL
 *                   (npm run dev still shows the real site so you can keep building)
 *   live: true   -> the real site goes out
 * comingSoon picks the design for desktop and for phones (under 810px wide):
 * "spotlight" | "search" | "focus" | "marquee" (preview them all at /coming-soon/).
 */
export const LAUNCH = {
  live: false,
  comingSoon: { desktop: "search", mobile: "spotlight" },
} as const;

export type ComingSoonVariant = "spotlight" | "search" | "focus" | "marquee";

export type NavLink = { id: string; label: string; href: string };

export const NAV_LINKS: NavLink[] = [
  { id: "home", label: "Home", href: "" },
  { id: "services", label: "Services", href: "services/" },
  { id: "about", label: "About Us", href: "about-us/" },
  { id: "case-studies", label: "Case Studies", href: "case-studies/" },
];

export const HEADER_CTA = { label: "Contact us", href: "contact/" };

export const FOOTER_COLUMNS: { title: string; links: Omit<NavLink, "id">[] }[] = [
  {
    title: "Company",
    links: [
      { label: "Services", href: "services/" },
      { label: "Case Studies", href: "case-studies/" },
      { label: "About Us", href: "about-us/" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "legal/privacy-policy/" },
      { label: "Cookie Policy", href: "legal/cookie-policy/" },
      { label: "Terms of Service", href: "legal/terms-of-service/" },
    ],
  },
];

// TODO: swap in the real profile URLs
export const SOCIALS = [
  { label: "X", href: "https://x.com", icon: "x" },
  { label: "Instagram", href: "https://instagram.com", icon: "instagram" },
  { label: "LinkedIn", href: "https://linkedin.com", icon: "linkedin" },
] as const;
