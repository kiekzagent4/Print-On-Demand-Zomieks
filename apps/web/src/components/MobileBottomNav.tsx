import { NavLink } from "react-router-dom";

const TABS = [
  { to: "/dashboard", label: "Home", icon: "\u2302", end: true },
  { to: "/dashboard/products", label: "Products", icon: "\uD83D\uDCE6" },
  { to: "/dashboard/products/design", label: "Design", icon: "\uD83C\uDFA8" },
  { to: "/dashboard/orders", label: "Orders", icon: "\uD83D\uDCC4" },
  { to: "/dashboard/website", label: "Store", icon: "\uD83C\uDFEA" },
];

export function MobileBottomNav() {
  return (
    <>
      <nav
        className="mobile-bottom-nav"
        style={{
          position: "fixed", bottom: 0, left: 0, right: 0,
          height: 56, zIndex: 1000,
          background: "rgba(15, 17, 23, 0.97)",
          backdropFilter: "blur(16px)",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          display: "none", // Shown via CSS media query
          justifyContent: "space-around", alignItems: "center",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          fontFamily: "'Inter', system-ui, sans-serif",
        }}
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            style={({ isActive }) => ({
              display: "flex", flexDirection: "column", alignItems: "center",
              justifyContent: "center", gap: 2,
              textDecoration: "none", flex: 1, height: "100%",
              color: isActive ? "#a78bfa" : "#6b7280",
              fontSize: "0.65rem", fontWeight: isActive ? 700 : 500,
              transition: "color 0.15s",
            })}
          >
            <span style={{ fontSize: "1.2rem", lineHeight: 1 }}>{tab.icon}</span>
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </nav>
      <style>{`
        @media (max-width: 768px) {
          .mobile-bottom-nav { display: flex !important; }
          .dashboard-sidebar { display: none !important; }
          .dashboard-main { padding-bottom: 72px !important; }
        }
      `}</style>
    </>
  );
}
