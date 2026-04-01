import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useDashboard } from "../../context/DashboardContext";
import { authFetch, API_BASE } from "../../lib/api";

type BillingCycle = "monthly" | "yearly";

const CHECK = "\u2713";
const CROSS = "\u2717";

const FREE_FEATURES = [
  { text: "5 product listings", included: true },
  { text: "Basic design tool", included: true },
  { text: "Basic analytics", included: true },
  { text: "Zomieks subdomain store", included: true },
  { text: "Premium themes", included: false },
  { text: "Remove Zomieks branding", included: false },
  { text: "Advanced analytics & growth tools", included: false },
  { text: "200 AI credits/month", included: false, note: "only 10 free" },
  { text: "Custom domain", included: false },
  { text: "SEO & OG tools", included: false },
  { text: "Campaign tracker & ROI tools", included: false },
  { text: "AI growth advisor", included: false },
];

const PRO_FEATURES = [
  "200 product listings",
  "Full design tool + 200 AI credits/month",
  "Advanced analytics & growth tools",
  "Premium theme library",
  "Remove Zomieks branding",
  "Custom domain support (R199 add-on)",
  "SEO & OG image tools",
  "Campaign tracker & ROI calculators",
  "AI-powered growth advisor",
  "Goal tracker & projections",
];

const WHY_PRO = [
  {
    icon: "\uD83D\uDE80",
    title: "Grow Faster",
    desc: "Advanced analytics, campaign tracking, and ROI tools to scale your sales.",
  },
  {
    icon: "\uD83C\uDFA8",
    title: "Professional Brand",
    desc: "Custom domain, remove branding, and access premium storefront themes.",
  },
  {
    icon: "\u2728",
    title: "AI-Powered",
    desc: "200 AI credits per month, a growth advisor, and smart design tips.",
  },
  {
    icon: "\uD83D\uDD27",
    title: "Full Control",
    desc: "200 listings, SEO tools, goal tracker, and detailed projections.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Can I cancel anytime?",
    a: "Yes, cancel anytime. Your Pro features stay until the billing period ends.",
  },
  {
    q: "What happens to my products if I downgrade?",
    a: "Products over the free limit (5) are saved as drafts. They\u2019ll be republished automatically if you upgrade again.",
  },
  {
    q: "How does payment work?",
    a: "We use Ozow (instant EFT). Pay securely from your SA bank account. No card needed.",
  },
  {
    q: "Is there a yearly discount?",
    a: "Yes! Save 17% with the yearly plan (R2,990/year vs R3,588/year).",
  },
];

const cardBase: React.CSSProperties = {
  borderRadius: "16px",
  padding: "32px",
  display: "flex",
  flexDirection: "column",
  flex: "1 1 0",
  minWidth: 280,
  maxWidth: 480,
  position: "relative",
  overflow: "hidden",
};

const gradientBtn: React.CSSProperties = {
  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
  color: "#fff",
  border: "none",
  borderRadius: "12px",
  padding: "14px 28px",
  fontSize: "16px",
  fontWeight: 700,
  cursor: "pointer",
  width: "100%",
  marginTop: "auto",
  transition: "transform 0.15s, box-shadow 0.15s",
};

export function MyPlansPage() {
  const { planCode, subscriptionStatus, currentPeriodEnd, listingLimit } =
    useDashboard();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [upgrading, setUpgrading] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [devOzowUrl, setDevOzowUrl] = useState("");
  const [devCycle, setDevCycle] = useState<BillingCycle>("monthly");
  const [devState, setDevState] = useState<"idle" | "pending" | "simulating">("idle");
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const isLocalhost = typeof window !== "undefined" && window.location.hostname === "localhost";

  const isPro = planCode === "pro" && subscriptionStatus === "active";

  // Handle return from Ozow sandbox (?payment=success&cycle=...) in local dev
  useEffect(() => {
    const payment = searchParams.get("payment");
    const cycle = searchParams.get("cycle") as BillingCycle | null;
    if (payment !== "success" || !isLocalhost) return;
    const billingCycleToActivate = cycle === "yearly" ? "yearly" : "monthly";
    // Auto-simulate the subscription activation since NotifyUrl went to httpbin in dev
    authFetch(`${API_BASE}/payments/ozow/simulate-subscription-success`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ billingCycle: billingCycleToActivate }),
    })
      .then(() => {
        setPaymentSuccess(true);
        window.location.reload();
        // Clean up query params
        navigate("/dashboard/plans", { replace: true });
      })
      .catch(() => setPaymentSuccess(true));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const renewalDate = currentPeriodEnd
    ? new Date(currentPeriodEnd).toLocaleDateString("en-ZA", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  const price = billingCycle === "monthly" ? "R299" : "R2,990";
  const period = billingCycle === "monthly" ? "/month" : "/year";

  async function handleUpgrade() {
    setUpgrading(true);
    try {
      const res = await authFetch(
        `${API_BASE}/seller/subscription/upgrade`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planCode: "pro", billingCycle }),
        }
      );
      const data = await res.json();
      if (data.requiresPayment && data.checkout) {
        if (data.checkout.method === "redirect" && data.checkout.redirectUrl) {
          if (isLocalhost) {
            // Show dev mode: user can either open Ozow sandbox or simulate
            setDevOzowUrl(data.checkout.redirectUrl);
            setDevCycle(billingCycle);
            setDevState("pending");
            return;
          }
          window.location.href = data.checkout.redirectUrl;
          return;
        }
        // Fallback: form POST method
        if (data.checkout.action && data.checkout.fields) {
          const form = document.createElement("form");
          form.method = "POST";
          form.action = data.checkout.action;
          for (const [key, value] of Object.entries(data.checkout.fields)) {
            const input = document.createElement("input");
            input.type = "hidden";
            input.name = key;
            input.value = String(value);
            form.appendChild(input);
          }
          document.body.appendChild(form);
          form.submit();
        }
      }
    } catch {
      /* handled by authFetch */
    } finally {
      setUpgrading(false);
    }
  }

  async function handleSimulateSubscription() {
    setDevState("simulating");
    try {
      await authFetch(`${API_BASE}/payments/ozow/simulate-subscription-success`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingCycle: devCycle }),
      });
      setPaymentSuccess(true);
      setDevState("idle");
      window.location.reload();
    } catch {
      setDevState("pending");
    }
  }

  // Dev mode: show Ozow sandbox + simulate options
  if (devState !== "idle") {
    return (
      <div style={{ maxWidth: 480, margin: "var(--space-12) auto", padding: "var(--space-4)" }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ background: "#fef3c7", color: "#92400e", padding: "10px 14px", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid #fcd34d", fontSize: "0.85rem" }}>
            DEV MODE: Ozow sandbox cannot redirect back to localhost. Use the options below.
          </div>
          <h2 style={{ marginBottom: "var(--space-2)" }}>Pro Plan — R{devCycle === "yearly" ? "2,990" : "299"}</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)", fontSize: "0.9rem" }}>
            {devCycle === "yearly" ? "Yearly billing" : "Monthly billing"}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <a href={devOzowUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary" style={{ textDecoration: "none", display: "block" }}>
              Pay via Ozow Sandbox
            </a>
            <button
              type="button"
              className="btn"
              style={{ background: "#10b981" }}
              onClick={handleSimulateSubscription}
              disabled={devState === "simulating"}
            >
              {devState === "simulating" ? "Activating..." : "Simulate Successful Payment"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDevState("idle")}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 1080,
        margin: "0 auto",
        padding: "var(--space-6) var(--space-4)",
        fontFamily: "inherit",
      }}
    >
      {/* Payment success banner */}
      {paymentSuccess && (
        <div style={{ background: "#d1fae5", color: "#065f46", padding: "12px 16px", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid #6ee7b7", fontWeight: 600 }}>
          Payment successful! Your Pro plan is now active.
        </div>
      )}
      {/* ─── Header ─── */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          marginBottom: 32,
          flexWrap: "wrap",
        }}
      >
        <h1
          style={{
            fontSize: 28,
            fontWeight: 800,
            margin: 0,
            color: "var(--color-text, #111)",
          }}
        >
          My Plan
        </h1>
        <span
          style={{
            display: "inline-block",
            padding: "4px 14px",
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: "0.03em",
            color: "#fff",
            background: isPro
              ? "linear-gradient(135deg, #7c3aed, #a855f7)"
              : "#6b7280",
          }}
        >
          {isPro ? "PRO" : "FREE"}
        </span>
      </motion.div>

      {/* ─── Active Pro Banner ─── */}
      {isPro && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{
            background:
              "linear-gradient(135deg, rgba(124,58,237,0.08), rgba(168,85,247,0.08))",
            border: "1px solid rgba(124,58,237,0.25)",
            borderRadius: 16,
            padding: "24px 28px",
            marginBottom: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <div>
            <p
              style={{
                margin: 0,
                fontSize: 18,
                fontWeight: 700,
                color: "#7c3aed",
              }}
            >
              You&apos;re on the Pro Plan
            </p>
            {renewalDate && (
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: 14,
                  color: "var(--color-text-secondary, #6b7280)",
                }}
              >
                Renews on {renewalDate}
              </p>
            )}
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: "14px 0 0",
                display: "flex",
                flexWrap: "wrap",
                gap: "6px 18px",
              }}
            >
              {PRO_FEATURES.slice(0, 5).map((f) => (
                <li
                  key={f}
                  style={{ fontSize: 13, color: "#059669", fontWeight: 500 }}
                >
                  {CHECK} {f}
                </li>
              ))}
            </ul>
          </div>
          <button
            onClick={() => navigate("/dashboard/settings?tab=billing")}
            style={{
              background: "#7c3aed",
              color: "#fff",
              border: "none",
              borderRadius: 10,
              padding: "10px 22px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Manage Billing
          </button>
        </motion.div>
      )}

      {/* ─── Plan Comparison ─── */}
      <div
        style={{
          display: "flex",
          gap: 24,
          flexWrap: "wrap",
          marginBottom: 56,
        }}
      >
        {/* Free Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          whileHover={{ y: -4 }}
          style={{
            ...cardBase,
            background: "var(--color-surface, #fff)",
            border: "1px solid var(--color-border, #e5e7eb)",
            boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
          }}
        >
          <p
            style={{
              fontSize: 13,
              fontWeight: 600,
              textTransform: "uppercase" as const,
              color: "var(--color-text-secondary, #6b7280)",
              margin: "0 0 6px",
              letterSpacing: "0.06em",
            }}
          >
            Starter
          </p>
          <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
            <span
              style={{
                fontSize: 40,
                fontWeight: 800,
                color: "var(--color-text, #111)",
              }}
            >
              R0
            </span>
            <span
              style={{
                fontSize: 15,
                color: "var(--color-text-secondary, #6b7280)",
              }}
            >
              /month
            </span>
          </div>

          <hr
            style={{
              border: "none",
              borderTop: "1px solid var(--color-border, #e5e7eb)",
              margin: "20px 0",
            }}
          />

          <ul style={{ listStyle: "none", padding: 0, margin: 0, flex: 1 }}>
            {FREE_FEATURES.map((f) => (
              <li
                key={f.text}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "7px 0",
                  fontSize: 14,
                  color: f.included
                    ? "var(--color-text, #374151)"
                    : "var(--color-text-secondary, #9ca3af)",
                }}
              >
                <span
                  style={{
                    color: f.included ? "#059669" : "#d1d5db",
                    fontWeight: 700,
                    fontSize: 15,
                    lineHeight: "20px",
                    flexShrink: 0,
                  }}
                >
                  {f.included ? CHECK : CROSS}
                </span>
                <span>
                  {f.text}
                  {f.note && (
                    <span
                      style={{
                        fontSize: 12,
                        color: "#9ca3af",
                        marginLeft: 4,
                      }}
                    >
                      ({f.note})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>

          {!isPro && (
            <div
              style={{
                marginTop: 24,
                textAlign: "center" as const,
                padding: "10px 0",
                borderRadius: 10,
                background: "var(--color-bg-secondary, #f3f4f6)",
                fontWeight: 600,
                fontSize: 14,
                color: "var(--color-text-secondary, #6b7280)",
              }}
            >
              Current Plan
            </div>
          )}
        </motion.div>

        {/* Pro Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          whileHover={{ y: -4 }}
          style={{
            ...cardBase,
            background: "var(--color-surface, #fff)",
            border: "2px solid transparent",
            backgroundClip: "padding-box",
            boxShadow:
              "0 0 0 2px #7c3aed, 0 8px 32px rgba(124,58,237,0.12)",
          }}
        >
          {/* Recommended badge */}
          <span
            style={{
              position: "absolute" as const,
              top: 0,
              right: 28,
              background: "linear-gradient(135deg, #7c3aed, #a855f7)",
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "5px 14px",
              borderRadius: "0 0 8px 8px",
            }}
          >
            RECOMMENDED
          </span>

          <p
            style={{
              fontSize: 13,
              fontWeight: 600,
              textTransform: "uppercase" as const,
              color: "#7c3aed",
              margin: "0 0 6px",
              letterSpacing: "0.06em",
            }}
          >
            Pro
          </p>
          <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
            <span
              style={{
                fontSize: 40,
                fontWeight: 800,
                color: "var(--color-text, #111)",
              }}
            >
              {price}
            </span>
            <span
              style={{
                fontSize: 15,
                color: "var(--color-text-secondary, #6b7280)",
              }}
            >
              {period}
            </span>
          </div>

          {/* Billing toggle */}
          <div
            style={{
              display: "inline-flex",
              background: "var(--color-bg-secondary, #f3f4f6)",
              borderRadius: 10,
              padding: 3,
              marginTop: 12,
              marginBottom: 4,
              alignSelf: "flex-start",
            }}
          >
            {(["monthly", "yearly"] as BillingCycle[]).map((cycle) => (
              <button
                key={cycle}
                onClick={() => setBillingCycle(cycle)}
                style={{
                  border: "none",
                  borderRadius: 8,
                  padding: "6px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  background:
                    billingCycle === cycle
                      ? "#fff"
                      : "transparent",
                  color:
                    billingCycle === cycle
                      ? "#7c3aed"
                      : "var(--color-text-secondary, #6b7280)",
                  boxShadow:
                    billingCycle === cycle
                      ? "0 1px 3px rgba(0,0,0,0.1)"
                      : "none",
                  transition: "all 0.2s",
                }}
              >
                {cycle === "monthly" ? "Monthly" : "Yearly"}
                {cycle === "yearly" && (
                  <span
                    style={{
                      marginLeft: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#059669",
                    }}
                  >
                    save 17%
                  </span>
                )}
              </button>
            ))}
          </div>

          <hr
            style={{
              border: "none",
              borderTop: "1px solid var(--color-border, #e5e7eb)",
              margin: "16px 0",
            }}
          />

          <ul style={{ listStyle: "none", padding: 0, margin: 0, flex: 1 }}>
            {PRO_FEATURES.map((f) => (
              <li
                key={f}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "7px 0",
                  fontSize: 14,
                  color: "var(--color-text, #374151)",
                }}
              >
                <span
                  style={{
                    color: "#059669",
                    fontWeight: 700,
                    fontSize: 15,
                    lineHeight: "20px",
                    flexShrink: 0,
                  }}
                >
                  {CHECK}
                </span>
                {f}
              </li>
            ))}
          </ul>

          {isPro ? (
            <div
              style={{
                marginTop: 24,
                textAlign: "center" as const,
                padding: "10px 0",
                borderRadius: 10,
                background:
                  "linear-gradient(135deg, rgba(124,58,237,0.08), rgba(168,85,247,0.08))",
                fontWeight: 600,
                fontSize: 14,
                color: "#7c3aed",
              }}
            >
              Current Plan
            </div>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02, boxShadow: "0 6px 24px rgba(124,58,237,0.3)" }}
              whileTap={{ scale: 0.98 }}
              disabled={upgrading}
              onClick={handleUpgrade}
              style={{
                ...gradientBtn,
                opacity: upgrading ? 0.7 : 1,
                marginTop: 24,
              }}
            >
              {upgrading ? "Redirecting to payment\u2026" : "Upgrade to Pro"}
            </motion.button>
          )}
        </motion.div>
      </div>

      {/* ─── Why Pro Section ─── */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        style={{ marginBottom: 56 }}
      >
        <h2
          style={{
            fontSize: 22,
            fontWeight: 700,
            textAlign: "center" as const,
            marginBottom: 28,
            color: "var(--color-text, #111)",
          }}
        >
          Why upgrade to Pro?
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
            gap: 20,
          }}
        >
          {WHY_PRO.map((item, i) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              whileHover={{ y: -3 }}
              style={{
                background: "var(--color-surface, #fff)",
                border: "1px solid var(--color-border, #e5e7eb)",
                borderRadius: 14,
                padding: "24px 20px",
                textAlign: "center" as const,
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 10 }}>{item.icon}</div>
              <p
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  margin: "0 0 8px",
                  color: "var(--color-text, #111)",
                }}
              >
                {item.title}
              </p>
              <p
                style={{
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: "var(--color-text-secondary, #6b7280)",
                  margin: 0,
                }}
              >
                {item.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* ─── FAQ Section ─── */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-40px" }}
        style={{ marginBottom: 48 }}
      >
        <h2
          style={{
            fontSize: 22,
            fontWeight: 700,
            textAlign: "center" as const,
            marginBottom: 24,
            color: "var(--color-text, #111)",
          }}
        >
          Frequently Asked Questions
        </h2>
        <div style={{ maxWidth: 640, margin: "0 auto" }}>
          {FAQ_ITEMS.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <div
                key={i}
                style={{
                  borderBottom: "1px solid var(--color-border, #e5e7eb)",
                }}
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? null : i)}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    width: "100%",
                    background: "none",
                    border: "none",
                    padding: "18px 0",
                    cursor: "pointer",
                    textAlign: "left" as const,
                    fontSize: 15,
                    fontWeight: 600,
                    color: "var(--color-text, #111)",
                  }}
                >
                  {item.q}
                  <span
                    style={{
                      fontSize: 18,
                      transform: isOpen ? "rotate(45deg)" : "rotate(0deg)",
                      transition: "transform 0.2s",
                      flexShrink: 0,
                      marginLeft: 12,
                      color: "var(--color-text-secondary, #6b7280)",
                    }}
                  >
                    +
                  </span>
                </button>
                <motion.div
                  initial={false}
                  animate={{
                    height: isOpen ? "auto" : 0,
                    opacity: isOpen ? 1 : 0,
                  }}
                  transition={{ duration: 0.25 }}
                  style={{ overflow: "hidden" }}
                >
                  <p
                    style={{
                      margin: 0,
                      padding: "0 0 18px",
                      fontSize: 14,
                      lineHeight: 1.6,
                      color: "var(--color-text-secondary, #6b7280)",
                    }}
                  >
                    {item.a}
                  </p>
                </motion.div>
              </div>
            );
          })}
        </div>
      </motion.section>
    </div>
  );
}
