import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE, authFetch } from "../../../../lib/api";
import { useAuth } from "../../../../context/AuthContext";
import type { useOnboardingWizard } from "../useOnboardingWizard";
import type { DashboardViewModel } from "../../../../hooks/dashboardViewModel.types";

type Props = {
  wizard: ReturnType<typeof useOnboardingWizard>;
  vm: DashboardViewModel;
  onNext: () => void;
  onSkip: () => void;
};

export function PublishShareStep({ wizard, vm, onNext }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const product = vm.products[0];
  const storeUrl = user?.storeSlug ? `${window.location.origin}/store/${user.storeSlug}` : "";

  const [published, setPublished] = useState(product?.status === "published");
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [completed, setCompleted] = useState(false);

  const handlePublish = async () => {
    if (!product || published) return;
    setPublishing(true);
    try {
      const res = await authFetch(`${API_BASE}/seller/products/${product.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: "published" }),
      });
      if (res.ok) setPublished(true);
    } catch { /* ignore */ }
    setPublishing(false);
  };

  const handleCopyUrl = useCallback(() => {
    if (storeUrl) {
      navigator.clipboard.writeText(storeUrl).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [storeUrl]);

  const handleComplete = async () => {
    setShowConfetti(true);
    await onNext();
    setCompleted(true);
  };

  // Redirect after confetti
  useEffect(() => {
    if (completed) {
      const timer = setTimeout(() => navigate("/dashboard", { replace: true }), 2500);
      return () => clearTimeout(timer);
    }
  }, [completed, navigate]);

  const shareText = encodeURIComponent(`Check out my store on Zomieks! ${storeUrl}`);

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "32px 28px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", position: "relative", overflow: "hidden" }}>
      {/* Confetti overlay */}
      {showConfetti && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 10, pointerEvents: "none",
          display: "flex", justifyContent: "center", alignItems: "center",
        }}>
          <div style={{ fontSize: "4rem", animation: "confettiBounce 0.6s ease" }}>&#127881;</div>
          <style>{`
            @keyframes confettiBounce {
              0% { transform: scale(0) rotate(-20deg); opacity: 0; }
              50% { transform: scale(1.3) rotate(10deg); opacity: 1; }
              100% { transform: scale(1) rotate(0deg); opacity: 1; }
            }
          `}</style>
        </div>
      )}

      <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem", fontWeight: 700, color: "#111827" }}>
        {completed ? "You're All Set!" : "Publish & Share"}
      </h2>
      <p style={{ color: "#6b7280", fontSize: "0.85rem", margin: "0 0 24px" }}>
        {completed
          ? "Your store is live. Start sharing it with the world!"
          : "Make your product visible and share your store link."}
      </p>

      {/* Publish section */}
      {product && !published && (
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: "#f8f7ff", borderRadius: 12, padding: "14px 18px", marginBottom: 20,
          border: "1px solid #ede9fe",
        }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: "0.88rem", color: "#111827" }}>{product.name || "Your Design"}</div>
            <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>Status: Draft</div>
          </div>
          <button type="button" className="btn-success" onClick={handlePublish} disabled={publishing}
            style={{
              padding: "8px 20px", borderRadius: 8, border: "none",
              background: "#059669", color: "#fff", fontWeight: 700,
              fontSize: "0.82rem", cursor: publishing ? "wait" : "pointer",
            }}>
            {publishing ? "..." : "Publish"}
          </button>
        </div>
      )}

      {published && (
        <div style={{
          background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12,
          padding: "12px 18px", marginBottom: 20, fontSize: "0.88rem", color: "#065f46", fontWeight: 600,
        }}>
          Your product is live!
        </div>
      )}

      {/* Store URL */}
      {storeUrl && (
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 6, color: "#374151" }}>
            Your Store Link
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type="text"
              readOnly
              value={storeUrl}
              style={{
                flex: 1, padding: "10px 14px", borderRadius: 10,
                border: "1px solid #d1d5db", fontSize: "0.85rem", background: "#f9fafb",
                color: "#374151", outline: "none",
              }}
            />
            <button type="button" className="btn-outline" onClick={handleCopyUrl}
              style={{
                padding: "10px 16px", borderRadius: 10, border: "1px solid #d1d5db",
                background: copied ? "#059669" : "#fff", color: copied ? "#fff" : "#374151",
                fontWeight: 600, fontSize: "0.82rem", cursor: "pointer", whiteSpace: "nowrap",
                transition: "all 0.2s",
              }}>
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {/* Share links */}
      {storeUrl && (
        <div style={{ display: "flex", gap: 10, marginBottom: 28, flexWrap: "wrap" }}>
          <a href={`https://wa.me/?text=${shareText}`} target="_blank" rel="noopener noreferrer"
            style={{
              padding: "8px 16px", borderRadius: 8, background: "#25D366", color: "#fff",
              fontWeight: 600, fontSize: "0.8rem", textDecoration: "none",
            }}>
            WhatsApp
          </a>
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}`} target="_blank" rel="noopener noreferrer"
            style={{
              padding: "8px 16px", borderRadius: 8, background: "#1877F2", color: "#fff",
              fontWeight: 600, fontSize: "0.8rem", textDecoration: "none",
            }}>
            Facebook
          </a>
          <a href={`https://twitter.com/intent/tweet?text=${shareText}`} target="_blank" rel="noopener noreferrer"
            style={{
              padding: "8px 16px", borderRadius: 8, background: "#1DA1F2", color: "#fff",
              fontWeight: 600, fontSize: "0.8rem", textDecoration: "none",
            }}>
            Twitter
          </a>
        </div>
      )}

      <button type="button" className="btn-primary" onClick={handleComplete} disabled={completed}
        style={{
          width: "100%", padding: "14px", borderRadius: 12, border: "none",
          background: completed ? "#059669" : "linear-gradient(135deg, #7b2cbf, #6366f1)",
          color: "#fff", fontWeight: 700, fontSize: "1rem", cursor: completed ? "default" : "pointer",
        }}>
        {completed ? "Redirecting to Dashboard..." : "Complete Setup"}
      </button>
    </div>
  );
}
