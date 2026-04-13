import { useState, useMemo } from "react";
import { API_BASE, authFetch } from "../../../../lib/api";
import { useToast } from "../../../../components/Toast";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

const ACCENT = "#7b2cbf";

export function SetPricingStep({ wizard, vm, onNext, onSkip }: Props) {
  const { addToast } = useToast();
  const product = vm.products[0];
  const basePrice = product?.basePrice ?? 180;
  const [markup, setMarkup] = useState(wizard.draft.markup ?? product?.markup ?? 120);
  const [saving, setSaving] = useState(false);

  // Platform fee is 15% of the MARKUP (the seller's contribution), not the
  // sale price — matches what's communicated on the landing page and FAQs.
  const calc = useMemo(() => {
    const salePrice = basePrice + markup;
    const platformFee = Math.round(markup * 0.15 * 100) / 100;
    const profit = markup - platformFee;
    // Concrete small-win: what you pocket if you sell 10 of them.
    const tenSales = profit * 10;
    return { salePrice, platformFee, profit, tenSales };
  }, [basePrice, markup]);

  const handleNext = async () => {
    if (product) {
      setSaving(true);
      try {
        await authFetch(`${API_BASE}/seller/products/${product.id}`, {
          method: "PUT",
          body: JSON.stringify({ markup }),
        });
      } catch { /* ignore — pricing can be set later */ }
      setSaving(false);
    }
    wizard.updateDraft({ markup });
    addToast(`R${calc.profit.toFixed(0)} per sale locked in`, "success");
    onNext();
  };

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "32px 28px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
      <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem", fontWeight: 700, color: "#111827" }}>
        Set Your Pricing
      </h2>
      <p style={{ color: "#6b7280", fontSize: "0.85rem", margin: "0 0 24px" }}>
        Choose how much profit you want per sale. The base production cost is R{basePrice.toFixed(0)}.
      </p>

      {/* Markup slider */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#374151" }}>Your Markup</label>
          <span style={{ fontSize: "1rem", fontWeight: 800, color: ACCENT }}>R{markup}</span>
        </div>
        <input
          type="range"
          min={20}
          max={200}
          step={5}
          value={markup}
          onChange={(e) => setMarkup(Number(e.target.value))}
          style={{ width: "100%", accentColor: ACCENT }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", color: "#9ca3af" }}>
          <span>R20</span>
          <span>R200</span>
        </div>
      </div>

      {/* Profit breakdown */}
      <div style={{
        background: "#f8f7ff", borderRadius: 12, padding: "16px 20px", marginBottom: 24,
        border: "1px solid #ede9fe",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: "0.85rem" }}>
          <span style={{ color: "#6b7280" }}>Base Cost</span>
          <span style={{ fontWeight: 600 }}>R{basePrice.toFixed(2)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: "0.85rem" }}>
          <span style={{ color: "#6b7280" }}>Your Markup</span>
          <span style={{ fontWeight: 600, color: ACCENT }}>+R{markup.toFixed(2)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: "0.85rem", paddingTop: 8, borderTop: "1px solid #e5e7eb" }}>
          <span style={{ fontWeight: 600 }}>Sale Price</span>
          <span style={{ fontWeight: 700, fontSize: "1rem" }}>R{calc.salePrice.toFixed(2)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: "0.82rem" }}>
          <span style={{ color: "#9ca3af" }}>Platform Fee (15%)</span>
          <span style={{ color: "#9ca3af" }}>-R{calc.platformFee.toFixed(2)}</span>
        </div>
        <div style={{
          display: "flex", justifyContent: "space-between", paddingTop: 8, borderTop: "1px solid #e5e7eb",
          fontSize: "1rem", fontWeight: 800,
        }}>
          <span style={{ color: "#059669" }}>You keep per sale</span>
          <span style={{ color: "#059669" }}>R{calc.profit.toFixed(2)}</span>
        </div>
        {/* Small-win: project the upside so the markup choice feels meaningful */}
        <div style={{ marginTop: 10, padding: "8px 10px", background: "#ecfdf5", borderRadius: 8, fontSize: "0.78rem", color: "#065f46", fontWeight: 600, textAlign: "center" }}>
          Sell 10 = <strong>R{calc.tenSales.toFixed(0)}</strong> in your pocket
        </div>
      </div>

      {!product && (
        <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: "10px 14px", marginBottom: 20, fontSize: "0.82rem", color: "#92400e" }}>
          You haven't created a design yet. This is an example calculation — you can set your markup when you create a product.
        </div>
      )}

      <div style={{ display: "flex", gap: 12 }}>
        <button type="button" className="btn-primary" onClick={handleNext} disabled={saving}
          style={{
            flex: 1, padding: "12px", borderRadius: 10, border: "none",
            background: "linear-gradient(135deg, #7b2cbf, #6366f1)", color: "#fff",
            fontWeight: 700, fontSize: "0.9rem", cursor: saving ? "wait" : "pointer",
            opacity: saving ? 0.7 : 1,
          }}>
          {saving ? "Saving..." : "Next"}
        </button>
        <button type="button" className="btn-outline" onClick={onSkip}
          style={{
            padding: "12px 20px", borderRadius: 10, border: "1px solid #d1d5db",
            background: "#fff", color: "#6b7280", fontSize: "0.85rem", cursor: "pointer",
          }}>
          Skip
        </button>
      </div>
    </div>
  );
}
