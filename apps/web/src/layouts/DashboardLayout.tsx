import { useState, useEffect, type ReactNode, type SVGProps } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";

type NavIconProps = SVGProps<SVGSVGElement>;
type NavItem = {
  to: string;
  icon: (props: NavIconProps) => ReactNode;
  label: string;
  end?: boolean;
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

const SELLER_NAV: NavItem[] = [
  { to: "/dashboard", icon: OverviewIcon, label: "Overview", end: true },
  { to: "/dashboard/products", icon: ProductIcon, label: "Products" },
  { to: "/dashboard/orders", icon: OrdersIcon, label: "Orders" },
  { to: "/dashboard/storefront", icon: StoreIcon, label: "Website Builder" },
  { to: "/dashboard/analytics", icon: AnalyticsIcon, label: "Analytics" },
  { to: "/dashboard/finances", icon: WalletIcon, label: "Finances" },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", icon: ShieldIcon, label: "Admin Home", end: true },
  { to: "/admin/products", icon: TagIcon, label: "Product Pricing" },
  { to: "/admin/kyc", icon: ClipboardIcon, label: "KYC Review" },
  { to: "/admin/orders", icon: OrdersIcon, label: "Orders & Print" },
  { to: "/admin/policies", icon: FileIcon, label: "Policies" },
  { to: "/admin/settings", icon: SettingsIcon, label: "Settings" },
  { to: "/admin/settings/email", icon: MailIcon, label: "Email Settings" },
  { to: "/admin/settings/ozow", icon: CardIcon, label: "Ozow Settings" },
  { to: "/admin/templates", icon: ProductIcon, label: "Product Templates" },
];

function pageTitleFromPath(path: string): string {
  const map: Record<string, string> = {
    "/dashboard": "Overview",
    "/dashboard/products": "Products",
    "/dashboard/products/design": "Design Tool",
    "/dashboard/orders": "Orders",
    "/dashboard/storefront": "Website Builder",
    "/dashboard/analytics": "Analytics",
    "/dashboard/finances": "Finances",
    "/dashboard/growth": "Referral Program",
    "/admin": "Admin Dashboard",
    "/admin/products": "Product Pricing",
    "/admin/kyc": "KYC Review",
    "/admin/orders": "Orders & Print Files",
    "/admin/policies": "Policies",
    "/admin/settings": "Platform Settings",
    "/admin/settings/email": "Email Settings",
    "/admin/settings/ozow": "Ozow Settings",
    "/admin/templates": "Product Templates",
  };
  return map[path] ?? "Dashboard";
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  if (!user) return null;

  const isAdmin = user.role === "admin";
  const navItems = isAdmin ? ADMIN_NAV : SELLER_NAV;
  const pageTitle = pageTitleFromPath(location.pathname);
  const isDesignToolPage = location.pathname === "/dashboard/products/design";

  return (
    <div className="dashboard-layout">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="sidebar-overlay sidebar-overlay--visible"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${collapsed ? "sidebar--collapsed" : ""}`}>
        <div className="sidebar__header">
          <div className="sidebar__brand">
            <div className="sidebar__logo">{collapsed ? "Z" : "Zomieks"}</div>
            {!collapsed && (
              <div className="sidebar__eyebrow">
                {isAdmin ? "Admin console" : "Creator workspace"}
              </div>
            )}
          </div>
          <button
            type="button"
            className="sidebar__toggle"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRightIcon className="sidebar__toggle-icon" />
            ) : (
              <ChevronLeftIcon className="sidebar__toggle-icon" />
            )}
          </button>
        </div>

        <nav className="sidebar__nav">
          {!collapsed && (
            <div className="sidebar__section-label">
              {isAdmin ? "Administration" : "Seller Dashboard"}
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `sidebar__link${isActive ? " sidebar__link--active" : ""}`
                }
                title={collapsed ? item.label : undefined}
              >
                <span className="sidebar__link-icon">
                  <Icon className="sidebar__link-glyph" />
                </span>
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}

          {/* Store link for sellers */}
          {!isAdmin && user.storeSlug && (
            <>
              {!collapsed && <div className="sidebar__section-label">Your Store</div>}
              <a
                href={`/store/${user.storeSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="sidebar__link"
                title={collapsed ? `Store: ${user.storeSlug}` : undefined}
                style={{ fontSize: collapsed ? "1rem" : "0.8rem" }}
              >
                <span className="sidebar__link-icon">
                  <LinkIcon className="sidebar__link-glyph" />
                </span>
                {!collapsed && <span>/store/{user.storeSlug}</span>}
              </a>
            </>
          )}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__user">
            <div className="sidebar__avatar">
              {user.name.charAt(0).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="sidebar__user-info">
                <div className="sidebar__user-name">{user.name}</div>
                <div className="sidebar__user-role">{user.role}</div>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              className="sidebar__logout-btn"
              onClick={logout}
            >
              <LogoutIcon className="sidebar__action-icon" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main */}
      <div className={`dashboard-main ${collapsed ? "dashboard-main--expanded" : ""}`}>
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
            <span className="dashboard-topbar__title">{pageTitle}</span>
          </div>
          <div className="dashboard-topbar__actions">
            <span style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
              {user.email}
            </span>
            <button type="button" className="btn-ghost btn-sm" onClick={logout}>
              Sign Out
            </button>
          </div>
        </header>
        <div className={`dashboard-content${isDesignToolPage ? " dashboard-content--full-bleed" : ""}`}>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
              style={{ width: "100%", height: "100%" }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
