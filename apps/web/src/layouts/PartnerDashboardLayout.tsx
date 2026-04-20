import { useState, type ReactNode, type SVGProps } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { usePartnerAuth } from "../context/PartnerAuthContext";
import { AgplSourceLink } from "../components/AgplSourceLink";

type NavIconProps = SVGProps<SVGSVGElement>;

function SidebarGlyph({ children, ...props }: NavIconProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

const HomeIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><path d="M3 12l9-8 9 8" /><path d="M5 10v9a1 1 0 001 1h4v-5h4v5h4a1 1 0 001-1v-9" /></SidebarGlyph>);
const OrdersIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 7h8" /><path d="M8 11h8" /><path d="M8 15h5" /></SidebarGlyph>);
const ShippingIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><rect x="1" y="6" width="15" height="13" rx="2" /><path d="M16 10h4l3 3v6h-7V10z" /><circle cx="6" cy="19" r="2" /><circle cx="20" cy="19" r="2" /></SidebarGlyph>);
const FinancesIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M2 10h20" /><path d="M6 15h4" /></SidebarGlyph>);
const AnalyticsIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><path d="M4 19h16" /><path d="M7 16v-5" /><path d="M12 16V9" /><path d="M17 16V5" /></SidebarGlyph>);
const SettingsIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><circle cx="12" cy="12" r="3" /><path d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></SidebarGlyph>);
const ProfileIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><circle cx="12" cy="8" r="5" /><path d="M3 21v-2a7 7 0 0114 0v2" /></SidebarGlyph>);
const TemplatesIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></SidebarGlyph>);
const SubscriptionIcon = (p: NavIconProps) => (<SidebarGlyph {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M3 10h18" /><path d="M7 15h4" /></SidebarGlyph>);

type NavItem = { to: string; icon: (p: NavIconProps) => ReactNode; label: string; end?: boolean };

const NAV_ITEMS: NavItem[] = [
  { to: "/partner/dashboard", icon: HomeIcon, label: "Overview", end: true },
  { to: "/partner/dashboard/orders", icon: OrdersIcon, label: "Orders" },
  { to: "/partner/dashboard/shipping", icon: ShippingIcon, label: "Shipping" },
  { to: "/partner/dashboard/finances", icon: FinancesIcon, label: "Finances" },
  { to: "/partner/dashboard/profile", icon: ProfileIcon, label: "Profile" },
  { to: "/partner/dashboard/templates", icon: TemplatesIcon, label: "Products" },
  { to: "/partner/dashboard/analytics", icon: AnalyticsIcon, label: "Analytics" },
  { to: "/partner/dashboard/subscription", icon: SubscriptionIcon, label: "Subscription" },
  { to: "/partner/dashboard/settings", icon: SettingsIcon, label: "Settings" },
];

export function PartnerDashboardLayout() {
  const navigate = useNavigate();
  const { partnerData, logout } = usePartnerAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => { logout(); navigate("/partner/login"); };

  const linkStyle = (isActive: boolean): React.CSSProperties => ({
    display: "flex", alignItems: "center", gap: 10, padding: "10px 16px",
    borderRadius: 10, fontSize: "0.88rem", fontWeight: 600,
    color: isActive ? "#4338ca" : "#6b7280",
    background: isActive ? "rgba(67,56,202,0.08)" : "transparent",
    textDecoration: "none", transition: "all 0.15s",
  });

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f9fafb" }}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 40 }} />
      )}

      {/* Sidebar */}
      <aside style={{
        width: 240, background: "white", borderRight: "1px solid #e5e7eb",
        display: "flex", flexDirection: "column", flexShrink: 0,
        position: sidebarOpen ? "fixed" : undefined,
        zIndex: sidebarOpen ? 50 : undefined,
        height: sidebarOpen ? "100vh" : undefined,
        transform: sidebarOpen ? "translateX(0)" : undefined,
      }}
        className="partner-sidebar"
      >
        {/* Brand */}
        <div style={{ padding: "20px 20px 16px", borderBottom: "1px solid #f3f4f6" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{
              fontSize: "1.2rem", fontWeight: 800,
              background: "linear-gradient(135deg, #4338ca, #7c3aed)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            }}>Zomieks</span>
            <span style={{ fontSize: "0.72rem", color: "#9ca3af", borderLeft: "1px solid #e5e7eb", paddingLeft: 8, fontWeight: 600 }}>
              Partner Portal
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav style={{ padding: "12px 12px", flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setSidebarOpen(false)}
              style={({ isActive }) => linkStyle(isActive)}>
              <item.icon style={{ width: 20, height: 20 }} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* User info */}
        <div style={{ padding: "16px 16px", borderTop: "1px solid #f3f4f6" }}>
          <div style={{ fontSize: "0.82rem", color: "#6b7280", marginBottom: 8 }}>
            Signed in as <strong style={{ color: "#1f2937" }}>{partnerData?.name || "Partner"}</strong>
          </div>
          <button type="button" onClick={handleLogout} style={{
            width: "100%", padding: "8px", borderRadius: 8, background: "none",
            border: "1px solid #e5e7eb", color: "#6b7280", fontSize: "0.82rem",
            cursor: "pointer", fontWeight: 600,
          }}>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {/* Top bar (mobile) */}
        <header style={{
          background: "white", borderBottom: "1px solid #e5e7eb",
          padding: "12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between",
        }}
          className="partner-topbar"
        >
          <button type="button" onClick={() => setSidebarOpen(true)} className="partner-menu-btn" style={{
            padding: "6px", borderRadius: 6, border: "1px solid #e5e7eb",
            background: "white", cursor: "pointer", display: "none",
          }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div style={{ fontSize: "0.88rem", color: "#6b7280" }}>
            Welcome back, <strong style={{ color: "#1f2937" }}>{partnerData?.name || "Partner"}</strong>
          </div>
          <div />
        </header>

        {/* Page content */}
        <main style={{ flex: 1, padding: "24px", maxWidth: 1200, width: "100%", margin: "0 auto" }}>
          <Outlet />
        </main>
        <div style={{ padding: "8px 24px 12px", textAlign: "right" }}>
          <AgplSourceLink style={{ fontSize: "0.7rem", opacity: 0.7 }} />
        </div>
      </div>

      {/* Responsive CSS */}
      <style>{`
        @media (max-width: 768px) {
          .partner-sidebar { position: fixed !important; transform: translateX(-100%) !important; height: 100vh !important; z-index: 50 !important; }
          .partner-sidebar[style*="translateX(0)"] { transform: translateX(0) !important; }
          .partner-menu-btn { display: block !important; }
        }
        @media (min-width: 769px) {
          .partner-topbar { display: none !important; }
        }
      `}</style>
    </div>
  );
}
