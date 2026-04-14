import { useEffect, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useCart } from "../../context/CartContext";

const API_BASE = "/api";
const IS_LOCAL_DEV = typeof window !== "undefined" && window.location.hostname === "localhost";
const PENDING_CHECKOUT_KEY = "zomieks_pending_checkout";

type ReturnState = "success" | "cancelled" | "error";
type PaymentVerification = "verifying" | "confirmed" | "pending" | "failed";

export function CheckoutReturnPage({ state }: { state: ReturnState }) {
  const [params] = useSearchParams();
  const ref = params.get("ref") || "";
  const store = params.get("store") || "";
  const storeUrl = store ? `/store/${store}` : "/";
  const [verification, setVerification] = useState<PaymentVerification>("verifying");
  const simulated = useRef(false);
  const { clearCart, restoreItems } = useCart();

  // On confirmed payment, clear cart and pending checkout.
  // On cancel/error, restore cart from pending checkout snapshot.
  useEffect(() => {
    if (state === "cancelled" || state === "error") {
      try {
        const raw = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
        if (raw) {
          const pending = JSON.parse(raw);
          // Only restore if < 1 hour old
          if (pending.items?.length && Date.now() - pending.savedAt < 3600000) {
            restoreItems(pending.items, pending.storeSlug);
          }
          sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
        }
      } catch { /* non-critical */ }
    }
  }, [state, restoreItems]);

  useEffect(() => {
    if (state !== "success" || !ref) return;

    const ozowStatus = params.get("Status") || params.get("status");
    const ozowTxRef = params.get("TransactionReference") || params.get("transactionReference");
    const hasOzowReturn = !!(ozowStatus || ozowTxRef);

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 10;

    async function simulateWebhook() {
      if (simulated.current) return;
      simulated.current = true;
      try {
        await fetch(`${API_BASE}/payments/ozow/simulate-success`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderRef: ref }),
          credentials: "include",
        });
      } catch { /* Ignore */ }
    }

    async function pollStatus() {
      if (cancelled) return;
      try {
        const res = await fetch(`${API_BASE}/orders/track/${encodeURIComponent(ref)}`, { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (data.status === "paid" || data.fulfillmentStatus === "processing" || data.fulfillmentStatus === "shipped" || data.fulfillmentStatus === "delivered") {
            if (!cancelled) {
              setVerification("confirmed");
              // Payment confirmed — now safe to clear cart
              clearCart();
              sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
            }
            return;
          }
        }
      } catch { /* keep polling */ }

      attempts++;
      if (attempts >= maxAttempts) {
        if (!cancelled) setVerification("pending");
        return;
      }
      setTimeout(pollStatus, 3000);
    }

    if (IS_LOCAL_DEV && hasOzowReturn) {
      simulateWebhook().then(() => setTimeout(pollStatus, 1000));
    } else {
      pollStatus();
    }

    return () => { cancelled = true; };
  }, [state, ref, params, clearCart]);

  if (state === "success") {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          {verification === "verifying" && (
            <>
              <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)", animation: "pulse 1.5s infinite" }}>&#9203;</div>
              <h2>Verifying Payment...</h2>
              <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
                Confirming your payment with Ozow. This usually takes a few seconds.
              </p>
            </>
          )}
          {verification === "confirmed" && (
            <>
              <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)", color: "#22c55e" }}>&#10003;</div>
              <h2>Payment confirmed!</h2>
              <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
                {ref ? (
                  <>Your order <strong>{ref}</strong> has been confirmed and is being processed.</>
                ) : (
                  <>Your order has been confirmed and is being processed.</>
                )}
                <br />You'll receive a confirmation email shortly.
              </p>

              {/* Loyalty + amplification hook — every completed order is a
                  chance for the buyer to bring the seller their next sale.
                  Only shown when we know which store they came from. */}
              {store && (
                <div
                  style={{
                    marginTop: "var(--space-4)",
                    padding: "14px 16px",
                    background: "linear-gradient(135deg, #f0fdf4, #faf5ff)",
                    border: "1px solid #d1fae5",
                    borderRadius: 12,
                    textAlign: "left",
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "#0f172a", marginBottom: 4 }}>
                    Love the design? Help the seller out.
                  </div>
                  <p style={{ margin: "0 0 10px", fontSize: "0.82rem", color: "#475569" }}>
                    Most South African brands grow from one share at a time. Send the store to a friend who'd wear it.
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`Just bought from this SA brand — you'd love it 👇\n${window.location.origin}/store/${store}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        padding: "8px 14px",
                        borderRadius: 8,
                        background: "#25D366",
                        color: "#fff",
                        fontSize: "0.82rem",
                        fontWeight: 700,
                        textDecoration: "none",
                      }}
                    >
                      Share on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}/store/${store}`;
                        navigator.clipboard.writeText(url).catch(() => {});
                      }}
                      style={{
                        padding: "8px 14px",
                        borderRadius: 8,
                        background: "#fff",
                        color: "#374151",
                        border: "1px solid #d1d5db",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Copy store link
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {verification === "pending" && (
            <>
              <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)", color: "#f59e0b" }}>&#9203;</div>
              <h2>Payment Being Verified</h2>
              <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
                {ref ? (
                  <>Your payment for order <strong>{ref}</strong> is being processed by Ozow.</>
                ) : (
                  <>Your payment is being processed by Ozow.</>
                )}
                <br />You'll receive a confirmation email once verified. This can take up to a few minutes.
              </p>
            </>
          )}
          <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "center", flexWrap: "wrap" }}>
            {ref && (
              <Link to={`/track-order?ref=${ref}${store ? `&store=${encodeURIComponent(store)}` : ""}`} className="btn" style={{ textDecoration: "none" }}>
                Track Your Order
              </Link>
            )}
            <Link to={storeUrl} className="btn btn-secondary" style={{ textDecoration: "none" }}>
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (state === "cancelled") {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>&#10007;</div>
          <h2>Payment Cancelled</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            Your payment was cancelled. No charges have been made.
            {" "}Your cart has been restored.
          </p>
          <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "center", flexWrap: "wrap" }}>
            <Link to="/checkout" className="btn" style={{ textDecoration: "none" }}>
              Try Again
            </Link>
            <Link to={storeUrl} className="btn btn-secondary" style={{ textDecoration: "none" }}>
              Back to Store
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // error state
  return (
    <div className="checkout-page">
      <div className="checkout-card" style={{ textAlign: "center" }}>
        <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>&#9888;</div>
        <h2>Payment Error</h2>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
          Something went wrong with your payment. Your cart has been restored. Please try again or contact support.
        </p>
        <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "center", flexWrap: "wrap" }}>
          <Link to="/checkout" className="btn" style={{ textDecoration: "none" }}>
            Try Again
          </Link>
          <Link to={storeUrl} className="btn btn-secondary" style={{ textDecoration: "none" }}>
            Back to Store
          </Link>
        </div>
      </div>
    </div>
  );
}
