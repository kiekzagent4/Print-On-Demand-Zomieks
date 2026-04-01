import { useEffect, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";

const API_BASE = "/api";
const IS_LOCAL_DEV = typeof window !== "undefined" && window.location.hostname === "localhost";

type ReturnState = "success" | "cancelled" | "error";
type PaymentVerification = "verifying" | "confirmed" | "pending" | "failed";

export function CheckoutReturnPage({ state }: { state: ReturnState }) {
  const [params] = useSearchParams();
  const ref = params.get("ref") || "";
  const store = params.get("store") || "";
  const storeUrl = store ? `/store/${store}` : "/";
  const [verification, setVerification] = useState<PaymentVerification>("verifying");
  const simulated = useRef(false);

  useEffect(() => {
    if (state !== "success" || !ref) return;

    // Check if the user actually returned from Ozow with payment confirmation.
    // Ozow appends Status, TransactionReference, etc. to the return URL.
    // Only simulate the webhook (in local dev) if Ozow returned the user with
    // a completed status — otherwise the order was navigated to directly
    // without actual payment.
    const ozowStatus = params.get("Status") || params.get("status");
    const ozowTxRef = params.get("TransactionReference") || params.get("transactionReference");
    const hasOzowReturn = !!(ozowStatus || ozowTxRef);

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 10; // 30 seconds (3s intervals)

    // In local dev, simulate the webhook since Ozow can't reach localhost
    // BUT only when the user genuinely returned from Ozow (has Ozow URL params)
    async function simulateWebhook() {
      if (simulated.current) return;
      simulated.current = true;
      try {
        await fetch(`${API_BASE}/payments/ozow/simulate-success`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderRef: ref }),
        });
      } catch {
        // Ignore — polling will pick up the status
      }
    }

    async function pollStatus() {
      if (cancelled) return;
      try {
        const res = await fetch(`${API_BASE}/orders/track/${encodeURIComponent(ref)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.status === "paid" || data.fulfillmentStatus === "processing" || data.fulfillmentStatus === "shipped" || data.fulfillmentStatus === "delivered") {
            if (!cancelled) setVerification("confirmed");
            return; // Stop polling
          }
        }
      } catch {
        // Network error — keep polling
      }

      attempts++;
      if (attempts >= maxAttempts) {
        if (!cancelled) setVerification("pending");
        return;
      }

      setTimeout(pollStatus, 3000);
    }

    // Start: in dev, simulate first then poll; in prod, just poll
    // Only simulate if user actually came back from Ozow (has return params)
    if (IS_LOCAL_DEV && hasOzowReturn) {
      simulateWebhook().then(() => setTimeout(pollStatus, 1000));
    } else {
      pollStatus();
    }

    return () => { cancelled = true; };
  }, [state, ref, params]);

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
              <h2>Payment Confirmed!</h2>
              <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
                {ref ? (
                  <>Your order <strong>{ref}</strong> has been confirmed and is being processed.</>
                ) : (
                  <>Your order has been confirmed and is being processed.</>
                )}
                <br />You'll receive a confirmation email shortly.
              </p>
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
          Something went wrong with your payment. Please try again or contact support.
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
