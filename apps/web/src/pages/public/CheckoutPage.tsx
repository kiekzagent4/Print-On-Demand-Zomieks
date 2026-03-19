import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { API_BASE as API } from "../../lib/api";
import { useCart } from "../../context/CartContext";
import { validateForm, validateField, field, required, email as emailRule, phone as phoneRule, postalCode as postalCodeRule, minLength } from "../../lib/validation";
import { FormField } from "../../components/FormField";

const checkoutSchema = {
  fullName: field(required("Full name is required"), minLength(2, "Name must be at least 2 characters")),
  email: field(required("Email is required"), emailRule()),
  phone: field(required("Phone number is required"), phoneRule()),
  address: field(required("Street address is required")),
  city: field(required("City is required")),
  province: field(required("Province is required")),
  postalCode: field(required("Postal code is required"), postalCodeRule()),
};

type CheckoutState = "form" | "processing" | "redirecting" | "success" | "error";

const SHIPPING_FLAT = 100;
const VAT_RATE = 15;

const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "Royal Blue",
  "#DC2626": "Red", "#16A34A": "Green", "#7C3AED": "Purple",
  "#F59E0B": "Gold", "#EC4899": "Pink", "#6B7280": "Grey", "#0891B2": "Teal",
};

export function CheckoutPage() {
  const { items, subtotal, clearCart, storeSlug } = useCart();
  const [state, setState] = useState<CheckoutState>("form");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [orderRefs, setOrderRefs] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  const handleBlur = useCallback((fieldName: string, value: string) => {
    const schema = checkoutSchema[fieldName as keyof typeof checkoutSchema];
    if (schema) {
      setFieldErrors((prev) => ({ ...prev, [fieldName]: validateField(schema, value) }));
    }
  }, []);

  const [shippingAmount, setShippingAmount] = useState(SHIPPING_FLAT);
  const [vatRatePercent, setVatRatePercent] = useState(VAT_RATE);

  useEffect(() => {
    fetch(`${API}/pricing-settings`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.shippingFlat !== undefined) setShippingAmount(data.shippingFlat);
        if (data?.vatRatePercent !== undefined) setVatRatePercent(data.vatRatePercent);
      })
      .catch(() => {});
  }, []);

  const checkoutTotal = subtotal + shippingAmount;
  const vatAmount = checkoutTotal * (vatRatePercent / (100 + vatRatePercent));

  /** Submit a hidden HTML form to Ozow — the browser does the redirect */
  const submitOzowForm = (action: string, fields: Record<string, string>) => {
    // Validate form action URL — only allow Ozow payment gateway
    if (!action.startsWith("https://pay.ozow.com") && !action.startsWith("https://paytest.ozow.com")) {
      setError("Invalid payment form action URL.");
      return;
    }
    const form = document.createElement("form");
    form.method = "POST";
    form.action = action;
    form.style.display = "none";
    for (const [key, value] of Object.entries(fields)) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = key;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  };

  const handleCheckout = async () => {
    if (items.length === 0) return;

    const { valid, errors: newErrors } = validateForm(checkoutSchema, {
      fullName: name, email, phone, address, city, province, postalCode,
    });
    setFieldErrors(newErrors);
    if (!valid) return;

    setState("processing");
    setError("");

    try {
      const shippingAddr = `${address}, ${city}, ${province}, ${postalCode}`;

      // Track analytics before redirect (beacon survives page unload)
      const sellerId = items[0]?.sellerId;
      if (sellerId) {
        try {
          navigator.sendBeacon(
            `${API}/analytics/checkout-event`,
            new Blob([JSON.stringify({ sellerId, eventType: "completed" })], { type: "application/json" })
          );
        } catch { /* silent */ }
      }

      if (items.length === 1) {
        // Single-item checkout
        const item = items[0];
        const res = await fetch(`${API}/checkout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: item.productId,
            quantity: item.quantity,
            buyerEmail: email,
            buyerName: name,
            buyerPhone: phone,
            shippingAddress: shippingAddr,
            tshirtColor: item.tshirtColor,
            tshirtSize: item.size || "M",
          }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error || "Checkout failed");
        }

        const data = await res.json() as {
          orderRef: string;
          checkout?: { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string };
        };
        setOrderRefs([data.orderRef]);

        if (data.checkout?.method === "form_post" && data.checkout.action && data.checkout.fields) {
          setState("redirecting");
          clearCart();
          submitOzowForm(data.checkout.action, data.checkout.fields);
          return;
        }

        if (data.checkout?.redirectUrl && !data.checkout.redirectUrl.startsWith("/checkout/simulated")) {
          const url = data.checkout.redirectUrl;
          if ((!url.startsWith("/") || url.startsWith("//")) && !url.startsWith("https://pay.ozow.com")) {
            setError("Invalid payment redirect URL."); return;
          }
          setState("redirecting");
          clearCart();
          window.location.href = url;
          return;
        }
      } else {
        // Multi-item cart checkout — one Ozow payment for the whole cart
        const res = await fetch(`${API}/cart/checkout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              tshirtColor: item.tshirtColor,
              tshirtSize: item.size || "M",
            })),
            buyerEmail: email,
            buyerName: name,
            buyerPhone: phone,
            shippingAddress: shippingAddr,
          }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error || "Cart checkout failed");
        }

        const data = await res.json() as {
          orderRefs: string[];
          checkout?: { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string };
        };
        setOrderRefs(data.orderRefs ?? []);

        if (data.checkout?.method === "form_post" && data.checkout.action && data.checkout.fields) {
          setState("redirecting");
          clearCart();
          submitOzowForm(data.checkout.action, data.checkout.fields);
          return;
        }

        if (data.checkout?.redirectUrl && !data.checkout.redirectUrl.startsWith("/checkout/simulated")) {
          const url = data.checkout.redirectUrl;
          if ((!url.startsWith("/") || url.startsWith("//")) && !url.startsWith("https://pay.ozow.com")) {
            setError("Invalid payment redirect URL."); return;
          }
          setState("redirecting");
          clearCart();
          window.location.href = url;
          return;
        }
      }

      // Dev / simulated payment — show success immediately
      clearCart();
      setState("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setState("error");
    }
  };

  if (items.length === 0 && state === "form") {
    return (
      <div className="checkout-page">
        <div className="checkout-card">
          <h2>Your cart is empty</h2>
          <p style={{ color: "var(--color-text-secondary)" }}>
            Add items from a store to begin checkout.
          </p>
          <Link to={storeSlug ? `/store/${storeSlug}` : "/"} className="btn" style={{ textDecoration: "none", marginTop: "var(--space-4)", display: "inline-block" }}>
            {storeSlug ? "Back to Store" : "Go Home"}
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
          <h2>Order Placed!</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            {orderRefs.length === 1 ? (
              <>Your order <strong>{orderRefs[0]}</strong> has been placed.</>
            ) : (
              <>Your {orderRefs.length} orders have been placed: {orderRefs.map((r, i) => (
                <span key={r}><strong>{r}</strong>{i < orderRefs.length - 1 ? ", " : ""}</span>
              ))}</>
            )}
            <br />You'll receive a confirmation email at <strong>{email}</strong>.
          </p>
          <div className="card" style={{ textAlign: "left", marginBottom: "var(--space-4)" }}>
            <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
              <strong>Note:</strong> All sales are final. No refunds or exchanges.
            </p>
          </div>
          {orderRefs[0] && (
            <Link to={`/track-order?ref=${orderRefs[0]}`} className="btn" style={{ textDecoration: "none" }}>
              Track Your Order
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (state === "processing" || state === "redirecting") {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div className="spinner" style={{ margin: "0 auto var(--space-6)" }} />
          <h2>{state === "redirecting" ? "Redirecting to Ozow..." : "Processing Payment..."}</h2>
          <p style={{ color: "var(--color-text-secondary)" }}>
            {state === "redirecting"
              ? "You'll be redirected to Ozow for secure instant EFT payment."
              : "Please do not close this window."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="checkout-layout">
        {/* Order summary */}
        <div className="checkout-summary">
          <h3 style={{ marginBottom: "var(--space-4)" }}>
            Order Summary ({items.length} {items.length === 1 ? "item" : "items"})
          </h3>
          {items.map((item) => (
            <div key={`${item.productId}-${item.tshirtColor}-${item.size}`} className="checkout-item">
              {item.imageUrl && (
                <img src={item.imageUrl} alt={item.productName} className="checkout-item__img" loading="lazy" />
              )}
              <div className="checkout-item__info">
                <div style={{ fontWeight: 600 }}>{item.productName}</div>
                <div style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: 6 }}>
                  Qty: {item.quantity}
                  <span style={{ width: 14, height: 14, borderRadius: 3, background: item.tshirtColor, border: "1px solid #ccc", display: "inline-block" }} />
                  {COLOR_NAMES[item.tshirtColor.toUpperCase()] || ""}
                </div>
                <span style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>Size: {item.size || "M"}</span>
              </div>
              <div style={{ fontWeight: 700 }}>R{(item.price * item.quantity).toFixed(2)}</div>
            </div>
          ))}
          <div className="checkout-divider" />

          <div className="checkout-totals">
            <div className="checkout-totals__row">
              <span>Subtotal</span>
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
              <span>Includes VAT ({vatRatePercent.toFixed(0)}%)</span>
              <span>R{vatAmount.toFixed(2)}</span>
            </div>
          </div>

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

          <FormField label="Full Name *" htmlFor="checkout-name" error={fieldErrors.fullName}>
            <input type="text" className="form-input" id="checkout-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => handleBlur("fullName", name)} placeholder="John Doe" />
          </FormField>
          <FormField label="Email *" htmlFor="checkout-email" error={fieldErrors.email}>
            <input type="email" className="form-input" id="checkout-email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => handleBlur("email", email)} placeholder="you@example.com" />
          </FormField>
          <FormField label="Phone *" htmlFor="checkout-phone" error={fieldErrors.phone}>
            <input type="tel" className="form-input" id="checkout-phone" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => handleBlur("phone", phone)} placeholder="082 123 4567" />
          </FormField>
          <FormField label="Street Address *" htmlFor="checkout-address" error={fieldErrors.address}>
            <input type="text" className="form-input" id="checkout-address" value={address} onChange={(e) => setAddress(e.target.value)} onBlur={() => handleBlur("address", address)} placeholder="123 Main Street" />
          </FormField>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
            <FormField label="City *" htmlFor="checkout-city" error={fieldErrors.city}>
              <input type="text" className="form-input" id="checkout-city" value={city} onChange={(e) => setCity(e.target.value)} onBlur={() => handleBlur("city", city)} />
            </FormField>
            <FormField label="Province *" htmlFor="checkout-province" error={fieldErrors.province}>
              <select className="form-input" id="checkout-province" value={province} onChange={(e) => setProvince(e.target.value)} onBlur={() => handleBlur("province", province)}>
                <option value="">Select...</option>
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
            </FormField>
          </div>
          <FormField label="Postal Code *" htmlFor="checkout-postal" error={fieldErrors.postalCode}>
            <input type="text" className="form-input" id="checkout-postal" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} onBlur={() => handleBlur("postalCode", postalCode)} placeholder="2000" />
          </FormField>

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
