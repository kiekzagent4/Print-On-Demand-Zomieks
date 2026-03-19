import { motion } from "framer-motion";
import { TEMPLATES } from "./constants";

interface PurchaseModalProps {
  showPurchaseModal: string | null;
  purchasing: boolean;
  planCode: string;
  setShowPurchaseModal: (id: string | null) => void;
  handlePurchaseTheme: (themeId: string) => void;
}

export function PurchaseModal({
  showPurchaseModal,
  purchasing,
  planCode,
  setShowPurchaseModal,
  handlePurchaseTheme,
}: PurchaseModalProps) {
  if (!showPurchaseModal) return null;

  const tmpl = TEMPLATES.find((t) => t.id === showPurchaseModal);
  if (!tmpl) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}
      onClick={() => !purchasing && setShowPurchaseModal(null)}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        style={{ background: "var(--color-surface)", borderRadius: 16, padding: "2rem", maxWidth: 400, width: "95vw", boxShadow: "0 24px 48px rgba(0,0,0,0.2)" }}
      >
        <div style={{ background: tmpl.preview, height: 80, borderRadius: 12, marginBottom: "1.5rem" }} />
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.25rem", fontWeight: 700 }}>{tmpl.name}</h3>
        <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", margin: "0 0 1rem" }}>{tmpl.description}</p>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1.5rem" }}>
          {tmpl.features.map((f) => (
            <div key={f} style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
              <span style={{ color: "#10b981" }}>{"\u2713"}</span> {f.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem" }}>
            <span style={{ color: "#10b981" }}>{"\u2713"}</span> No &quot;Powered by Zomieks&quot; branding
          </div>
        </div>
        {planCode !== "pro" && (
          <div style={{ background: "linear-gradient(135deg, rgba(123,44,191,0.06), rgba(99,102,241,0.06))", border: "1px solid rgba(123,44,191,0.15)", borderRadius: 10, padding: "0.75rem 1rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1rem" }}>{"\uD83D\uDD12"}</span>
            <span style={{ fontSize: "0.8rem", color: "#5a189a", fontWeight: 600 }}>Active Pro plan required. <a href="/dashboard/settings" style={{ color: "#7b2cbf", fontWeight: 700 }}>Upgrade now {"\u2192"}</a></span>
          </div>
        )}
        {planCode === "pro" && (
          <div style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.06), rgba(99,102,241,0.06))", border: "1px solid rgba(16,185,129,0.15)", borderRadius: 10, padding: "0.75rem 1rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1rem" }}>{"\u2728"}</span>
            <span style={{ fontSize: "0.8rem", color: "#059669", fontWeight: 600 }}>Included with your Pro subscription — no extra charge!</span>
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
          <span style={{ fontSize: "1.5rem", fontWeight: 800, color: planCode === "pro" ? "#059669" : "var(--color-primary)" }}>
            {planCode === "pro" ? "FREE" : "Pro Plan"}
          </span>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className="btn-outline" onClick={() => setShowPurchaseModal(null)} disabled={purchasing}>Cancel</button>
            {planCode !== "pro" ? (
              <a href="/dashboard/settings" className="btn" style={{ textDecoration: "none", textAlign: "center" }}>
                Upgrade to Pro
              </a>
            ) : (
              <button type="button" className="btn" onClick={() => handlePurchaseTheme(tmpl.id)} disabled={purchasing}>
                {purchasing ? "Activating\u2026" : "Activate Theme"}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
