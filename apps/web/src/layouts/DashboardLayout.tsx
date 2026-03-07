import { useState, useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";

const SELLER_NAV = [
  { to: "/dashboard", icon: "📊", label: "Overview", end: true },
  { to: "/dashboard/products", icon: "👕", label: "Products" },
  { to: "/dashboard/orders", icon: "📦", label: "Orders" },
  { to: "/dashboard/storefront", icon: "🏪", label: "Website Builder" },
  { to: "/dashboard/analytics", icon: "📈", label: "Analytics" },
  { to: "/dashboard/finances", icon: "💰", label: "Finances" },
];

const ADMIN_NAV = [
  { to: "/admin", icon: "🛡️", label: "Admin Home", end: true },
  { to: "/admin/products", icon: "🏷️", label: "Product Pricing" },
  { to: "/admin/kyc", icon: "📋", label: "KYC Review" },
  { to: "/admin/orders", icon: "📦", label: "Orders & Print" },
  { to: "/admin/policies", icon: "📜", label: "Policies" },
  { to: "/admin/settings", icon: "⚙️", label: "Settings" },
  { to: "/admin/settings/email", icon: "✉️", label: "Email Settings" },
  { to: "/admin/settings/ozow", icon: "💳", label: "Ozow Settings" },
  { to: "/admin/templates", icon: "👕", label: "Product Templates" },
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
          <div className="sidebar__logo">{collapsed ? "Z" : "Zomieks"}</div>
          <button
            type="button"
            className="sidebar__toggle"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? "›" : "‹"}
          </button>
        </div>

        <nav className="sidebar__nav">
          {!collapsed && (
            <div className="sidebar__section-label">
              {isAdmin ? "Administration" : "Seller Dashboard"}
            </div>
          )}
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `sidebar__link${isActive ? " sidebar__link--active" : ""}`
              }
              title={collapsed ? item.label : undefined}
            >
              <span className="sidebar__link-icon">{item.icon}</span>
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          ))}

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
                <span className="sidebar__link-icon">🔗</span>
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
              ↗ Sign Out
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
            >
              ☰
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
        <div className="dashboard-content">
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
