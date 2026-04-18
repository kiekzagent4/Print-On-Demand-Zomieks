import { useState, useEffect } from "react";
import { API_BASE } from "../../lib/api";

interface Subscription {
  planCode: string;
  status: string;
  billingCycle: string;
  amountZar: number;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  daysLeft: number | null;
  trialOrdersUsed: number;
  trialOrderLimit: number;
}

export default function PartnerSubscriptionPage() {
  const [sub, setSub] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}/partner/subscription`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.subscription) setSub(data.subscription); })
      .finally(() => setLoading(false));
  }, []);

  const handleSubscribe = async (cycle: "monthly" | "yearly") => {
    setSubscribing(true);
    try {
      const res = await fetch(`${API_BASE}/partner/subscription/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ billingCycle: cycle }),
      });
      const data = await res.json();
      if (data.devMode) {
        window.location.reload();
      } else if (data.checkout?.action && data.checkout?.fields) {
        // Redirect to Ozow payment by building the form programmatically.
        // We deliberately avoid innerHTML here — the fields come from our
        // API but constructing via createElement keeps the control-flow
        // trustworthy even if the backend shape ever drifts.
        const form = document.createElement("form");
        form.method = data.checkout.method || "POST";
        form.action = data.checkout.action;
        form.style.display = "none";
        for (const [name, value] of Object.entries(data.checkout.fields as Record<string, string>)) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = name;
          input.value = String(value);
          form.appendChild(input);
        }
        document.body.appendChild(form);
        form.submit();
      }
    } catch (err) {
      console.error("Subscription failed:", err);
    } finally {
      setSubscribing(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem" }}>
        <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#4338ca", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      </div>
    );
  }

  const isActive = sub?.status === "active";
  const isTrial = sub?.planCode === "trial";
  const isExpired = sub?.status === "expired" || !sub;
  const trialFull = isTrial && sub.trialOrdersUsed >= sub.trialOrderLimit;

  return (
    <div style={{ maxWidth: 700, margin: "0 auto" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1e293b", marginBottom: "0.5rem" }}>Subscription</h1>
      <p style={{ color: "#64748b", marginBottom: "2rem", fontSize: "0.9rem" }}>
        Manage your Zomieks printing partner subscription.
      </p>

      {/* Current Status */}
      <div style={{
        padding: "1.5rem", borderRadius: 16, marginBottom: "2rem",
        background: isExpired ? "linear-gradient(135deg, #fef2f2, #fee2e2)" :
          isTrial ? "linear-gradient(135deg, #fef3c7, #fde68a)" :
            "linear-gradient(135deg, #ecfdf5, #d1fae5)",
        border: `1px solid ${isExpired ? "#fecaca" : isTrial ? "#fde68a" : "#a7f3d0"}`,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Current Plan
            </div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1e293b", marginTop: 4 }}>
              {isExpired ? "Expired" : isTrial ? "Free Trial" : "Basic (R999/mo)"}
            </div>
          </div>
          <div style={{
            padding: "6px 16px", borderRadius: 50, fontSize: "0.82rem", fontWeight: 600,
            background: isExpired ? "#ef4444" : isActive ? "#10b981" : "#f59e0b",
            color: "white",
          }}>
            {isExpired ? "Expired" : "Active"}
          </div>
        </div>

        {sub?.daysLeft != null && isActive && (
          <div style={{ marginTop: 12, fontSize: "0.88rem", color: "#374151" }}>
            {isTrial ? (
              <>
                <strong>{sub.daysLeft}</strong> day{sub.daysLeft !== 1 ? "s" : ""} remaining on trial
                {" "}&middot;{" "}
                <strong>{sub.trialOrdersUsed}</strong>/{sub.trialOrderLimit} orders used
                {trialFull && <span style={{ color: "#ef4444", fontWeight: 600 }}> (limit reached)</span>}
              </>
            ) : (
              <>
                Renews in <strong>{sub.daysLeft}</strong> day{sub.daysLeft !== 1 ? "s" : ""}
                {sub.currentPeriodEnd && (
                  <span style={{ color: "#6b7280" }}> ({new Date(sub.currentPeriodEnd).toLocaleDateString()})</span>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Pricing Cards */}
      {(isExpired || isTrial || trialFull) && (
        <>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1e293b", marginBottom: "1rem" }}>
            {isExpired ? "Reactivate Your Account" : "Upgrade to Keep Growing"}
          </h2>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "2rem" }}>
            {/* Monthly */}
            <div style={{
              padding: "1.5rem", borderRadius: 16, border: "2px solid #e5e7eb",
              background: "white", textAlign: "center",
            }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", marginBottom: 8 }}>Monthly</div>
              <div style={{ fontSize: "2rem", fontWeight: 900, color: "#1e293b" }}>R999</div>
              <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 16 }}>per month</div>
              <ul style={{ textAlign: "left", listStyle: "none", padding: 0, margin: "0 0 16px", fontSize: "0.85rem", color: "#374151" }}>
                <li style={{ marginBottom: 6 }}>Unlimited orders</li>
                <li style={{ marginBottom: 6 }}>Full dashboard & analytics</li>
                <li style={{ marginBottom: 6 }}>AI mockup generation</li>
                <li>Marketplace listing</li>
              </ul>
              <button
                onClick={() => handleSubscribe("monthly")}
                disabled={subscribing}
                style={{
                  width: "100%", padding: "10px", borderRadius: 10,
                  background: "#4338ca", color: "white", border: "none",
                  fontWeight: 700, fontSize: "0.9rem", cursor: "pointer",
                  opacity: subscribing ? 0.6 : 1,
                }}
              >
                {subscribing ? "Processing..." : "Subscribe Monthly"}
              </button>
            </div>

            {/* Yearly */}
            <div style={{
              padding: "1.5rem", borderRadius: 16,
              border: "2px solid #7c3aed", background: "#faf5ff",
              textAlign: "center", position: "relative",
            }}>
              <div style={{
                position: "absolute", top: -10, left: "50%", transform: "translateX(-50%)",
                background: "#7c3aed", color: "white", fontSize: "0.72rem", fontWeight: 700,
                padding: "3px 12px", borderRadius: 50,
              }}>SAVE R1,998</div>
              <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", marginBottom: 8 }}>Annual</div>
              <div style={{ fontSize: "2rem", fontWeight: 900, color: "#1e293b" }}>R9,990</div>
              <div style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: 16 }}>per year (R832/mo)</div>
              <ul style={{ textAlign: "left", listStyle: "none", padding: 0, margin: "0 0 16px", fontSize: "0.85rem", color: "#374151" }}>
                <li style={{ marginBottom: 6 }}>Everything in Monthly</li>
                <li style={{ marginBottom: 6 }}>Save R1,998 per year</li>
                <li style={{ marginBottom: 6 }}>Priority order routing</li>
                <li>Annual billing</li>
              </ul>
              <button
                onClick={() => handleSubscribe("yearly")}
                disabled={subscribing}
                style={{
                  width: "100%", padding: "10px", borderRadius: 10,
                  background: "linear-gradient(135deg, #4338ca, #7c3aed)",
                  color: "white", border: "none", fontWeight: 700,
                  fontSize: "0.9rem", cursor: "pointer",
                  opacity: subscribing ? 0.6 : 1,
                }}
              >
                {subscribing ? "Processing..." : "Subscribe Yearly"}
              </button>
            </div>
          </div>
        </>
      )}

      {/* What's included */}
      <div style={{ padding: "1.5rem", borderRadius: 16, background: "#f8fafc", border: "1px solid #e5e7eb" }}>
        <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1e293b", marginBottom: "1rem" }}>What's Included</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", fontSize: "0.88rem", color: "#374151" }}>
          {[
            "Unlimited order processing",
            "Full partner dashboard",
            "AI mockup generation",
            "Marketplace product listings",
            "Financial analytics",
            "Custom template editor",
            "Email notifications",
            "Withdrawal to your bank",
          ].map((f) => (
            <div key={f} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ color: "#10b981", fontWeight: 700 }}>&#10003;</span> {f}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
