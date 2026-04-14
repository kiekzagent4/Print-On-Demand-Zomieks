/* ------------------------------------------------------------------ *
 *  sidebarConfig — the grouped nav structure for the Website Builder  *
 *  sidebar, extracted from Sidebar.tsx so the data lives in one file  *
 *  and the component stays presentational.                             *
 *                                                                     *
 *  Groups:                                                            *
 *    • Content — what's ON the store (pages / sections / products)    *
 *    • Style   — how it LOOKS (theme / colors / typography)           *
 *    • Store   — operational settings (navigation / seo / settings)   *
 *                                                                     *
 *  Items without a dedicated panel yet are marked `comingSoon` and    *
 *  render in the nav as greyed-out pills (non-clickable, "soon"       *
 *  badge). This preserves the intended hierarchy without shipping     *
 *  fake / placeholder panels.                                         *
 * ------------------------------------------------------------------ */

import type { ActivePanel } from "./types";

export type BuilderNavItem = {
  id: string;
  label: string;
  /** Emoji icon — consistent with existing sidebar; keeps bundle light. */
  icon: string;
  /** Existing ActivePanel this item opens. Null for items not yet
   *  wired to a real panel. */
  opens: ActivePanel | null;
  /** When true, render the item as a disabled "soon" pill. */
  comingSoon?: boolean;
  /** Short tooltip shown when the item is disabled. */
  comingSoonHint?: string;
};

export type BuilderNavSection = {
  section: string;
  items: BuilderNavItem[];
};

export const BUILDER_NAV: BuilderNavSection[] = [
  {
    section: "Content",
    items: [
      {
        id: "pages",
        label: "Pages",
        icon: "\u{1F4C4}",
        opens: null,
        comingSoon: true,
        comingSoonHint: "Multi-page builder is in development — use Sections for now.",
      },
      {
        id: "sections",
        /* "Sections" is a virtual tab that groups hero / footer /
         * effects sub-panels. Clicking it opens the Hero panel first;
         * the in-panel sub-chooser switches between the three. */
        label: "Sections",
        icon: "\u{1F5BC}\uFE0F",
        opens: "hero",
      },
      {
        id: "products",
        label: "Products",
        icon: "\u{1F455}",
        opens: "products",
      },
    ],
  },
  {
    section: "Style",
    items: [
      {
        id: "theme",
        label: "Theme",
        icon: "\u{1F3A8}",
        opens: "template",
      },
      {
        id: "colors",
        label: "Colors",
        icon: "\u{1F3AF}",
        opens: "colors",
      },
      {
        id: "typography",
        label: "Typography",
        icon: "\u{1F520}",
        opens: null,
        comingSoon: true,
        comingSoonHint: "Font controls live inside Theme for now.",
      },
    ],
  },
  {
    section: "Store",
    items: [
      {
        id: "navigation",
        label: "Navigation",
        icon: "\u{1F9ED}",
        opens: null,
        comingSoon: true,
        comingSoonHint: "Menu + header settings live inside Sections \u2192 Hero.",
      },
      {
        id: "seo",
        label: "SEO",
        icon: "\u{1F50D}",
        opens: "seo",
      },
      {
        id: "settings",
        /* "Settings" opens the Footer panel which holds the footer
         * layout + tagline — the closest thing we have to general
         * store settings today. Will get broader once Navigation /
         * general store prefs ship. */
        label: "Settings",
        icon: "\u2699\uFE0F",
        opens: "footer",
      },
    ],
  },
];

/** Panels that belong to the "Sections" virtual group — any of these
 *  being active means the Sections nav item should render as active. */
export const SECTION_PANELS: ActivePanel[] = ["hero", "footer", "effects"];

/** Sub-tabs shown inside the panel area when a Sections sub-panel is
 *  active. Effects is paid-theme-only; the caller filters it out for
 *  free themes. */
export const SECTION_SUB_TABS: { id: Exclude<ActivePanel, null>; label: string; paidOnly?: boolean }[] = [
  { id: "hero",    label: "Hero" },
  { id: "footer",  label: "Footer" },
  { id: "effects", label: "Effects", paidOnly: true },
];
