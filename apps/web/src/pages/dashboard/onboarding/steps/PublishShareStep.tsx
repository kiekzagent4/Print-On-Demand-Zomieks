import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../../context/AuthContext";
import { useToast } from "../../../../components/Toast";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";
import { cardStyle, stepTitle, stepSubtitle, primaryBtn, secondaryBtn, ONB_GRADIENT, ONB_PURPLE } from "../styles";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
  /** Canonical published-state from the wizard shell (gates completion). */
  hasPublishedProduct: boolean;
};

/* ------------------------------------------------------------------ *
 *  Step 5 — publish + share.                                          *
 *                                                                     *
 *  Two modes:                                                         *
 *    • Pre-publish: show the draft product + a big Publish button.    *
 *    • Post-publish: success screen with store link, TikTok share,   *
 *      WhatsApp message copy, and "Create another product" CTA       *
 *      (spec requirement #5).                                         *
 *                                                                     *
 *  The seller MUST publish before the completion gate unlocks — the  *
 *  wizard's requirePublished flag enforces this via completeStep().  *
 * ------------------------------------------------------------------ */

export function PublishShareStep({ vm, onNext, hasPublishedProduct }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();
  const product = vm.products[0];
  const storeUrl = user?.storeSlug ? `${window.location.origin}/store/${user.storeSlug}` : "";

  const [published, setPublished] = useState(hasPublishedProduct || product?.status === "published");
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState<null | "url" | "whatsapp">(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => { if (hasPublishedProduct) setPublished(true); }, [hasPublishedProduct]);

  const handlePublish = async () => {
    if (!product || published) return;
    setPublishing(true);
    try {
      await vm.publishProduct(product, true);
      setPublished(true);
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 2000);
      addToast("Product live \u2713", "success");
    } catch {
      addToast("Couldn't publish \u2014 please try again", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyUrl = useCallback(() => {
    if (!storeUrl) return;
    navigator.clipboard.writeText(storeUrl).catch(() => {});
    setCopied("url");
    setTimeout(() => setCopied(null), 2000);
  }, [storeUrl]);

  /* ---- WhatsApp message template ---------------------------------- *
   * Pre-written so sellers don't stare at a blank WhatsApp compose    *
   * screen. Emoji-forward and casual on purpose — matches how sellers *
   * actually message family/friends about their new store. */
  const whatsappMessage = `\u{1F525} Just launched my store on Zomieks! Check it out \u{1F447}\n${storeUrl}\n\nWould love your support \u{1F64F}`;
  const handleCopyWhatsApp = useCallback(() => {
    navigator.clipboard.writeText(whatsappMessage).catch(() => {});
    setCopied("whatsapp");
    setTimeout(() => setCopied(null), 2000);
    addToast("WhatsApp message copied \u2014 paste into any chat", "success");
  }, [whatsappMessage, addToast]);

  const handleComplete = async () => {
    setShowConfetti(true);
    await onNext();
    setCompleted(true);
  };

  /* Redirect home after celebrating. */
  useEffect(() => {
    if (completed) {
      /* Land on /dashboard/products (where the new product lives) with a
         query flag the ProductsPage reads to show a welcome card. The
         old flow redirected to /dashboard which was quieter — sellers
         landed on an empty overview and lost the momentum of having
         just gone live. Products is where the action is. */
      const timer = setTimeout(
        () => navigate("/dashboard/products?justOnboarded=1", { replace: true }),
        2800,
      );
      return () => clearTimeout(timer);
    }
  }, [completed, navigate]);

  /* "Create another product" keeps the seller in build-mode instead of
   * dumping them onto a quiet dashboard — the spec's real intent here
   * is "momentum after the first win". */
  const handleCreateAnother = () => {
    navigate("/dashboard/products/design");
  };

  const shareText = encodeURIComponent(`Check out my store on Zomieks! ${storeUrl}`);
  /* TikTok doesn't have a web share-intent URL (mobile app only). We
   * route to the profile landing page and copy the URL to clipboard so
   * the seller can paste into bio or a video caption. */
  const handleShareTikTok = () => {
    if (storeUrl) navigator.clipboard.writeText(storeUrl).catch(() => {});
    addToast("Store link copied \u2014 paste into your TikTok bio", "success");
    window.open("https://www.tiktok.com/", "_blank", "noopener,noreferrer");
  };

  /* Pre-publish mode: product exists but hasn't been published yet. */
  const showPrePublish = product && !published;

  return (
    <div style={{ ...cardStyle, position: "relative", overflow: "hidden" }}>
      {/* ---- Celebration overlay ---- */}
      {showConfetti && (
        <div
          aria-hidden
          style={{
            position: "absolute", inset: 0, zIndex: 10, pointerEvents: "none",
            display: "flex", justifyContent: "center", alignItems: "center",
          }}
        >
          <div style={{ fontSize: "5rem", animation: "confettiBounce 0.8s ease" }}>{"\u{1F389}"}</div>
          <style>{`
            @keyframes confettiBounce {
              0% { transform: scale(0) rotate(-20deg); opacity: 0; }
              50% { transform: scale(1.4) rotate(10deg); opacity: 1; }
              100% { transform: scale(1) rotate(0deg); opacity: 1; }
            }
          `}</style>
        </div>
      )}

      {/* ---- Heading ---- */}
      {published ? (
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            aria-hidden
            style={{
              width: 72, height: 72, borderRadius: "50%",
              background: ONB_GRADIENT,
              color: "#fff", fontSize: "2rem", fontWeight: 800,
              display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 16px",
              boxShadow: "0 12px 30px rgba(124,58,237,0.3)",
            }}
          >
            {"\u2713"}
          </div>
          <h2 style={{ ...stepTitle, fontSize: "1.8rem", marginBottom: 6, textAlign: "center" }}>
            You're live!
          </h2>
          <p style={{ ...stepSubtitle, marginBottom: 0, textAlign: "center" }}>
            Your store is open for business. Now let's get your first sale.
          </p>
        </div>
      ) : (
        <>
          <h2 style={stepTitle}>Publish & share</h2>
          <p style={stepSubtitle}>
            One tap away from being live. After that, grab your link and share it.
          </p>
        </>
      )}

      {/* ---- No draft yet ---- */}
      {!product && (
        <div
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: 12,
            padding: "14px 16px",
            marginBottom: 20,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: "0.88rem", color: "#92400e", fontWeight: 600 }}>
            You haven't created a design yet. Go back to step 3 to add one.
          </div>
          <button
            type="button"
            onClick={() => navigate("/dashboard/onboarding")}
            style={{
              padding: "9px 16px", borderRadius: 10, border: "none",
              background: "#f59e0b", color: "#fff", fontWeight: 700,
              fontSize: "0.82rem", cursor: "pointer",
            }}
          >
            Add a design
          </button>
        </div>
      )}

      {/* ---- Pre-publish CTA ---- */}
      {showPrePublish && (
        <div
          style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            background: "#faf5ff", borderRadius: 14, padding: "16px 18px", marginBottom: 22,
            border: "1px solid rgba(124,58,237,0.15)",
            gap: 12, flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "#111827" }}>
              {product.name || "Your Design"}
            </div>
            <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>
              Ready to publish. One tap makes it live on your store.
            </div>
          </div>
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing}
            style={{
              padding: "12px 22px", borderRadius: 12, border: "none",
              background: publishing ? "#9ca3af" : ONB_GRADIENT,
              color: "#fff", fontWeight: 700, fontSize: "0.92rem",
              cursor: publishing ? "wait" : "pointer",
              boxShadow: publishing ? "none" : "0 8px 20px rgba(124,58,237,0.3)",
            }}
          >
            {publishing ? "Publishing\u2026" : `Publish \u{1F680}`}
          </button>
        </div>
      )}

      {/* ---- Post-publish share block ---- */}
      {published && storeUrl && (
        <>
          {/* Store URL with copy */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>
              Your store link
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                readOnly
                value={storeUrl}
                style={{
                  flex: 1, padding: "11px 14px", borderRadius: 10,
                  border: "1px solid #d1d5db", fontSize: "0.88rem",
                  background: "#f9fafb", color: "#374151", outline: "none",
                }}
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                style={{
                  padding: "11px 18px", borderRadius: 10,
                  border: "1px solid rgba(15,23,42,0.08)",
                  background: copied === "url" ? "#059669" : "#fff",
                  color: copied === "url" ? "#fff" : "#374151",
                  fontWeight: 600, fontSize: "0.82rem",
                  cursor: "pointer", whiteSpace: "nowrap",
                  transition: "all 0.2s",
                }}
              >
                {copied === "url" ? "Copied!" : "Copy"}
              </button>
            </div>
          </div>

          {/* Share actions: 3-up grid — Share on TikTok / Copy WhatsApp / Create another */}
          <div
            className="onb-success-actions"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 10,
              marginBottom: 24,
            }}
          >
            <ShareTile
              onClick={handleShareTikTok}
              icon={"\u{1F3B5}"}
              label="Share on TikTok"
              hint="Opens TikTok + copies your link"
              accent="#000000"
            />
            <ShareTile
              onClick={handleCopyWhatsApp}
              icon={"\u{1F4AC}"}
              label={copied === "whatsapp" ? "Message copied!" : "Copy WhatsApp message"}
              hint="Paste into family + friend chats"
              accent="#25D366"
              active={copied === "whatsapp"}
            />
            <ShareTile
              onClick={handleCreateAnother}
              icon={"\u2795"}
              label="Create another product"
              hint="Keep the momentum — add variant #2"
              accent={ONB_PURPLE}
            />
          </div>

          {/* Legacy quick-share row (Facebook / X) — kept small because
              TikTok + WhatsApp are the primary SA sellers' channels. */}
          <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "7px 14px", borderRadius: 8, background: "#1877F2", color: "#fff",
                fontWeight: 600, fontSize: "0.75rem", textDecoration: "none",
              }}
            >
              Facebook
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${shareText}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "7px 14px", borderRadius: 8, background: "#111", color: "#fff",
                fontWeight: 600, fontSize: "0.75rem", textDecoration: "none",
              }}
            >
              X (Twitter)
            </a>
          </div>
        </>
      )}

      {/* ---- Completion CTA ---- */}
      <button
        type="button"
        onClick={handleComplete}
        disabled={completed || !hasPublishedProduct}
        title={!hasPublishedProduct ? "Publish your product first" : undefined}
        style={{
          ...primaryBtn(completed || !hasPublishedProduct),
          width: "100%",
          padding: "14px",
          fontSize: "1rem",
        }}
      >
        {completed
          ? "Redirecting to dashboard\u2026"
          : hasPublishedProduct
            ? `Complete setup \u{1F389}`
            : "Publish a product to finish"}
      </button>

      <style>{`
        @media (max-width: 640px) {
          .onb-success-actions {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  ShareTile — one tile in the success-screen 3-up grid.              *
 *  Designed to feel tappable + distinct per-channel without needing  *
 *  per-channel brand SVGs (emoji carry the identity at this scale).  *
 * ------------------------------------------------------------------ */
function ShareTile({
  onClick,
  icon,
  label,
  hint,
  accent,
  active,
}: {
  onClick: () => void;
  icon: string;
  label: string;
  hint: string;
  accent: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6,
        padding: "14px 14px 12px",
        borderRadius: 14,
        border: `1px solid ${active ? accent : "rgba(15,23,42,0.08)"}`,
        background: active ? `${accent}14` : "#fff",
        cursor: "pointer", textAlign: "left",
        transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
        boxShadow: "0 2px 8px rgba(15,23,42,0.04)",
      }}
    >
      <div
        aria-hidden
        style={{
          width: 36, height: 36, borderRadius: 10,
          background: `${accent}14`,
          color: accent,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: "1.2rem",
        }}
      >
        {icon}
      </div>
      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#111827", lineHeight: 1.25 }}>
        {label}
      </div>
      <div style={{ fontSize: "0.72rem", color: "#6b7280", lineHeight: 1.35 }}>
        {hint}
      </div>
    </button>
  );
}
