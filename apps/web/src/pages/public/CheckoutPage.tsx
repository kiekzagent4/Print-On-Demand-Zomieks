import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { API_BASE as API } from "../../lib/api";

type CheckoutState = "form" | "processing" | "success" | "error";

interface CartItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  sellerId: string;
  imageUrl?: string;
  tshirtColor: string;
}

const SHIPPING_FLAT = 100;

export function CheckoutPage() {
  const [params] = useSearchParams();
  const [state, setState] = useState<CheckoutState>("form");
  const [item, setItem] = useState<CartItem | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [orderRef, setOrderRef] = useState("");
  const [error, setError] = useState("");
  const [shippingAmount, setShippingAmount] = useState(SHIPPING_FLAT);
  const referralCode = params.get("ref") || params.get("referralCode") || "";

  // Fetch shipping amount from platform settings
  useEffect(() => {
    fetch(`${API}/pricing-settings`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.shippingFlat) setShippingAmount(data.shippingFlat); })
      .catch(() => { /* use default */ });
  }, []);

  // Load product from query params
  useEffect(() => {
    const productId = params.get("productId");
    const productName = params.get("productName") || "Product";
    const price = parseFloat(params.get("price") || "0");
    const sellerId = params.get("sellerId") || "";
    const imageUrl = params.get("imageUrl") || undefined;
    const tshirtColor = params.get("color") || "#1A1A1A";

    if (productId && price > 0) {
      setItem({ productId, productName, price, quantity: 1, sellerId, imageUrl, tshirtColor });
      // Track checkout started
      if (sellerId) {
        try {
          navigator.sendBeacon(
            `${API}/analytics/checkout-event`,
            new Blob([JSON.stringify({ sellerId, eventType: "started" })], { type: "application/json" })
          );
        } catch { /* silent */ }
      }
    }
  }, [params]);

  const subtotal = item ? item.price * item.quantity : 0;
  const checkoutTotal = subtotal + shippingAmount;
  const vatAmount = checkoutTotal * (15 / 115); // VAT-inclusive extraction

  const handleCheckout = async () => {
    if (!item) return;
    if (!email) { setError("Email is required"); return; }
    if (!name) { setError("Full name is required"); return; }

    setState("processing");
    setError("");

    try {
      const res = await fetch(`${API}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: item.productId,
          quantity: item.quantity,
          buyerEmail: email,
          buyerName: name,
          buyerPhone: phone,
          shippingAddress: `${address}, ${city}, ${province}, ${postalCode}`,
          tshirtColor: item.tshirtColor,
          tshirtSize: params.get("size") || "M",
          referralCode: referralCode || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Checkout failed");
      }

      const data = await res.json();
      setOrderRef(data.orderRef);

      // Simulate OZOW redirect — in production this would redirect to OZOW payment page
      setTimeout(async () => {
        try {
          await fetch(`${API}/payments/ozow/webhook`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              providerReference: data.providerReference,
              status: "paid",
            }),
          });
        } catch {
          // Webhook might fail in dev, that's ok
        }
        try {
          navigator.sendBeacon(
            `${API}/analytics/checkout-event`,
            new Blob([JSON.stringify({ sellerId: item.sellerId, eventType: "completed" })], { type: "application/json" })
          );
        } catch { /* silent */ }
        setState("success");
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      try {
        navigator.sendBeacon(
          `${API}/analytics/checkout-event`,
          new Blob([JSON.stringify({ sellerId: item.sellerId, eventType: "abandoned" })], { type: "application/json" })
        );
      } catch { /* silent */ }
      setState("error");
    }
  };

  if (!item) {
    return (
      <div className="checkout-page">
        <div className="checkout-card">
          <h2>No product selected</h2>
          <p style={{ color: "var(--color-text-secondary)" }}>
            Please select a product from a store to begin checkout.
          </p>
          <Link to="/" className="btn" style={{ textDecoration: "none", marginTop: "var(--space-4)", display: "inline-block" }}>
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  if (state === "success") {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>✅</div>
          <h2>Payment Successful!</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            Your order <strong>{orderRef}</strong> has been placed.
            You'll receive a confirmation email at <strong>{email}</strong>.
          </p>
          <div className="card" style={{ textAlign: "left", marginBottom: "var(--space-4)" }}>
            <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
              <strong>Note:</strong> All sales are final. No refunds or exchanges.
              You can track your order using the reference above.
            </p>
          </div>
          <Link
            to={`/track-order?ref=${orderRef}`}
            className="btn"
            style={{ textDecoration: "none" }}
          >
            Track Your Order
          </Link>
        </div>
      </div>
    );
  }

  if (state === "processing") {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div className="spinner" style={{ margin: "0 auto var(--space-6)" }} />
          <h2>Processing Payment…</h2>
          <p style={{ color: "var(--color-text-secondary)" }}>
            Connecting to OZOW for secure instant EFT payment.
            Please do not close this window.
          </p>
          <div style={{ marginTop: "var(--space-4)", padding: "var(--space-3)", background: "rgba(99, 102, 241, 0.1)", borderRadius: "var(--radius-md)", border: "1px solid rgba(99, 102, 241, 0.2)" }}>
            <p style={{ fontSize: "0.85rem", color: "#a5b4fc", margin: 0 }}>
              Secure bank-to-bank payment via OZOW
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="checkout-layout">
        {/* Order summary */}
        <div className="checkout-summary">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Order Summary</h3>
          <div className="checkout-item">
            {item.imageUrl && (
              <img src={item.imageUrl} alt={item.productName} className="checkout-item__img" loading="lazy" decoding="async" />
            )}
            <div className="checkout-item__info">
              <div style={{ fontWeight: 600 }}>{item.productName}</div>
              <div style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: 6 }}>
                Qty: {item.quantity}
                <span style={{ width: 14, height: 14, borderRadius: 3, background: item.tshirtColor, border: "1px solid #ccc", display: "inline-block" }} />
                {item.tshirtColor === "#FFFFFF" ? "White" : item.tshirtColor === "#1A1A1A" ? "Black" : ""}
              </div>
              <span style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>Size: {params.get("size") || "M"}</span>
            </div>
            <div style={{ fontWeight: 700 }}>R{item.price.toFixed(2)}</div>
          </div>
          <div className="checkout-divider" />

          <div className="checkout-totals">
            <div className="checkout-totals__row">
              <span>Product</span>
              <span>R{subtotal.toFixed(2)}</span>
            </div>
            <div className="checkout-totals__row">
              <span>Shipping (nationwide)</span>
              <span>R{shippingAmount.toFixed(2)}</span>
            </div>
            <div className="checkout-divider" />
            <div className="checkout-totals__row checkout-totals__total">
              <span>Total</span>
              <span>R{checkoutTotal.toFixed(2)}</span>
            </div>
            <div className="checkout-totals__row" style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
              <span>Includes VAT (15%)</span>
              <span>R{vatAmount.toFixed(2)}</span>
            </div>
          </div>

          {referralCode && (
            <div style={{ marginTop: "var(--space-3)", padding: "var(--space-2) var(--space-3)", background: "rgba(34, 197, 94, 0.1)", borderRadius: "var(--radius-md)", border: "1px solid rgba(34, 197, 94, 0.2)", fontSize: "0.82rem", color: "#4ade80" }}>
              Referral code applied: <strong>{referralCode}</strong>
            </div>
          )}

          <div style={{ marginTop: "var(--space-4)", padding: "var(--space-3)", background: "rgba(248, 113, 113, 0.1)", borderRadius: "var(--radius-md)", border: "1px solid rgba(248, 113, 113, 0.2)" }}>
            <p style={{ fontSize: "0.8rem", color: "#fca5a5", margin: 0 }}>
              All sales are final. No refunds or exchanges.
            </p>
          </div>
        </div>

        {/* Checkout form */}
        <div className="checkout-form">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Shipping Details</h3>

          {error && (
            <div style={{ background: "rgba(248, 113, 113, 0.1)", color: "#fca5a5", padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid rgba(248, 113, 113, 0.2)" }}>
              {error}
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="checkout-name">Full Name *</label>
            <input type="text" className="form-input" id="checkout-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="John Doe" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="checkout-email">Email *</label>
            <input type="email" className="form-input" id="checkout-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="checkout-phone">Phone</label>
            <input type="tel" className="form-input" id="checkout-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="082 123 4567" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="checkout-address">Street Address</label>
            <input type="text" className="form-input" id="checkout-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Main Street" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
            <div className="form-group">
              <label className="form-label" htmlFor="checkout-city">City</label>
              <input type="text" className="form-input" id="checkout-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="checkout-province">Province</label>
              <select className="form-input" id="checkout-province" value={province} onChange={(e) => setProvince(e.target.value)}>
                <option value="">Select…</option>
                <option>Eastern Cape</option>
                <option>Free State</option>
                <option>Gauteng</option>
                <option>KwaZulu-Natal</option>
                <option>Limpopo</option>
                <option>Mpumalanga</option>
                <option>North West</option>
                <option>Northern Cape</option>
                <option>Western Cape</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="checkout-postal">Postal Code</label>
            <input type="text" className="form-input" id="checkout-postal" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="2000" />
          </div>

          <button
            type="button"
            className="btn w-full"
            style={{ marginTop: "var(--space-4)", padding: "var(--space-3)", fontSize: "1rem" }}
            onClick={handleCheckout}
            disabled={state !== "form"}
          >
            Pay R{checkoutTotal.toFixed(2)} with OZOW
          </button>

          <div style={{ textAlign: "center", marginTop: "var(--space-3)" }}>
            <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
              Secure payment via OZOW instant EFT. Bank-to-bank, no card needed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
