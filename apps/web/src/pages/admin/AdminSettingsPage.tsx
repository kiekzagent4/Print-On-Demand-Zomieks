import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

interface PlatformSettings {
  hold_period_days: number;
  platform_fee_percent: number;
  withdrawal_min_zar: number;
  shipping_flat_zar: number;
  vat_rate_percent: number;
  // AI Mockup Wizard spend knobs (seeded by migration 0066). Editable from
  // the Admin Settings page so raising the daily cap or adjusting for OpenAI
  // pricing changes doesn't require a D1 query.
  ai_mockup_daily_cap_usd: number;
  openai_image_cost_usd: number;
  pro_plan_price_monthly: number;
  affiliate_commission_flat: number;
}

type SimulatorState = {
  base_price_zar: number;
  markup: number;
  quantity: number;
  production_cost_zar: number;
  shipping_cost_zar: number;
  gateway_percent: number;
  gateway_fixed_zar: number;
  monthly_subs: number;
  yearly_subs: number;
  est_orders_monthly: number;
};

function getMarkupBand(markup: number) {
  if (markup < 80) return { label: "Weak", color: "#dc2626", note: "Low seller earnings and very little room for promos or support." };
  if (markup < 120) return { label: "Balanced", color: "#d97706", note: "Sellable, but referrals and discounts need tighter control." };
  if (markup <= 180) return { label: "Healthy", color: "#059669", note: "Good default zone for sustainable seller payouts and platform margin." };
  return { label: "Premium", color: "#2563eb", note: "Strong margin. Watch price sensitivity on colder traffic." };
}

export function AdminSettingsPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<PlatformSettings>({
    hold_period_days: 14,
    platform_fee_percent: 15,
    withdrawal_min_zar: 100,
    shipping_flat_zar: 100,
    vat_rate_percent: 15,
    ai_mockup_daily_cap_usd: 20,
    openai_image_cost_usd: 0.19,
    pro_plan_price_monthly: 499,
    affiliate_commission_flat: 150,
  });
  const [simulator, setSimulator] = useState<SimulatorState>({
    base_price_zar: 231,
    markup: 120,
    quantity: 1,
    production_cost_zar: 160,
    shipping_cost_zar: 75,
    gateway_percent: 2.9,
    gateway_fixed_zar: 2,
    monthly_subs: 10,
    yearly_subs: 2,
    est_orders_monthly: 50,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const band = getMarkupBand(simulator.markup);
  const simulation = useMemo(() => {
    const unitPrice = simulator.base_price_zar + simulator.markup;
    const subtotal = unitPrice * simulator.quantity;
    const shippingCharged = settings.shipping_flat_zar;
    const checkoutTotal = subtotal + shippingCharged;
    const platformFeeRevenue = simulator.markup * simulator.quantity * (settings.platform_fee_percent / 100);
    const sellerPayout = simulator.markup * simulator.quantity - platformFeeRevenue;
    const vatIncluded = checkoutTotal * (settings.vat_rate_percent / (100 + settings.vat_rate_percent));
    const gatewayFee = checkoutTotal * (simulator.gateway_percent / 100) + simulator.gateway_fixed_zar;
    const productionTotal = simulator.production_cost_zar * simulator.quantity;
    const platformNetEstimate = checkoutTotal
      - sellerPayout
      - gatewayFee
      - productionTotal
      - simulator.shipping_cost_zar;

    const subscriptionRevMonthly = (simulator.monthly_subs * 299) + (simulator.yearly_subs * (2990 / 12));
    const shippingProfitPerOrder = settings.shipping_flat_zar - simulator.shipping_cost_zar;
    const platformProfitPerOrder = platformNetEstimate;
    const platformMonthlyPL = (platformProfitPerOrder * simulator.est_orders_monthly) + subscriptionRevMonthly;

    return {
      unitPrice,
      subtotal,
      checkoutTotal,
      platformFeeRevenue,
      sellerPayout,
      vatIncluded,
      gatewayFee,
      productionTotal,
      platformNetEstimate,
      sellerKeepPercentOfMarkup: simulator.markup > 0 ? (sellerPayout / (simulator.markup * simulator.quantity)) * 100 : 0,
      subscriptionRevMonthly,
      shippingProfitPerOrder,
      platformProfitPerOrder,
      platformMonthlyPL,
    };
  }, [settings, simulator]);

  const load = useCallback(() => {
    // Auth handled by authFetch cookies
    const headers: Record<string, string> = {};
    authFetch(`${API}/admin/settings`, {})
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setSettings(data.settings || settings))
      .catch((err) => console.error("[AdminSettings] settings fetch failed:", err))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const headers = { "Content-Type": "application/json" };
      const res = await authFetch(`${API}/admin/settings`, {
        method: "PUT",
        headers,
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setMsg("Settings saved successfully.");
      } else {
        const data = await res.json().catch(() => ({}));
        setMsg(data.error || "Failed to save settings.");
      }
    } catch {
      setMsg("Error saving settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <div className="spinner" />
      </div>
    );
  }

  const settingFields = [
    {
      icon: "",
      label: "Shipping Flat Rate (ZAR)",
      description: "Flat shipping fee added at checkout. Buyer pays this separately.",
      type: "number" as const,
      min: 0, max: 500, step: 5,
      value: settings.shipping_flat_zar,
      onChange: (v: number) => setSettings({ ...settings, shipping_flat_zar: v }),
    },
    {
      icon: "💸",
      label: "Platform Fee (%)",
      description: "Percentage taken from seller's markup only (not total sale).",
      type: "number" as const,
      min: 0, max: 50, step: 0.5,
      value: settings.platform_fee_percent,
      onChange: (v: number) => setSettings({ ...settings, platform_fee_percent: v }),
    },
    {
      icon: "🧾",
      label: "VAT Rate (%)",
      description: "VAT percentage (inclusive). Displayed on checkout for transparency.",
      type: "number" as const,
      min: 0, max: 25, step: 0.5,
      value: settings.vat_rate_percent,
      onChange: (v: number) => setSettings({ ...settings, vat_rate_percent: v }),
    },
    {
      icon: "⏱️",
      label: "Hold Period (days)",
      description: "Number of days seller funds are held before becoming available for withdrawal.",
      type: "number" as const,
      min: 0, max: 90, integer: true,
      value: settings.hold_period_days,
      onChange: (v: number) => setSettings({ ...settings, hold_period_days: v }),
    },
    {
      icon: "🏦",
      label: "Minimum Withdrawal (ZAR)",
      description: "Minimum balance required before a seller can request a payout.",
      type: "number" as const,
      min: 0, max: 10000,
      value: settings.withdrawal_min_zar,
      onChange: (v: number) => setSettings({ ...settings, withdrawal_min_zar: v }),
    },
    {
      icon: "✨",
      label: "AI Mockup Daily Cap (USD)",
      description: "Hard daily spend limit on the admin AI Mockup Wizard. Summed across all admins; jobs exceeding the cap are rejected until midnight UTC. 0 disables AI generation entirely.",
      type: "number" as const,
      min: 0, max: 500, step: 5,
      value: settings.ai_mockup_daily_cap_usd,
      onChange: (v: number) => setSettings({ ...settings, ai_mockup_daily_cap_usd: v }),
    },
    {
      icon: "🧮",
      label: "OpenAI Image Cost (USD per tile)",
      description: "Cost per gpt-image-1 \"high\" 1024×1536 generation. Used for the wizard's pre-submit cost preview and the daily-cap math. Adjust when OpenAI pricing changes — no code change needed.",
      type: "number" as const,
      min: 0, max: 2, step: 0.01,
      value: settings.openai_image_cost_usd,
      onChange: (v: number) => setSettings({ ...settings, openai_image_cost_usd: v }),
    },
    {
      icon: "👑",
      label: "Pro Plan Monthly Price (ZAR)",
      description: "Monthly subscription price for the Pro plan. Yearly = monthly x 10.",
      type: "number" as const,
      min: 0, max: 5000, step: 10,
      value: settings.pro_plan_price_monthly,
      onChange: (v: number) => setSettings({ ...settings, pro_plan_price_monthly: v }),
    },
    {
      icon: "🤝",
      label: "Affiliate Commission (ZAR/month)",
      description: "Flat amount paid monthly to referrer per active Pro subscriber they referred.",
      type: "number" as const,
      min: 0, max: 500, step: 10,
      value: settings.affiliate_commission_flat,
      onChange: (v: number) => setSettings({ ...settings, affiliate_commission_flat: v }),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Platform Settings</h1>
        <p className="page-header__subtitle">
          Configure one authoritative pricing model for checkout, payouts, and seller guidance.
        </p>
      </div>

      <div className="card" style={{ maxWidth: 640 }}>
        {settingFields.map((field) => (
          <div key={field.label} className="form-group" style={{
            display: "flex", gap: "var(--space-4)", alignItems: "flex-start",
            padding: "var(--space-4) 0", borderBottom: "1px solid var(--color-border-light)",
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: "var(--radius-md)", flexShrink: 0,
              background: "var(--color-primary-light)", display: "flex", alignItems: "center",
              justifyContent: "center", fontSize: "1.3rem",
            }}>{field.icon}</div>
            <div style={{ flex: 1 }}>
              <label className="form-label" style={{ margin: 0 }}>{field.label}</label>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", margin: "var(--space-1) 0 var(--space-2)" }}>
                {field.description}
              </p>
              <input
                type={field.type}
                className="form-input"
                min={field.min}
                max={field.max}
                step={field.step}
                value={field.value}
                onChange={(e) => field.onChange(
                  ("integer" in field && field.integer) ? (parseInt(e.target.value, 10) || 0) : (parseFloat(e.target.value) || 0)
                )}
                style={{ maxWidth: 200 }}
              />
            </div>
          </div>
        ))}

        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginTop: "var(--space-5)" }}>
          <button type="button" className="btn" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save Settings"}
          </button>
          {msg && (
            <span style={{
              fontSize: "0.85rem",
              color: msg.includes("success") ? "var(--color-success)" : "var(--color-danger)",
              display: "flex", alignItems: "center", gap: "var(--space-1)",
            }}>
              {msg.includes("success") ? "✓" : "⚠"} {msg}
            </span>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: "var(--space-6)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-4)", flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
          <div>
            <h3 style={{ margin: 0 }}>Margin Simulator</h3>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", margin: "0.4rem 0 0" }}>
              Test seller payout, platform fee revenue, VAT extraction, and estimated platform net before changing pricing.
            </p>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", padding: "0.45rem 0.75rem", borderRadius: 999, background: `${band.color}12`, color: band.color, fontWeight: 700, fontSize: "0.82rem" }}>
            {band.label} markup band
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)" }}>
          <label className="form-label" style={{ margin: 0 }}>
            Base Price (ZAR)
            <input className="form-input" type="number" min={100} step={1} value={simulator.base_price_zar} onChange={(e) => setSimulator({ ...simulator, base_price_zar: parseFloat(e.target.value) || 0 })} />
          </label>
          <label className="form-label" style={{ margin: 0 }}>
            Markup (ZAR)
            <input className="form-input" type="number" min={0} step={5} value={simulator.markup} onChange={(e) => setSimulator({ ...simulator, markup: parseFloat(e.target.value) || 0 })} />
          </label>
          <label className="form-label" style={{ margin: 0 }}>
            Quantity
            <input className="form-input" type="number" min={1} step={1} value={simulator.quantity} onChange={(e) => setSimulator({ ...simulator, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })} />
          </label>
          <label className="form-label" style={{ margin: 0 }}>
            Production Cost (ZAR)
            <input className="form-input" type="number" min={0} step={1} value={simulator.production_cost_zar} onChange={(e) => setSimulator({ ...simulator, production_cost_zar: parseFloat(e.target.value) || 0 })} />
          </label>
          <label className="form-label" style={{ margin: 0 }}>
            Shipping Cost to You (ZAR)
            <input className="form-input" type="number" min={0} step={1} value={simulator.shipping_cost_zar} onChange={(e) => setSimulator({ ...simulator, shipping_cost_zar: parseFloat(e.target.value) || 0 })} />
          </label>
          <label className="form-label" style={{ margin: 0 }}>
            Gateway Fee (%)
            <input className="form-input" type="number" min={0} step={0.1} value={simulator.gateway_percent} onChange={(e) => setSimulator({ ...simulator, gateway_percent: parseFloat(e.target.value) || 0 })} />
          </label>
          <label className="form-label" style={{ margin: 0 }}>
            Gateway Fixed (ZAR)
            <input className="form-input" type="number" min={0} step={0.1} value={simulator.gateway_fixed_zar} onChange={(e) => setSimulator({ ...simulator, gateway_fixed_zar: parseFloat(e.target.value) || 0 })} />
          </label>
        </div>

        <div style={{ marginTop: "var(--space-4)", padding: "var(--space-3)", borderRadius: "var(--radius-lg)", background: `${band.color}0d`, border: `1px solid ${band.color}22` }}>
          <div style={{ fontWeight: 700, color: band.color, marginBottom: "0.35rem" }}>{band.note}</div>
          <div style={{ color: "var(--color-text-muted)", fontSize: "0.84rem" }}>
            Rule of thumb: under R80 is weak, R80-R119 is workable, R120-R179 is healthy, R180+ is premium.
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)", marginTop: "var(--space-4)" }}>
          {[
            ["Customer Total", simulation.checkoutTotal],
            ["Seller Payout", simulation.sellerPayout],
            ["Platform Fee Revenue", simulation.platformFeeRevenue],
            ["Gateway Fee", simulation.gatewayFee],
            ["Estimated Platform Net", simulation.platformNetEstimate],
          ].map(([label, value]) => (
            <div key={String(label)} style={{ padding: "var(--space-3)", borderRadius: "var(--radius-md)", background: "var(--color-surface-hover)" }}>
              <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 4 }}>{label}</div>
              <div style={{ fontWeight: 800, fontSize: "1.15rem", color: label === "Estimated Platform Net" && Number(value) < 0 ? "var(--color-danger)" : "var(--color-text)" }}>
                R{Number(value).toFixed(2)}
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: "var(--space-4)", display: "grid", gap: "0.5rem", color: "var(--color-text-secondary)", fontSize: "0.86rem" }}>
          <div>Unit sale price: <strong>R{simulation.unitPrice.toFixed(2)}</strong></div>
          <div>VAT included in total: <strong>R{simulation.vatIncluded.toFixed(2)}</strong></div>
          <div>Seller keeps: <strong>{simulation.sellerKeepPercentOfMarkup.toFixed(1)}%</strong> of markup after platform fee</div>
          <div>Platform cost base in this simulation: <strong>production + shipping actual + payment gateway</strong></div>
        </div>

        {/* Subscription & Platform P&L */}
        <div style={{ marginTop: "var(--space-6)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-4)" }}>
          <h4 style={{ margin: "0 0 var(--space-3) 0" }}>📊 Subscription &amp; Platform P&amp;L</h4>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)" }}>
            <label className="form-label" style={{ margin: 0 }}>
              Monthly Subscribers
              <input className="form-input" type="number" min={0} step={1} value={simulator.monthly_subs} onChange={(e) => setSimulator({ ...simulator, monthly_subs: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
            </label>
            <label className="form-label" style={{ margin: 0 }}>
              Yearly Subscribers
              <input className="form-input" type="number" min={0} step={1} value={simulator.yearly_subs} onChange={(e) => setSimulator({ ...simulator, yearly_subs: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
            </label>
            <label className="form-label" style={{ margin: 0 }}>
              Est. Orders / Month
              <input className="form-input" type="number" min={0} step={5} value={simulator.est_orders_monthly} onChange={(e) => setSimulator({ ...simulator, est_orders_monthly: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)", marginTop: "var(--space-4)" }}>
            {[
              ["Subscription Rev / Month", simulation.subscriptionRevMonthly],
              ["Shipping Profit / Order", simulation.shippingProfitPerOrder],
              ["Platform Profit / Order", simulation.platformProfitPerOrder],
              ["Platform Monthly P&L", simulation.platformMonthlyPL],
            ].map(([label, value]) => (
              <div key={String(label)} style={{ padding: "var(--space-3)", borderRadius: "var(--radius-md)", background: "var(--color-surface-hover)" }}>
                <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: 4 }}>{label}</div>
                <div style={{ fontWeight: 800, fontSize: "1.15rem", color: Number(value) < 0 ? "var(--color-danger)" : "var(--color-text)" }}>
                  R{Number(value).toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: "var(--space-3)", color: "var(--color-text-muted)", fontSize: "0.82rem" }}>
            Monthly P&amp;L = (per-order platform profit × est. orders) + subscription revenue. Pro: R299/mo or R2 990/yr.
          </div>
        </div>
      </div>

      {/* Info card */}
      <div className="card" style={{ marginTop: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          <span style={{ fontSize: "1.2rem" }}>📋</span>
          <h3 style={{ margin: 0 }}>Policy Notes</h3>
        </div>
        <ul style={{ color: "var(--color-text-secondary)", fontSize: "0.88rem", lineHeight: 1.8, paddingLeft: "1.2rem" }}>
          <li><strong>No refunds</strong> — All sales are final. Customers are informed at checkout.</li>
          <li><strong>No marketplace</strong> — Each seller has their own storefront URL.</li>
          <li><strong>Print files</strong> — Only admin can download print-ready files per order.</li>
          <li><strong>Currency</strong> — ZAR only. All prices and payouts in South African Rand.</li>
          <li><strong>Seller payout model</strong> — Sellers keep the markup minus the platform fee on markup, not 85% of the full sale price.</li>
        </ul>
      </div>
    </>
  );
}
