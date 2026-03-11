import { SOCIAL_PROOF_ITEMS } from "./shared";

export function SocialProofSection() {
  return (
    <section style={{ padding: "2rem 0", background: "#f8fafc", overflow: "hidden", borderBottom: "1px solid rgba(0,0,0,0.04)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.5rem", justifyContent: "center" }}>
        <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em" }}>Trusted by</span>
      </div>
      <div style={{ display: "flex", animation: "marquee 30s linear infinite", width: "max-content" }}>
        {[...SOCIAL_PROOF_ITEMS, ...SOCIAL_PROOF_ITEMS].map((item, i) => (
          <div key={i} style={{
            padding: "0.5rem 1.5rem", margin: "0 0.5rem",
            background: "#fff", borderRadius: 50,
            border: "1px solid rgba(0,0,0,0.06)",
            fontSize: "0.85rem", fontWeight: 600, color: "#475569",
            whiteSpace: "nowrap" as const,
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
          }}>
            {item}
          </div>
        ))}
      </div>
    </section>
  );
}
