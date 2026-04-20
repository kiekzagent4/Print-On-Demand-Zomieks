import { useState, useEffect, useMemo, useCallback, type ReactNode, type SVGProps } from "react";
import { NavLink, Outlet, useLocation, Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useDashboard } from "../context/DashboardContext";
import { NotificationBell } from "../components/NotificationBell";
import { SubscriptionBanner } from "../components/SubscriptionBanner";
import { EmailVerifyBanner } from "../components/EmailVerifyBanner";
import { MobileBottomSheet } from "../components/MobileBottomSheet";
import { FloatingActionButton } from "../components/FloatingActionButton";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { MobileBottomNav } from "../components/MobileBottomNav";
import { initTheme } from "../lib/theme";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import { KeyboardShortcutsModal } from "../components/KeyboardShortcutsModal";
import { AgplSourceLink } from "../components/AgplSourceLink";

type NavIconProps = SVGProps<SVGSVGElement>;
type NavItem = {
  to: string;
  icon: (props: NavIconProps) => ReactNode;
  label: string;
  end?: boolean;
  /** When true, the item is hidden behind the desktop "More" disclosure
   *  and excluded from the mobile bottom nav's primary slots. Only used
   *  by the admin nav (seller nav is grouped into sections instead). */
  secondary?: boolean;
};

/** Seller sidebar is grouped into sections with labels so the sidebar
 *  reads as a curated hierarchy (Primary → Growth → Business) instead
 *  of one long flat list. Admin nav stays flat since its 17 items are
 *  already ordered by workflow. */
type NavSection = {
  section: string;
  items: NavItem[];
};

function SidebarGlyph({ children, ...props }: NavIconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

const OverviewIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M4 19h16" />
    <path d="M7 16v-5" />
    <path d="M12 16V9" />
    <path d="M17 16V5" />
  </SidebarGlyph>
);

const ProductIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M12 4L5 8l7 4 7-4-7-4Z" />
    <path d="M5 8v8l7 4 7-4V8" />
    <path d="M12 12v8" />
  </SidebarGlyph>
);

const OrdersIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M8 7h8" />
    <path d="M8 11h8" />
    <path d="M8 15h5" />
    <rect x="4" y="3" width="16" height="18" rx="3" />
  </SidebarGlyph>
);

const StoreIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M5 9.5h14" />
    <path d="M6 9.5V18a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5" />
    <path d="M4 9.5 5.5 5h13L20 9.5" />
    <path d="M10 14h4" />
  </SidebarGlyph>
);

const AnalyticsIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M4 19h16" />
    <path d="m6 15 4-4 3 3 5-6" />
    <path d="M18 8h-3" />
  </SidebarGlyph>
);

const WalletIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M4 8a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
    <path d="M4 9h15" />
    <circle cx="16" cy="13" r="1" />
  </SidebarGlyph>
);

const ShieldIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M12 3 5 6v5c0 4.8 2.8 7.8 7 10 4.2-2.2 7-5.2 7-10V6l-7-3Z" />
    <path d="m9.5 12 1.5 1.5 3.5-3.5" />
  </SidebarGlyph>
);

const TagIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M11 4H6a2 2 0 0 0-2 2v5l8 8 8-8-8-8Z" />
    <circle cx="8" cy="8" r="1" />
  </SidebarGlyph>
);

const ClipboardIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <rect x="6" y="4" width="12" height="16" rx="2" />
    <path d="M9 4.5h6" />
    <path d="M9 10h6" />
    <path d="M9 14h4" />
  </SidebarGlyph>
);

const FileIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M14 3H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9l-4-6Z" />
    <path d="M14 3v6h4" />
    <path d="M9 13h6" />
    <path d="M9 17h6" />
  </SidebarGlyph>
);

const ShareIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
  </SidebarGlyph>
);

const SettingsIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1 1 0 0 0 .2 1.1l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1 1 0 0 0-1.1-.2 1 1 0 0 0-.6.9V20a2 2 0 1 1-4 0v-.1a1 1 0 0 0-.7-.9 1 1 0 0 0-1.1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1 1 0 0 0 .2-1.1 1 1 0 0 0-.9-.6H4a2 2 0 1 1 0-4h.1a1 1 0 0 0 .9-.7 1 1 0 0 0-.2-1.1l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1 1 0 0 0 1.1.2h.1a1 1 0 0 0 .6-.9V4a2 2 0 1 1 4 0v.1a1 1 0 0 0 .6.9 1 1 0 0 0 1.1-.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1 1 0 0 0-.2 1.1v.1a1 1 0 0 0 .9.6H20a2 2 0 1 1 0 4h-.1a1 1 0 0 0-.9.6Z" />
  </SidebarGlyph>
);

const MailIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <rect x="4" y="6" width="16" height="12" rx="2" />
    <path d="m5 8 7 5 7-5" />
  </SidebarGlyph>
);

const CardIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <path d="M3 10h18" />
    <path d="M7 14h3" />
  </SidebarGlyph>
);

const LinkIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M10 13a5 5 0 0 0 7.1 0l1.4-1.4a5 5 0 0 0-7.1-7.1L10 5.9" />
    <path d="M14 11a5 5 0 0 0-7.1 0l-1.4 1.4a5 5 0 1 0 7.1 7.1L14 18.1" />
  </SidebarGlyph>
);

const PrinterIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M6 9V2h12v7" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </SidebarGlyph>
);

const LogoutIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M14 7V5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-2" />
    <path d="M10 12h10" />
    <path d="m17 8 4 4-4 4" />
  </SidebarGlyph>
);

const ChevronLeftIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="m15 18-6-6 6-6" />
  </SidebarGlyph>
);

const ChevronRightIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="m9 6 6 6-6 6" />
  </SidebarGlyph>
);

const MenuIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M4 7h16" />
    <path d="M4 12h16" />
    <path d="M4 17h16" />
  </SidebarGlyph>
);

const PlusIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </SidebarGlyph>
);

const UsersIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </SidebarGlyph>
);

const CrownIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M2 20h20L19 8l-5 6-2-8-2 8-5-6L2 20z" />
    <path d="M5 20v1h14v-1" />
  </SidebarGlyph>
);

const SparklesIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z" />
    <path d="M19 14l.75 2.25L22 17l-2.25.75L19 20l-.75-2.25L16 17l2.25-.75L19 14Z" />
  </SidebarGlyph>
);

const TrophyIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <path d="M8 21h8" />
    <path d="M12 17v4" />
    <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
    <path d="M7 7H4a1 1 0 0 0-1 1v1a3 3 0 0 0 3 3h1" />
    <path d="M17 7h3a1 1 0 0 1 1 1v1a3 3 0 0 1-3 3h-1" />
  </SidebarGlyph>
);

/* ------------------------------------------------------------------ *
 *  Seller sidebar — 3 grouped sections.                               *
 *                                                                     *
 *  The old flat list of 12 items made the sidebar read as a menu bar. *
 *  Grouping into Primary / Growth / Business gives sellers a clear    *
 *  mental map ("where's my storefront?" → Primary, "how do I grow?"   *
 *  → Growth, "where's the money stuff?" → Business) and lets the      *
 *  first-sale workflow live at the top where eyes land first.         *
 *                                                                     *
 *  Routes dropped from the sidebar (still accessible by URL):         *
 *   /dashboard/design-hub  — niche, power-user feature                 *
 *   /dashboard/plans       — billing lives inside Settings anyway      *
 * ------------------------------------------------------------------ */
const SELLER_NAV: NavSection[] = [
  {
    section: "Primary",
    items: [
      { to: "/dashboard", icon: OverviewIcon, label: "Overview", end: true },
      { to: "/dashboard/products", icon: ProductIcon, label: "Products" },
      { to: "/dashboard/storefront", icon: StoreIcon, label: "Website Builder" },
    ],
  },
  {
    section: "Growth",
    items: [
      { to: "/dashboard/analytics", icon: AnalyticsIcon, label: "Analytics" },
      { to: "/dashboard/affiliate", icon: ShareIcon, label: "Affiliate" },
      { to: "/dashboard/competitions", icon: TrophyIcon, label: "Competitions" },
    ],
  },
  {
    section: "Business",
    items: [
      { to: "/dashboard/sales", icon: OrdersIcon, label: "Sales" },
      { to: "/dashboard/finances", icon: WalletIcon, label: "Finances" },
      { to: "/dashboard/kyc", icon: ClipboardIcon, label: "Verification" },
      { to: "/dashboard/settings", icon: SettingsIcon, label: "Settings" },
    ],
  },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", icon: ShieldIcon, label: "Admin Home", end: true },
  { to: "/admin/templates", icon: ProductIcon, label: "POD Products" },
  { to: "/admin/kyc", icon: ClipboardIcon, label: "KYC Review" },
  { to: "/admin/users", icon: UsersIcon, label: "Sellers" },
  { to: "/admin/orders", icon: OrdersIcon, label: "Orders & Print" },
  { to: "/admin/policies", icon: FileIcon, label: "Policies" },
  { to: "/admin/settings", icon: SettingsIcon, label: "Settings" },
  { to: "/admin/settings/email", icon: MailIcon, label: "Email Settings" },
  { to: "/admin/settings/ozow", icon: CardIcon, label: "Ozow Settings" },
  { to: "/admin/themes", icon: StoreIcon, label: "Theme Marketplace" },
  { to: "/admin/affiliate", icon: ShareIcon, label: "Affiliate Program" },
  // [PARTNER FEATURE HIDDEN] — see docs/PARTNER_FEATURE.md to reactivate
  // { to: "/admin/partners", icon: PrinterIcon, label: "Print Partners" },
  // { to: "/admin/partner-analytics", icon: AnalyticsIcon, label: "Partner Analytics" },
  { to: "/admin/competitions", icon: TrophyIcon, label: "Competitions" },
  { to: "/admin/design-hub", icon: TagIcon, label: "Design Hub" },
  { to: "/admin/finances", icon: WalletIcon, label: "Finances" },
  { to: "/admin/analytics", icon: AnalyticsIcon, label: "Analytics" },
  { to: "/admin/ledger", icon: WalletIcon, label: "Ledger" },
  { to: "/admin/withdrawals", icon: CardIcon, label: "Withdrawals" },
  // { to: "/admin/partner-withdrawals", icon: CardIcon, label: "Partner Withdrawals" }, // [PARTNER FEATURE HIDDEN]
  { to: "/admin/admin-users", icon: UsersIcon, label: "Admin Users" },
  { to: "/admin/sandbox", icon: SparklesIcon, label: "Sandbox Demo" },
];

/* ---- Mobile: 4 primary tabs + "More" -------------------------------- */
const MoreIcon = (props: NavIconProps) => (
  <SidebarGlyph {...props}>
    <circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none" />
  </SidebarGlyph>
);

/** Primary tabs shown in the mobile bottom bar (max 4 + More) */
const SELLER_PRIMARY_PATHS = ["/dashboard", "/dashboard/products", "/dashboard/sales", "/dashboard/storefront"];
const ADMIN_PRIMARY_PATHS = ["/admin", "/admin/orders", "/admin/users", "/admin/settings"];

/** Pages for swipe navigation (ordered) */
const SELLER_SWIPE_PAGES = [
  "/dashboard",
  "/dashboard/competitions",
  "/dashboard/products",
  "/dashboard/storefront",
  "/dashboard/analytics",
  "/dashboard/finances",
  "/dashboard/kyc",
  "/dashboard/settings",
];
const ADMIN_SWIPE_PAGES = [
  "/admin",
  "/admin/templates",
  "/admin/kyc",
  "/admin/users",
  "/admin/orders",
  "/admin/settings",
];

const PAGE_META: Record<string, { title: string; breadcrumb?: string[] }> = {
  "/dashboard": { title: "Overview" },
  "/dashboard/products": { title: "Products", breadcrumb: ["Dashboard", "Products"] },
  "/dashboard/collections": { title: "Collections", breadcrumb: ["Dashboard", "Collections"] },
  "/dashboard/products/design": { title: "Design Tool", breadcrumb: ["Dashboard", "Products", "Design"] },
  "/dashboard/sales": { title: "Sales", breadcrumb: ["Dashboard", "Sales"] },
  "/dashboard/storefront": { title: "Store", breadcrumb: ["Dashboard", "Store"] },
  "/dashboard/analytics": { title: "Analytics", breadcrumb: ["Dashboard", "Analytics"] },
  "/dashboard/finances": { title: "Earnings", breadcrumb: ["Dashboard", "Earnings"] },
  "/dashboard/affiliate": { title: "Affiliate Program", breadcrumb: ["Dashboard", "Affiliate"] },
  "/admin/affiliate": { title: "Affiliate Management", breadcrumb: ["Admin", "Affiliate"] },
  "/dashboard/settings": { title: "Settings", breadcrumb: ["Dashboard", "Settings"] },
  "/dashboard/kyc": { title: "Verification", breadcrumb: ["Dashboard", "Verification"] },
  "/dashboard/design-hub": { title: "Design Hub", breadcrumb: ["Dashboard", "Design Hub"] },
  "/admin": { title: "Admin Dashboard" },
  "/admin/products": { title: "POD Products", breadcrumb: ["Admin", "POD Products"] },
  "/admin/kyc": { title: "KYC Review", breadcrumb: ["Admin", "KYC Review"] },
  "/admin/orders": { title: "Orders & Print Files", breadcrumb: ["Admin", "Orders"] },
  "/admin/policies": { title: "Policies", breadcrumb: ["Admin", "Policies"] },
  "/admin/settings": { title: "Platform Settings", breadcrumb: ["Admin", "Settings"] },
  "/admin/settings/email": { title: "Email Settings", breadcrumb: ["Admin", "Settings", "Email"] },
  "/admin/settings/ozow": { title: "Ozow Settings", breadcrumb: ["Admin", "Settings", "Ozow"] },
  "/admin/users": { title: "Seller Management", breadcrumb: ["Admin", "Sellers"] },
  "/admin/templates": { title: "POD Products", breadcrumb: ["Admin", "POD Products"] },
  "/admin/themes": { title: "Theme Marketplace", breadcrumb: ["Admin", "Themes"] },
  // "/admin/partner-analytics": { title: "Partner Analytics", breadcrumb: ["Admin", "Partner Analytics"] }, // [PARTNER FEATURE HIDDEN]
  "/dashboard/competitions": { title: "Competitions", breadcrumb: ["Dashboard", "Competitions"] },
  "/admin/competitions": { title: "Competitions", breadcrumb: ["Admin", "Competitions"] },
  "/admin/finances": { title: "Platform Finances", breadcrumb: ["Admin", "Finances"] },
  "/admin/analytics": { title: "Platform Analytics", breadcrumb: ["Admin", "Analytics"] },
  "/admin/ledger": { title: "Platform Ledger", breadcrumb: ["Admin", "Ledger"] },
  "/admin/withdrawals": { title: "Withdrawals", breadcrumb: ["Admin", "Withdrawals"] },
  "/admin/design-hub": { title: "Design Hub", breadcrumb: ["Admin", "Design Hub"] },
  // "/admin/partner-withdrawals": { title: "Partner Withdrawals", breadcrumb: ["Admin", "Partner Withdrawals"] }, // [PARTNER FEATURE HIDDEN]
  "/admin/admin-users": { title: "Admin Users", breadcrumb: ["Admin", "Admin Users"] },
  "/admin/sandbox": { title: "Sandbox Demo", breadcrumb: ["Admin", "Sandbox Demo"] },
};

function getGreeting(name: string): string {
  const h = new Date().getHours();
  const first = name.split(" ")[0];
  if (h < 12) return `Good morning, ${first}`;
  if (h < 17) return `Good afternoon, ${first}`;
  return `Good evening, ${first}`;
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  /** Sidebar collapse — persisted so the seller's preference survives a
   *  refresh. Mirrors the Linear/Stripe pattern. */
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("zomieks_sidebar_collapsed") === "1";
  });
  useEffect(() => {
    try { localStorage.setItem("zomieks_sidebar_collapsed", collapsed ? "1" : "0"); } catch { /* ignore */ }
  }, [collapsed]);
  /** Per-visit override for the design-tool route. The canvas needs all
   *  available horizontal space, so we collapse on first entry — but if
   *  the seller manually expands while on the route, honour that for
   *  the rest of the visit. Reset to null whenever the route changes,
   *  so leaving + re-entering re-collapses. The user's stored
   *  `collapsed` preference is never written by this override. */
  const [designToolOverride, setDesignToolOverride] = useState<boolean | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  /** Desktop "More" disclosure for secondary nav items. Persisted so a
   *  seller who's been using a secondary route doesn't have to re-expand
   *  it on every load. */
  const [sidebarMoreOpen, setSidebarMoreOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("zomieks_sidebar_more") === "1";
  });
  useEffect(() => {
    try { localStorage.setItem("zomieks_sidebar_more", sidebarMoreOpen ? "1" : "0"); } catch { /* ignore */ }
  }, [sidebarMoreOpen]);
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth <= 768);
  const shortcuts = useKeyboardShortcuts(() => setShowShortcuts(true));
  useEffect(() => { initTheme(); }, []);

  // Mobile detection
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (!e.matches) setMoreSheetOpen(false);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  // Close mobile sidebar + more sheet on route change
  useEffect(() => {
    setMobileOpen(false);
    setMoreSheetOpen(false);
  }, [location.pathname]);

  // Swipe navigation for mobile
  const swipeStartRef = { x: 0, y: 0 };
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (!isMobile) return;
    swipeStartRef.x = e.touches[0].clientX;
    swipeStartRef.y = e.touches[0].clientY;
  }, [isMobile]);
  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!isMobile) return;
    const dx = e.changedTouches[0].clientX - swipeStartRef.x;
    const dy = Math.abs(e.changedTouches[0].clientY - swipeStartRef.y);
    if (dy > 60 || Math.abs(dx) < 80) return;
    const pages = user?.role === "admin" ? ADMIN_SWIPE_PAGES : SELLER_SWIPE_PAGES;
    const idx = pages.findIndex((p) => location.pathname === p);
    if (idx === -1) return;
    if (dx > 0 && idx > 0) navigate(pages[idx - 1]);
    else if (dx < 0 && idx < pages.length - 1) navigate(pages[idx + 1]);
  }, [isMobile, location.pathname, navigate, user?.role]);

  const greeting = useMemo(() => user ? getGreeting(user.name) : "", [user?.name]);

  if (!user) return null;

  const isAdmin = user.role === "admin";

  /**
   * Wrap logout() with an explicit hard navigation. Three reasons:
   *   1. Immediate UX — the user sees the login page without a stale-dashboard
   *      flash while ProtectedRoute re-renders.
   *   2. Hard reload (window.location) discards ALL React state, including
   *      anything other contexts may have cached (cart, dashboard VM, etc.).
   *   3. If the server cookie clear was slow/offline, the hard reload forces
   *      a fresh session check on mount — so any stale session re-hydration
   *      can't silently re-log the user in.
   */
  const handleSignOut = useCallback(async () => {
    await logout();
    const target = isAdmin ? "/admin/login" : "/login";
    window.location.href = target;
  }, [logout, isAdmin]);
  /* Flat list — used by the mobile bottom nav, FAB, and swipe pages.
     Sidebar render below uses SELLER_NAV directly when !isAdmin so it
     can iterate the grouped sections + render section headings. */
  const navItems: NavItem[] = isAdmin
    ? ADMIN_NAV
    : SELLER_NAV.flatMap((s) => s.items);

  const breadcrumbLinks: Record<string, string> = {
    "Dashboard": "/dashboard",
    "Admin": "/admin",
    "Products": isAdmin ? "/admin/products" : "/dashboard/products",
    "Orders": "/admin/orders",
    "Store": "/dashboard/storefront",
    /* legacy label kept as fallback for crumbs that still use it */
    "Website Builder": "/dashboard/storefront",
    "Analytics": "/dashboard/analytics",
    "Earnings": "/dashboard/finances",
    "Finances": "/dashboard/finances",
    "Settings": isAdmin ? "/admin/settings" : "/dashboard/settings",
    "Product Pricing": "/admin/products",
    "KYC Review": "/admin/kyc",
    "Policies": "/admin/policies",
    "Email": "/admin/settings/email",
    "Ozow": "/admin/settings/ozow",
    "Sellers": "/admin/users",
    "Templates": "/admin/templates",
    "Themes": "/admin/themes",
    // "Print Partners": "/admin/partners", // [PARTNER FEATURE HIDDEN]
  };
  const pageMeta = PAGE_META[location.pathname] ?? { title: "Dashboard" };
  const isDesignToolPage = location.pathname === "/dashboard/products/design";
  const isWebsiteBuilderPage = location.pathname === "/dashboard/storefront";
  const isFullBleedPage = isDesignToolPage || isWebsiteBuilderPage;
  const isOverview = location.pathname === "/dashboard" || location.pathname === "/admin";

  /* Effective collapse state. On the design-tool route, collapse by
     default (canvas needs the space) but allow the in-visit override
     to win. Everywhere else, the user's stored preference applies. */
  const effectiveCollapsed = isDesignToolPage
    ? (designToolOverride ?? true)
    : collapsed;
  /* Reset the design-tool override whenever the route changes, so
     leaving + coming back re-collapses cleanly. */
  useEffect(() => {
    if (!isDesignToolPage) setDesignToolOverride(null);
  }, [isDesignToolPage]);

  return (
    <div className="dashboard-layout">
      {/* Skip to main content link */}
      <a href="#main-content" className="sr-only" style={{
        position: "absolute", left: "-9999px", top: "auto", width: "1px", height: "1px", overflow: "hidden",
        zIndex: 10000,
      }} onFocus={(e) => {
        e.currentTarget.style.position = "fixed";
        e.currentTarget.style.top = "8px";
        e.currentTarget.style.left = "8px";
        e.currentTarget.style.width = "auto";
        e.currentTarget.style.height = "auto";
        e.currentTarget.style.padding = "12px 24px";
        e.currentTarget.style.background = "var(--gradient-primary, linear-gradient(135deg, #7b2cbf, #6366f1))";
        e.currentTarget.style.color = "white";
        e.currentTarget.style.borderRadius = "8px";
        e.currentTarget.style.fontWeight = "700";
        e.currentTarget.style.textDecoration = "none";
      }} onBlur={(e) => {
        e.currentTarget.style.position = "absolute";
        e.currentTarget.style.left = "-9999px";
        e.currentTarget.style.width = "1px";
        e.currentTarget.style.height = "1px";
      }}>
        Skip to main content
      </a>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="sidebar-overlay sidebar-overlay--visible"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${effectiveCollapsed ? "sidebar--collapsed" : ""}`} role="navigation" aria-label="Dashboard navigation">
        <div className="sidebar__header">
          <div className="sidebar__brand">
            <div className="sidebar__logo">
              {effectiveCollapsed ? (
                <span style={{ background: "var(--gradient-primary)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Z</span>
              ) : (
                <span style={{ background: "var(--gradient-primary)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Zomieks</span>
              )}
            </div>
            {!effectiveCollapsed && (
              <div className="sidebar__eyebrow">
                {isAdmin ? "Admin console" : "Creator workspace"}
              </div>
            )}
          </div>
          <button
            type="button"
            className="sidebar__toggle"
            onClick={() => {
              /* On the design tool, the toggle flips the visit-only
                 override (so we don't fight the route auto-collapse
                 next time). Everywhere else it flips the persisted
                 preference. */
              if (isDesignToolPage) {
                setDesignToolOverride(!effectiveCollapsed);
              } else {
                setCollapsed(!collapsed);
              }
            }}
            title={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {effectiveCollapsed ? (
              <ChevronRightIcon className="sidebar__toggle-icon" />
            ) : (
              <ChevronLeftIcon className="sidebar__toggle-icon" />
            )}
          </button>
        </div>

        <nav className="sidebar__nav">
          {/* ---- Create Design CTA ----
               Lives ABOVE the nav so it's the first thing sellers see —
               the whole dashboard exists to get them to click this
               button. Full-width gradient with purple shadow, collapses
               to an icon-only square in collapsed mode. */}
          {!isAdmin && (
            <Link
              to="/dashboard/products/design"
              className="sidebar__quick-create"
              title={effectiveCollapsed ? "Create Design" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: effectiveCollapsed ? "center" : "flex-start",
                gap: effectiveCollapsed ? 0 : 10,
                margin: "4px 0 14px",
                padding: effectiveCollapsed ? "10px" : "10px 14px",
                borderRadius: 12,
                background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                color: "white",
                fontSize: "0.88rem",
                fontWeight: 700,
                textDecoration: "none",
                transition: "transform 0.2s ease, box-shadow 0.2s ease",
                boxShadow: "0 6px 20px rgba(124, 58, 237, 0.28)",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 10px 26px rgba(124, 58, 237, 0.38)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = "0 6px 20px rgba(124, 58, 237, 0.28)"; }}
            >
              <PlusIcon style={{ width: 16, height: 16 }} />
              {!effectiveCollapsed && <span>Create Design</span>}
            </Link>
          )}

          {(() => {
            /* Shared link renderer — used for both the seller grouped
               sections and the flat admin list. Keeping the renderer
               identical means the active-pill layout animation + the
               competition glow behave the same in both contexts. */
            const renderItem = (item: NavItem) => {
              const Icon = item.icon;
              const isCompetition = item.label === "Competitions";
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `sidebar__link${isActive ? " sidebar__link--active" : ""}${isCompetition ? " sidebar__link--competition" : ""}`
                  }
                  title={effectiveCollapsed ? item.label : undefined}
                  style={isCompetition ? {
                    animation: "competitionGlow 3s ease-in-out infinite",
                    fontWeight: 700,
                  } : undefined}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.div
                          className="sidebar__link-active-pill"
                          layoutId="sidebar-active"
                          transition={{ type: "spring", stiffness: 380, damping: 30 }}
                        />
                      )}
                      <span className="sidebar__link-icon" style={isCompetition ? { color: "#FFD700" } : undefined}>
                        <Icon className="sidebar__link-glyph" />
                      </span>
                      {!effectiveCollapsed && (
                        <span style={isCompetition ? {
                          background: "linear-gradient(90deg, #FFD700, #FF6B6B, #7B2CBF, #00E5FF, #FFD700)",
                          backgroundSize: "200% 100%",
                          WebkitBackgroundClip: "text",
                          WebkitTextFillColor: "transparent",
                          animation: "competitionTextShift 3s ease-in-out infinite",
                        } : undefined}>
                          {item.label}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            };

            /* Seller: grouped sections with subtle section labels + extra
               spacing between groups. Admin: flat list (17 items already
               workflow-ordered; grouping them would just add noise). */
            if (!isAdmin) {
              return (
                <>
                  {SELLER_NAV.map((group, idx) => (
                    <div
                      key={group.section}
                      style={{
                        marginTop: idx === 0 ? 0 : effectiveCollapsed ? 12 : 18,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      {!effectiveCollapsed && (
                        <div
                          className="sidebar__section-label"
                          style={{
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            color: "#94a3b8",
                            padding: "0 8px 6px",
                          }}
                        >
                          {group.section}
                        </div>
                      )}
                      {group.items.map(renderItem)}
                    </div>
                  ))}
                </>
              );
            }

            /* Admin — render flat, preserving the existing primary +
               "More" disclosure behaviour so admin muscle memory is
               intact (admins open the More disclosure once and get a
               stable 17-item list). */
            const primary = navItems.filter((i) => !i.secondary);
            const secondary = navItems.filter((i) => i.secondary);
            const hasSecondary = secondary.length > 0;
            const isSecondaryActive = secondary.some(
              (i) => location.pathname === i.to || location.pathname.startsWith(i.to + "/"),
            );
            return (
              <>
                {!effectiveCollapsed && (
                  <div className="sidebar__section-label">Administration</div>
                )}
                {primary.map(renderItem)}

                {hasSecondary && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSidebarMoreOpen((v) => !v)}
                      className={`sidebar__link${isSecondaryActive ? " sidebar__link--active" : ""}`}
                      aria-expanded={sidebarMoreOpen}
                      aria-controls="sidebar-more-group"
                      title={effectiveCollapsed ? "More" : undefined}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        width: "100%",
                        textAlign: "left",
                        font: "inherit",
                      }}
                    >
                      <span className="sidebar__link-icon" aria-hidden style={{ display: "inline-flex" }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="5" cy="12" r="1.5" />
                          <circle cx="12" cy="12" r="1.5" />
                          <circle cx="19" cy="12" r="1.5" />
                        </svg>
                      </span>
                      {!effectiveCollapsed && (
                        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "space-between", flex: 1 }}>
                          More
                          <span aria-hidden style={{ fontSize: "0.7rem", opacity: 0.7, transition: "transform 150ms ease", transform: sidebarMoreOpen ? "rotate(90deg)" : "none" }}>
                            ›
                          </span>
                        </span>
                      )}
                    </button>
                    {sidebarMoreOpen && (
                      <div
                        id="sidebar-more-group"
                        style={{ display: "flex", flexDirection: "column", paddingLeft: effectiveCollapsed ? 0 : 4, gap: 0 }}
                      >
                        {secondary.map(renderItem)}
                      </div>
                    )}
                  </>
                )}
              </>
            );
          })()}


          {/* Store link for sellers */}
          {!isAdmin && user.storeSlug && (
            <>
              {!effectiveCollapsed && <div className="sidebar__section-label">Your Store</div>}
              <a
                href={`/store/${user.storeSlug}`}
                className="sidebar__link"
                title={effectiveCollapsed ? `Store: ${user.storeSlug}` : undefined}
                style={{ fontSize: effectiveCollapsed ? "1rem" : "0.8rem" }}
              >
                <span className="sidebar__link-icon">
                  <LinkIcon className="sidebar__link-glyph" />
                </span>
                {!effectiveCollapsed && <span>/store/{user.storeSlug}</span>}
              </a>
            </>
          )}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__user">
            <div className="sidebar__avatar" style={{
              background: "var(--gradient-primary)",
              color: "white",
              fontWeight: 700,
            }}>
              {user.name.charAt(0).toUpperCase()}
            </div>
            {!effectiveCollapsed && (
              <div className="sidebar__user-info">
                <div className="sidebar__user-name">{user.name}</div>
                <div className="sidebar__user-role">{user.role}</div>
              </div>
            )}
          </div>
          {!effectiveCollapsed && (
            <button
              type="button"
              className="sidebar__logout-btn"
              onClick={handleSignOut}
            >
              <LogoutIcon className="sidebar__action-icon" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* ============= Mobile Native Bottom Nav ============= */}
      {isMobile && (
        <>
          <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
            {(() => {
              const primaryPaths = isAdmin ? ADMIN_PRIMARY_PATHS : SELLER_PRIMARY_PATHS;
              const primaryItems = navItems.filter((item) => primaryPaths.includes(item.to));
              const moreItems = navItems.filter((item) => !primaryPaths.includes(item.to));
              const isMoreActive = moreItems.some(
                (item) => location.pathname === item.to || location.pathname.startsWith(item.to + "/"),
              );
              return (
                <>
                  {primaryItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.end
                      ? location.pathname === item.to
                      : location.pathname === item.to || location.pathname.startsWith(item.to + "/");
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className="mobile-bottom-nav__tab"
                        style={{ WebkitTapHighlightColor: "transparent" }}
                      >
                        <motion.div
                          className="mobile-bottom-nav__icon-wrap"
                          animate={{
                            scale: isActive ? 1 : 0.9,
                            backgroundColor: isActive
                              ? "rgba(124, 58, 237, 0.12)"
                              : "transparent",
                          }}
                          transition={{ type: "spring", stiffness: 400, damping: 20 }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 40,
                            height: 32,
                            borderRadius: 16,
                          }}
                        >
                          <Icon
                            style={{
                              width: 22,
                              height: 22,
                              color: isActive ? "#7c3aed" : "#94a3b8",
                              transition: "color 0.15s",
                            }}
                          />
                        </motion.div>
                        <span
                          style={{
                            fontSize: "0.65rem",
                            fontWeight: isActive ? 700 : 500,
                            color: isActive ? "#7c3aed" : "#94a3b8",
                            marginTop: 2,
                            transition: "color 0.15s, font-weight 0.15s",
                          }}
                        >
                          {item.label.length > 10 ? item.label.split(" ")[0] : item.label}
                        </span>
                      </NavLink>
                    );
                  })}
                  {/* More tab */}
                  <button
                    type="button"
                    className="mobile-bottom-nav__tab"
                    onClick={() => setMoreSheetOpen(true)}
                    style={{ WebkitTapHighlightColor: "transparent" }}
                  >
                    <motion.div
                      className="mobile-bottom-nav__icon-wrap"
                      animate={{
                        scale: isMoreActive || moreSheetOpen ? 1 : 0.9,
                        backgroundColor: isMoreActive || moreSheetOpen
                          ? "rgba(124, 58, 237, 0.12)"
                          : "transparent",
                      }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 40,
                        height: 32,
                        borderRadius: 16,
                      }}
                    >
                      <MoreIcon
                        style={{
                          width: 22,
                          height: 22,
                          color: isMoreActive || moreSheetOpen ? "#7c3aed" : "#94a3b8",
                        }}
                      />
                    </motion.div>
                    <span
                      style={{
                        fontSize: "0.65rem",
                        fontWeight: isMoreActive || moreSheetOpen ? 700 : 500,
                        color: isMoreActive || moreSheetOpen ? "#7c3aed" : "#94a3b8",
                        marginTop: 2,
                      }}
                    >
                      More
                    </span>
                  </button>
                </>
              );
            })()}
          </nav>

          {/* More sheet */}
          <MobileBottomSheet
            open={moreSheetOpen}
            onDismiss={() => setMoreSheetOpen(false)}
            snapPoints={[0.45, 0.75]}
            title="More"
            zIndex={300}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {navItems
                .filter((item) => !(isAdmin ? ADMIN_PRIMARY_PATHS : SELLER_PRIMARY_PATHS).includes(item.to))
                .map((item) => {
                  const Icon = item.icon;
                  const isActive = item.end
                    ? location.pathname === item.to
                    : location.pathname === item.to || location.pathname.startsWith(item.to + "/");
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMoreSheetOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "12px 8px",
                        borderRadius: 12,
                        textDecoration: "none",
                        color: isActive ? "#7c3aed" : "#334155",
                        background: isActive ? "rgba(124,58,237,0.06)" : "transparent",
                        fontWeight: isActive ? 600 : 400,
                        fontSize: "0.95rem",
                        transition: "background 0.15s",
                      }}
                    >
                      <Icon style={{ width: 22, height: 22, flexShrink: 0 }} />
                      <span>{item.label}</span>
                      {isActive && (
                        <div
                          style={{
                            marginLeft: "auto",
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            background: "#7c3aed",
                          }}
                        />
                      )}
                    </NavLink>
                  );
                })}
              {/* Sign Out in More sheet */}
              <div style={{ borderTop: "1px solid rgba(0,0,0,0.06)", marginTop: 8, paddingTop: 8 }}>
                <button
                  type="button"
                  onClick={handleSignOut}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "12px 8px",
                    borderRadius: 12,
                    border: "none",
                    background: "transparent",
                    color: "#ef4444",
                    fontSize: "0.95rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    width: "100%",
                  }}
                >
                  <LogoutIcon style={{ width: 22, height: 22 }} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </MobileBottomSheet>

          {/* FAB for sellers */}
          {!isAdmin && !isDesignToolPage && (
            <FloatingActionButton
              onClick={() => navigate("/dashboard/products/design")}
              icon={<PlusIcon style={{ width: 24, height: 24 }} />}
              bottom={80}
              right={20}
            />
          )}
        </>
      )}

      {/* Main */}
      <div
        className={`dashboard-main ${effectiveCollapsed ? "dashboard-main--expanded" : ""}`}
        role="main"
        id="main-content"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={isDesignToolPage ? { background: "#edeff1", display: "flex", flexDirection: "column" as const, height: "100vh", overflow: "hidden" } : undefined}
      >
        {/* Sandbox mode banner removed — sandbox should look like a real dashboard */}
        <header className="dashboard-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            >
              <MenuIcon className="sidebar__action-icon" />
            </button>
            <div>
              {isOverview ? (
                <motion.span
                  className="dashboard-topbar__title"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={greeting}
                  style={{ fontSize: "1.1rem" }}
                >
                  {greeting}
                </motion.span>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {pageMeta.breadcrumb && (
                    <nav className="breadcrumb" aria-label="Breadcrumb">
                      {pageMeta.breadcrumb.slice(0, -1).map((crumb, i) => (
                        <span key={i}>
                          <Link
                            to={breadcrumbLinks[crumb] || "/dashboard"}
                            style={{
                              opacity: 0.7,
                              color: "var(--color-text-muted)",
                              textDecoration: "none",
                              fontSize: "0.78rem",
                              transition: "opacity 0.15s, color 0.15s",
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; e.currentTarget.style.color = "var(--color-primary)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.opacity = "0.7"; e.currentTarget.style.color = "var(--color-text-muted)"; }}
                          >
                            {crumb}
                          </Link>
                          <span className="breadcrumb__separator" style={{ margin: "0 4px", opacity: 0.4, fontSize: "0.75rem" }}>/</span>
                        </span>
                      ))}
                      <span className="breadcrumb__current" style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--color-text-secondary)" }}>
                        {pageMeta.breadcrumb[pageMeta.breadcrumb.length - 1]}
                      </span>
                    </nav>
                  )}
                  <motion.span
                    className="dashboard-topbar__title"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    key={pageMeta.title}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {pageMeta.title}
                  </motion.span>
                </div>
              )}
            </div>
          </div>
          <div className="dashboard-topbar__actions">
            {/* Quick actions in topbar */}
            {!isAdmin && (
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                <Link
                  to="/dashboard/products/design"
                  className="tooltip-modern"
                  data-tooltip="New Design"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 34,
                    height: 34,
                    borderRadius: "var(--radius-md)",
                    background: "rgba(123, 44, 191, 0.08)",
                    color: "var(--color-primary)",
                    transition: "all 0.2s ease",
                    textDecoration: "none",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(123, 44, 191, 0.14)"; e.currentTarget.style.transform = "scale(1.05)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(123, 44, 191, 0.08)"; e.currentTarget.style.transform = ""; }}
                >
                  <PlusIcon style={{ width: 16, height: 16 }} />
                </Link>
                {user.storeSlug && (
                  <a
                    href={`/store/${user.storeSlug}`}
                    className="tooltip-modern"
                    data-tooltip="View Store"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 34,
                      height: 34,
                      borderRadius: "var(--radius-md)",
                      background: "rgba(20, 184, 166, 0.08)",
                      color: "var(--color-teal)",
                      transition: "all 0.2s ease",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(20, 184, 166, 0.14)"; e.currentTarget.style.transform = "scale(1.05)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(20, 184, 166, 0.08)"; e.currentTarget.style.transform = ""; }}
                  >
                    <StoreIcon style={{ width: 16, height: 16 }} />
                  </a>
                )}
              </div>
            )}
            <NotificationBell />
            <span className="dashboard-topbar__email" style={{
              fontSize: "0.82rem",
              color: "var(--color-text-muted)",
              padding: "4px 10px",
              borderRadius: "var(--radius-full)",
              background: "rgba(0, 0, 0, 0.03)",
            }}>
              {user.email}
            </span>
            <button type="button" className="btn-ghost btn-sm dashboard-topbar__signout" onClick={handleSignOut}>
              Sign Out
            </button>
          </div>
        </header>

        {/* Animated gradient border under topbar */}
        <div style={{
          height: 2,
          background: "linear-gradient(90deg, transparent, rgba(123, 44, 191, 0.15), rgba(99, 102, 241, 0.12), rgba(20, 184, 166, 0.1), transparent)",
          marginTop: -1,
        }} />

        {!isDesignToolPage && <EmailVerifyBanner />}
        {!isDesignToolPage && <SubscriptionBanner />}

        <div className={`dashboard-content${isFullBleedPage ? " dashboard-content--full-bleed" : ""}`}>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 16, scale: 0.995 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.995 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              style={{ width: "100%", height: "100%" }}
            >
              {/* Per-page error boundary — keyed by pathname so a crash on
                  one route doesn't persist after the user navigates away,
                  and leaves the dashboard shell (sidebar, nav) intact. */}
              <ErrorBoundary key={location.pathname}>
                <Outlet />
              </ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </div>
        {!isFullBleedPage && (
          <div style={{ padding: "8px 16px 12px", textAlign: "right" }}>
            <AgplSourceLink style={{ fontSize: "0.7rem", opacity: 0.7 }} />
          </div>
        )}
      </div>
      <KeyboardShortcutsModal
        isOpen={showShortcuts}
        onClose={() => setShowShortcuts(false)}
        shortcuts={shortcuts}
      />

      {/* Mobile bottom tab navigation (hidden on desktop via CSS) */}
      <MobileBottomNav />
    </div>
  );
}
