import { Link, useSearchParams } from "react-router-dom";

type ReturnState = "success" | "cancelled" | "error";

export function CheckoutReturnPage({ state }: { state: ReturnState }) {
  const [params] = useSearchParams();
  const ref = params.get("ref") || "";
  const store = params.get("store") || "";
  const storeUrl = store ? `/store/${store}` : "/";

  if (state === "success") {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>&#10003;</div>
          <h2>Payment Successful!</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            {ref ? (
              <>Your order <strong>{ref}</strong> has been confirmed.</>
            ) : (
              <>Your order has been confirmed.</>
            )}
            <br />You'll receive a confirmation email shortly.
          </p>
          <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "center", flexWrap: "wrap" }}>
            {ref && (
              <Link to={`/track-order?ref=${ref}`} className="btn" style={{ textDecoration: "none" }}>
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
