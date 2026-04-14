import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProfitDisplay } from "@zomieks/design-tool";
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
import { VIBES } from "./ChooseStyleStep";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";
import { cardStyle, stepTitle, stepSubtitle, primaryBtn, secondaryBtn, inputStyle, ONB_PURPLE } from "../styles";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

const ACCENT = ONB_PURPLE;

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

  /* ---- Style vibe seeding -----------------------------------------
     If the seller picked a vibe in step 2, use its suggested template +
     seed text as the default UNLESS they've customised step 3 already
     (draftQD set). The mapping lives in ChooseStyleStep's VIBES table
     so there's one place to tweak vibe → default mappings. */
  const vibe = VIBES.find((v) => v.id === wizard.draft.stylePreset);
  const seededTemplate = vibe
    ? STARTER_TEMPLATES.find((t) => t.id === vibe.suggestedTemplate) ?? STARTER_TEMPLATES[0]
    : STARTER_TEMPLATES[0];
  const [seedLine1Initial, seedLine2Initial] = (() => {
    if (!vibe) return [seededTemplate.defaults.line1, seededTemplate.defaults.line2 ?? ""];
    const parts = vibe.seedText.split("\n");
    return [parts[0] ?? "", parts[1] ?? ""];
  })();

  const [product, setProduct] = useState<StarterProduct>(
    () => STARTER_PRODUCTS.find((p) => p.id === draftQD?.productId) ?? STARTER_PRODUCTS[0],
  );
  const [color, setColor] = useState<StarterColor>(
    () => STARTER_COLORS.find((c) => c.hex === draftQD?.colorHex) ?? STARTER_COLORS[0],
  );
  const [template, setTemplate] = useState<StarterTemplate>(
    () => STARTER_TEMPLATES.find((t) => t.id === draftQD?.templateId) ?? seededTemplate,
  );
  const [line1, setLine1] = useState(draftQD?.line1 ?? seedLine1Initial);
  const [line2, setLine2] = useState(draftQD?.line2 ?? seedLine2Initial);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(draftQD?.imageDataUrl ?? null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);

  // When the user switches templates, swap to that template's defaults UNLESS
  // they've already typed something custom — preserve their work.
  useEffect(() => {
    setLine1((prev) => (prev && prev !== template.defaults.line1 ? prev : template.defaults.line1));
    setLine2((prev) => (prev && prev !== (template.defaults.line2 ?? "") ? prev : template.defaults.line2 ?? ""));
  }, [template.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist the in-progress draft so we never lose state on a refresh
  useEffect(() => {
    wizard.updateDraft({
      quickDesign: {
        productId: product.id,
        colorHex: color.hex,
        templateId: template.id,
        line1,
        line2,
        imageDataUrl: imageDataUrl ?? undefined,
      },
    });
  }, [product.id, color.hex, template.id, line1, line2, imageDataUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Image upload ------------------------------------------------
     Optional per the spec. We store a data-url in the draft so the
     seller can preview immediately; the real upload to R2 happens when
     they continue to pricing (vm.saveProduct reads mockupImageUrlFront
     which step 4 will produce if needed). For v1 we just show the
     preview in the mockup area — pushing to R2 is out of scope for
     the onboarding fast-path. */
  const handleImageSelect = (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      addToast("Image too large — keep it under 5MB", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageDataUrl(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  };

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
    <div className="onboarding-quick-design" style={cardStyle}>
      <h2 style={stepTitle}>Create your product</h2>
      <p style={stepSubtitle}>
        Pick a shirt, colour, and template. The mockup updates live — no
        design experience needed.
        {vibe && (
          <>
            {" "}
            Styled for your <strong style={{ color: ONB_PURPLE }}>{vibe.label}</strong> vibe.
          </>
        )}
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
          placeholder={template.defaults.line1 || "Type your text\u2026"}
          maxLength={template.id === "monogram" ? 1 : 24}
          style={{ ...inputStyle, marginBottom: template.id === "quote" ? 8 : 0 }}
        />
        {template.id === "quote" && (
          <input
            type="text"
            value={line2}
            onChange={(e) => setLine2(e.target.value)}
            placeholder="Second line (optional)"
            maxLength={24}
            style={inputStyle}
          />
        )}
        <p style={{ margin: "6px 2px 0", fontSize: "0.72rem", color: "#9ca3af" }}>
          {template.hint}
        </p>
      </div>

      {/* ── Optional image upload ─────────────────────────── */}
      <div style={{ marginBottom: 18 }}>
        <SectionLabel n={4} text="Upload an image (optional)" />
        {imageDataUrl ? (
          <div
            style={{
              display: "flex", alignItems: "center", gap: 12,
              padding: 10,
              border: "1px solid rgba(15,23,42,0.08)",
              borderRadius: 10,
              background: "#f9fafb",
            }}
          >
            <img
              src={imageDataUrl}
              alt="Upload preview"
              style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }}
            />
            <div style={{ flex: 1, fontSize: "0.82rem", color: "#374151" }}>
              Image attached. It'll sit above your text on the shirt.
            </div>
            <button
              type="button"
              onClick={() => setImageDataUrl(null)}
              style={{
                padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(15,23,42,0.08)",
                background: "#fff", color: "#6b7280", fontSize: "0.78rem", cursor: "pointer",
              }}
            >
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{
              width: "100%",
              padding: "16px",
              borderRadius: 10,
              border: "1px dashed rgba(124,58,237,0.35)",
              background: "rgba(124,58,237,0.04)",
              color: ONB_PURPLE,
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              transition: "background 0.15s ease",
            }}
          >
            {"\u2795"} Tap to upload a PNG or JPG
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/jpg"
          hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageSelect(f); e.currentTarget.value = ""; }}
        />
      </div>

      {/* ── Live mockup + profit summary ─────────────────────────── */}
      <div
        className="onboarding-mockup-row"
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          alignItems: "stretch",
          background: "#faf5ff",
          borderRadius: 14,
          padding: 16,
          marginBottom: 20,
          border: "1px solid rgba(124,58,237,0.12)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <QuickMockup color={color} template={template.id} line1={line1} line2={line2} />
          {imageDataUrl && (
            <div
              aria-hidden
              style={{
                fontSize: "0.65rem", color: "#6b7280",
                padding: "2px 8px", borderRadius: 999,
                background: "#fff", border: "1px solid rgba(15,23,42,0.06)",
              }}
            >
              + uploaded image
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 10 }}>
          <div style={{ fontSize: "0.72rem", textTransform: "uppercase", color: "#9ca3af", fontWeight: 700, letterSpacing: "0.06em" }}>
            Live preview
          </div>
          <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#111827", lineHeight: 1.3 }}>
            {product.name} · {color.name}
          </div>
          {/* Shared ProfitDisplay so the seller sees the same breakdown
              layout they'll see on the next step + the design tool. */}
          <ProfitDisplay
            basePrice={product.basePrice}
            markup={product.suggestedMarkup}
            platformFeePercent={15}
            density="compact"
          />
          <div style={{ fontSize: "0.7rem", color: "#9ca3af" }}>
            Per shirt sold. You'll fine-tune the markup on the next step.
          </div>
        </div>
      </div>

      {/* ── CTAs ─────────────────────────── *
       *  Primary: save draft + continue. Secondary: escape hatches to
       *  the full design tool (power users) or skip (everyone else).
       *  Spec requirement #7: "Open Advanced Editor" stays reachable. */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={handleSaveAndContinue}
          disabled={saving || !designText.trim()}
          style={{ ...primaryBtn(saving || !designText.trim()), flex: "1 1 200px" }}
        >
          {saving ? "Saving\u2026" : "Save design & continue \u2192"}
        </button>
        <button
          type="button"
          onClick={() => navigate("/dashboard/products/design?onboarding=1")}
          style={secondaryBtn}
        >
          Open advanced editor
        </button>
        <button
          type="button"
          onClick={onSkip}
          style={{ ...secondaryBtn, background: "transparent", border: "none", color: "#9ca3af" }}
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

