import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "../../../../components/Toast";
import { QuickMockup } from "../QuickMockup";
import {
  STARTER_PRODUCTS,
  STARTER_COLORS,
  STARTER_TEMPLATES,
  type StarterProduct,
  type StarterColor,
  type StarterTemplate,
} from "../quickDesignData";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

const ACCENT = "#7b2cbf";
const PLATFORM_FEE_RATE = 0.15;

/**
 * Step 3 — fast-start product creation.
 *
 * Replaces the old "punt to the design tool" step. Sellers pick a product,
 * a color, a starter template, see an instant SVG mockup, and save a draft
 * — without ever leaving the wizard. The full design tool is preserved as
 * a secondary "Open advanced editor" CTA for power users.
 */
export function CreateDesignStep({ wizard, vm, onNext, onSkip }: Props) {
  const navigate = useNavigate();
  const { addToast } = useToast();

  // Restore any prior draft so navigating back doesn't lose work.
  const draftQD = wizard.draft.quickDesign;

  const [product, setProduct] = useState<StarterProduct>(
    () => STARTER_PRODUCTS.find((p) => p.id === draftQD?.productId) ?? STARTER_PRODUCTS[0],
  );
  const [color, setColor] = useState<StarterColor>(
    () => STARTER_COLORS.find((c) => c.hex === draftQD?.colorHex) ?? STARTER_COLORS[0],
  );
  const [template, setTemplate] = useState<StarterTemplate>(
    () => STARTER_TEMPLATES.find((t) => t.id === draftQD?.templateId) ?? STARTER_TEMPLATES[0],
  );
  const [line1, setLine1] = useState(draftQD?.line1 ?? template.defaults.line1);
  const [line2, setLine2] = useState(draftQD?.line2 ?? template.defaults.line2 ?? "");
  const [saving, setSaving] = useState(false);

  // When the user switches templates, swap to that template's defaults UNLESS
  // they've already typed something custom — preserve their work.
  useEffect(() => {
    setLine1((prev) => (prev && prev !== template.defaults.line1 ? prev : template.defaults.line1));
    setLine2((prev) => (prev && prev !== (template.defaults.line2 ?? "") ? prev : template.defaults.line2 ?? ""));
  }, [template.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live profit using the suggested markup so the seller sees the upside
  // BEFORE they go to the pricing step.
  const profit = useMemo(() => {
    const salePrice = product.basePrice + product.suggestedMarkup;
    const fee = Math.round(product.suggestedMarkup * PLATFORM_FEE_RATE * 100) / 100;
    const take = product.suggestedMarkup - fee;
    return { salePrice, fee, take };
  }, [product]);

  // Persist the in-progress draft so we never lose state on a refresh
  useEffect(() => {
    wizard.updateDraft({
      quickDesign: {
        productId: product.id,
        colorHex: color.hex,
        templateId: template.id,
        line1,
        line2,
      },
    });
  }, [product.id, color.hex, template.id, line1, line2]); // eslint-disable-line react-hooks/exhaustive-deps

  const designText =
    template.id === "monogram"
      ? line1.slice(0, 1).toUpperCase()
      : template.id === "quote"
        ? `${line1.toUpperCase()}\n${line2.toUpperCase()}`.trim()
        : line1;

  /**
   * Save as a real draft via the existing addProduct → saveProduct path.
   * This produces a real DB row that step 4 (pricing) and step 5 (publish)
   * can attach to. If the user already created a product earlier in this
   * session, we update it in place instead of creating a duplicate.
   */
  const handleSaveAndContinue = async () => {
    if (!designText.trim()) {
      addToast("Add some text to your design first", "warning");
      return;
    }
    setSaving(true);
    try {
      let productId: string | null = vm.products[0]?.id ?? null;
      if (!productId) {
        productId = await vm.addProduct();
      }
      if (!productId) {
        addToast("Could not create product — try again", "error");
        setSaving(false);
        return;
      }
      // Patch the freshly-created or existing draft with our chosen settings.
      const existing = vm.products.find((p) => p.id === productId);
      const next = {
        id: productId,
        name: existing?.name && existing.name !== "New Product" ? existing.name : `${product.name} — ${(line1 || "Untitled").slice(0, 24)}`,
        description: existing?.description ?? "",
        basePrice: product.basePrice,
        markup: existing?.markup ?? product.suggestedMarkup,
        designText,
        designImageUrl: existing?.designImageUrl ?? null,
        designImageUrlBack: existing?.designImageUrlBack ?? null,
        designJson: existing?.designJson ?? null,
        designJsonBack: existing?.designJsonBack ?? null,
        mockupImageUrlFront: existing?.mockupImageUrlFront ?? null,
        mockupImageUrlBack: existing?.mockupImageUrlBack ?? null,
        tshirtColor: color.hex,
        sellableColors: existing?.sellableColors ?? [color.hex, "#FFFFFF"],
        previewColor: color.hex,
        availableSizes: existing?.availableSizes ?? ["S", "M", "L", "XL", "2XL", "3XL"],
        templateId: existing?.templateId ?? null,
        status: "draft" as const,
        tags: existing?.tags,
        collectionIds: existing?.collectionIds,
      };
      await vm.saveProduct(next);
      addToast("Design saved \u2713", "success");
      onNext();
    } catch {
      addToast("Couldn't save your design — please try again", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="onboarding-quick-design"
      style={{
        background: "#fff",
        borderRadius: 16,
        padding: "24px 22px",
        boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
      }}
    >
      <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem", fontWeight: 700, color: "#111827" }}>
        Build Your First Design
      </h2>
      <p style={{ color: "#6b7280", fontSize: "0.85rem", margin: "0 0 22px" }}>
        Pick a product, a color, and a starter template. See the mockup update live — no design experience needed.
      </p>

      {/* ── Product picker ─────────────────────────── */}
      <div style={{ marginBottom: 18 }}>
        <SectionLabel n={1} text="Choose a product" />
        <div className="onboarding-grid-3" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {STARTER_PRODUCTS.map((p) => {
            const selected = p.id === product.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setProduct(p)}
                style={{
                  padding: "10px 8px",
                  borderRadius: 12,
                  border: selected ? `2px solid ${ACCENT}` : "1px solid #e5e7eb",
                  background: selected ? "#faf5ff" : "#fff",
                  cursor: "pointer",
                  textAlign: "left",
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                  transition: "border-color 0.2s",
                }}
              >
                <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#111827" }}>{p.name}</div>
                <div style={{ fontSize: "0.7rem", color: "#7b2cbf", fontWeight: 600 }}>{p.tagline}</div>
                <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginTop: 2 }}>From R{p.basePrice}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Color picker ─────────────────────────── */}
      <div style={{ marginBottom: 18 }}>
        <SectionLabel n={2} text="Choose a colour" />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {STARTER_COLORS.map((c) => {
            const selected = c.hex === color.hex;
            return (
              <button
                key={c.hex}
                type="button"
                onClick={() => setColor(c)}
                aria-label={c.name}
                title={c.name}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  border: selected ? `3px solid ${ACCENT}` : "2px solid #e5e7eb",
                  background: c.hex,
                  cursor: "pointer",
                  padding: 0,
                  boxShadow: selected ? `0 0 0 3px ${ACCENT}33` : "none",
                  transition: "all 0.15s",
                }}
              />
            );
          })}
        </div>
      </div>

      {/* ── Template + text ─────────────────────────── */}
      <div style={{ marginBottom: 18 }}>
        <SectionLabel n={3} text="Pick a starter (or type your own)" />
        <div className="onboarding-grid-4" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 12 }}>
          {STARTER_TEMPLATES.map((t) => {
            const selected = t.id === template.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplate(t)}
                style={{
                  padding: "10px 8px",
                  borderRadius: 10,
                  border: selected ? `2px solid ${ACCENT}` : "1px solid #e5e7eb",
                  background: selected ? "#faf5ff" : "#fff",
                  cursor: "pointer",
                  textAlign: "center",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  color: selected ? ACCENT : "#374151",
                }}
              >
                {t.name}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={line1}
          onChange={(e) => setLine1(e.target.value)}
          placeholder={template.defaults.line1 || "Type your text…"}
          maxLength={template.id === "monogram" ? 1 : 24}
          style={{
            width: "100%",
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid #d1d5db",
            fontSize: "0.9rem",
            outline: "none",
            boxSizing: "border-box",
            marginBottom: template.id === "quote" ? 8 : 0,
          }}
        />
        {template.id === "quote" && (
          <input
            type="text"
            value={line2}
            onChange={(e) => setLine2(e.target.value)}
            placeholder="Second line (optional)"
            maxLength={24}
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #d1d5db",
              fontSize: "0.9rem",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        )}
        <p style={{ margin: "6px 2px 0", fontSize: "0.72rem", color: "#9ca3af" }}>
          {template.hint}
        </p>
      </div>

      {/* ── Live mockup + profit summary ─────────────────────────── */}
      <div
        className="onboarding-mockup-row"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          alignItems: "stretch",
          background: "#f8fafc",
          borderRadius: 14,
          padding: 16,
          marginBottom: 20,
          border: "1px solid #eef2ff",
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
          <QuickMockup color={color} template={template.id} line1={line1} line2={line2} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 10 }}>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", color: "#9ca3af", fontWeight: 700, letterSpacing: "0.06em" }}>
            Live preview
          </div>
          <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#111827", lineHeight: 1.3 }}>
            {product.name} · {color.name}
          </div>
          <div
            style={{
              marginTop: 6,
              padding: "10px 12px",
              background: "#fff",
              borderRadius: 10,
              border: "1px solid #e5e7eb",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <Row label="You sell" value={`R${profit.salePrice}`} muted />
            <Row label="Print + ship" value={`R${product.basePrice}`} muted />
            <Row label="Platform fee" value={`-R${profit.fee.toFixed(0)}`} muted />
            <div style={{ height: 1, background: "#f3f4f6", margin: "4px 0" }} />
            <Row label="You keep" value={`R${profit.take.toFixed(0)}`} highlight />
          </div>
          <div style={{ fontSize: "0.7rem", color: "#9ca3af" }}>
            Per shirt sold. You can change the markup in the next step.
          </div>
        </div>
      </div>

      {/* ── CTAs ─────────────────────────── */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={handleSaveAndContinue}
          disabled={saving || !designText.trim()}
          style={{
            flex: "1 1 200px",
            padding: "12px",
            borderRadius: 10,
            border: "none",
            background:
              saving || !designText.trim()
                ? "#cbd5e1"
                : "linear-gradient(135deg, #7b2cbf, #6366f1)",
            color: "#fff",
            fontWeight: 700,
            fontSize: "0.95rem",
            cursor: saving || !designText.trim() ? "not-allowed" : "pointer",
          }}
        >
          {saving ? "Saving…" : "Save design & continue"}
        </button>
        <button
          type="button"
          onClick={() => navigate("/dashboard/products/design?onboarding=1")}
          style={{
            padding: "12px 16px",
            borderRadius: 10,
            border: "1px solid #d1d5db",
            background: "#fff",
            color: "#374151",
            fontSize: "0.85rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Open advanced editor
        </button>
        <button
          type="button"
          onClick={onSkip}
          style={{
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid #d1d5db",
            background: "#fff",
            color: "#6b7280",
            fontSize: "0.82rem",
            cursor: "pointer",
          }}
        >
          Skip
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────────────────────────── */
/* tiny presentational helpers                    */
/* ───────────────────────────────────────────── */

function SectionLabel({ n, text }: { n: number; text: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
      <span
        aria-hidden
        style={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          background: "#ede9fe",
          color: "#7b2cbf",
          fontSize: "0.7rem",
          fontWeight: 800,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {n}
      </span>
      <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#374151" }}>{text}</span>
    </div>
  );
}

function Row({ label, value, muted, highlight }: { label: string; value: string; muted?: boolean; highlight?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: highlight ? "0.92rem" : "0.82rem" }}>
      <span style={{ color: muted ? "#9ca3af" : "#374151", fontWeight: highlight ? 700 : 500 }}>{label}</span>
      <span
        style={{
          color: highlight ? "#059669" : "#374151",
          fontWeight: highlight ? 800 : 600,
        }}
      >
        {value}
      </span>
    </div>
  );
}
