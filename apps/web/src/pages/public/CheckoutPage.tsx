import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE as API } from "../../lib/api";
import { useCart } from "../../context/CartContext";
import { validateForm, validateField, field, required, email as emailRule, phone as phoneRule, postalCode as postalCodeRule, minLength } from "../../lib/validation";
import { FormField } from "../../components/FormField";
import { TrustBar } from "../../components/TrustBar";

const checkoutSchema = {
  fullName: field(required("Full name is required"), minLength(2, "Name must be at least 2 characters")),
  email: field(required("Email is required"), emailRule()),
  phone: field(required("Phone number is required"), phoneRule()),
  address: field(required("Street address is required")),
  city: field(required("City is required")),
  province: field(required("Province is required")),
  postalCode: field(required("Postal code is required"), postalCodeRule()),
};

type CheckoutState = "form" | "processing" | "redirecting" | "dev_payment" | "success" | "error";

const PENDING_CHECKOUT_KEY = "zomieks_pending_checkout";
const SHIPPING_FLAT = 100;
const VAT_RATE = 15;

const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "Royal Blue",
  "#DC2626": "Red", "#16A34A": "Green", "#7C3AED": "Purple",
  "#F59E0B": "Gold", "#EC4899": "Pink", "#6B7280": "Grey", "#0891B2": "Teal",
};

export function CheckoutPage() {
  const { items, subtotal, clearCart, storeSlug } = useCart();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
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
  const [devOzowUrl, setDevOzowUrl] = useState("");
  const [devOrderRef, setDevOrderRef] = useState("");
  const [devSimulating, setDevSimulating] = useState(false);
  const isLocalhost = window.location.hostname === "localhost";

  // Sample order mode — seller buying own product at base cost
  const isSample = searchParams.get("sample") === "1";
  const sampleProductId = searchParams.get("productId") || "";
  const sampleSize = searchParams.get("size") || "M";
  const sampleColor = searchParams.get("color") || "#FFFFFF";
  const [sampleProduct, setSampleProduct] = useState<{ name: string; basePrice: number; imageUrl?: string } | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (!isSample || !sampleProductId) return;
    setSampleLoading(true);
    fetch(`${API}/products`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((data: { products?: Array<{ id: string; name: string; basePrice: number; mockupImageUrlFront?: string; designImageUrl?: string }> } | null) => {
        const p = data?.products?.find((prod) => prod.id === sampleProductId);
        if (p) {
          setSampleProduct({ name: p.name, basePrice: p.basePrice, imageUrl: p.mockupImageUrlFront || p.designImageUrl });
        }
      })
      .catch((err) => { console.error("[checkout] Failed to load sample product:", err); })
      .finally(() => setSampleLoading(false));
  }, [isSample, sampleProductId]);

  // Save cart snapshot before redirecting to payment — restore on cancel/error
  const savePendingCheckout = useCallback(() => {
    try {
      sessionStorage.setItem(PENDING_CHECKOUT_KEY, JSON.stringify({
        items,
        storeSlug,
        formValues: { email, name, phone, address, city, province, postalCode },
        savedAt: Date.now(),
      }));
    } catch { /* non-critical */ }
  }, [items, storeSlug, email, name, phone, address, city, province, postalCode]);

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
      .catch((err) => { console.error("[checkout] Failed to load pricing settings:", err); });
  }, []);

  const checkoutTotal = subtotal + shippingAmount;
  const vatAmount = checkoutTotal * (vatRatePercent / (100 + vatRatePercent));

  /** Validate that a URL belongs to Ozow's payment domains */
  const isValidOzowUrl = (url: string) =>
    url.startsWith("https://pay.ozow.com") || url.startsWith("https://paytest.ozow.com") || url.startsWith("https://stagingpay.ozow.com");

  /** Submit a hidden HTML form to Ozow — the browser does the redirect */
  const submitOzowForm = (action: string, fields: Record<string, string>) => {
    // Validate form action URL — only allow Ozow payment gateway
    if (!isValidOzowUrl(action)) {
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

  const handleCheckout = async (bank?: "capitec" | "absa") => {
    if (!isSample && items.length === 0) return;

    const { valid, errors: newErrors } = validateForm(checkoutSchema, {
      fullName: name, email, phone, address, city, province, postalCode,
    });
    setFieldErrors(newErrors);
    if (!valid) return;

    setState("processing");
    setError("");

    try {
      const shippingAddr = `${address}, ${city}, ${province}, ${postalCode}`;

      // Sample order flow — seller buys own product at base cost
      if (isSample && sampleProduct) {
        const res = await fetch(`${API}/seller/sample-order`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            productId: sampleProductId,
            tshirtSize: sampleSize,
            tshirtColor: sampleColor,
            buyerEmail: email,
            buyerName: name,
            buyerPhone: phone,
            shippingAddress: shippingAddr,
            ...(bank ? { bank } : {}),
          }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error || "Sample order failed");
        }

        const data = await res.json() as {
          orderRef: string;
          checkout?: { method?: string; action?: string; fields?: Record<string, string>; redirectUrl?: string };
        };
        setOrderRefs([data.orderRef]);

        if (data.checkout?.method === "form_post" && data.checkout.action && data.checkout.fields) {
          setState("redirecting");
          submitOzowForm(data.checkout.action, data.checkout.fields);
          return;
        }
        if (data.checkout?.method === "redirect" && data.checkout.redirectUrl) {
          if (!isValidOzowUrl(data.checkout.redirectUrl)) { setError("Invalid payment redirect URL."); return; }
          if (isLocalhost) { setDevOzowUrl(data.checkout.redirectUrl); setDevOrderRef(data.orderRef); setState("dev_payment"); return; }
          setState("redirecting");
          window.location.href = data.checkout.redirectUrl;
          return;
        }
        // Dev/simulated fallback
        setState("success");
        return;
      }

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
            ...(bank ? { bank } : {}),
            ...(storeSlug ? { storeSlug } : {}),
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
          submitOzowForm(data.checkout.action, data.checkout.fields);
          savePendingCheckout();
          return;
        }

        // REST API redirect flow (bank pullout buttons or PostPaymentRequest)
        if (data.checkout?.method === "redirect" && data.checkout.redirectUrl) {
          if (!isValidOzowUrl(data.checkout.redirectUrl)) {
            setError("Invalid payment redirect URL."); return;
          }
          if (isLocalhost) {
            setDevOzowUrl(data.checkout.redirectUrl);
            setDevOrderRef(data.orderRef);
            savePendingCheckout();
            setState("dev_payment");
            return;
          }
          setState("redirecting");
          savePendingCheckout();
          window.location.href = data.checkout.redirectUrl;
          return;
        }

        if (data.checkout?.redirectUrl && !data.checkout.redirectUrl.startsWith("/checkout/simulated")) {
          const url = data.checkout.redirectUrl;
          if ((!url.startsWith("/") || url.startsWith("//")) && !isValidOzowUrl(url)) {
            setError("Invalid payment redirect URL."); return;
          }
          if (isLocalhost) {
            setDevOzowUrl(url);
            setDevOrderRef(data.orderRef);
            savePendingCheckout();
            setState("dev_payment");
            return;
          }
          setState("redirecting");
          savePendingCheckout();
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
            ...(bank ? { bank } : {}),
            ...(storeSlug ? { storeSlug } : {}),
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
          submitOzowForm(data.checkout.action, data.checkout.fields);
          savePendingCheckout();
          return;
        }

        // REST API redirect flow (bank pullout buttons or PostPaymentRequest)
        if (data.checkout?.method === "redirect" && data.checkout.redirectUrl) {
          if (!isValidOzowUrl(data.checkout.redirectUrl)) {
            setError("Invalid payment redirect URL."); return;
          }
          if (isLocalhost) {
            setDevOzowUrl(data.checkout.redirectUrl);
            setDevOrderRef(data.orderRefs?.[0] || "");
            savePendingCheckout();
            setState("dev_payment");
            return;
          }
          setState("redirecting");
          savePendingCheckout();
          window.location.href = data.checkout.redirectUrl;
          return;
        }

        if (data.checkout?.redirectUrl && !data.checkout.redirectUrl.startsWith("/checkout/simulated")) {
          const url = data.checkout.redirectUrl;
          if ((!url.startsWith("/") || url.startsWith("//")) && !isValidOzowUrl(url)) {
            setError("Invalid payment redirect URL."); return;
          }
          if (isLocalhost) {
            setDevOzowUrl(url);
            setDevOrderRef(data.orderRefs?.[0] || "");
            savePendingCheckout();
            setState("dev_payment");
            return;
          }
          setState("redirecting");
          savePendingCheckout();
          window.location.href = url;
          return;
        }
      }

      // Dev / simulated payment — confirmed immediately, safe to clear
      clearCart();
      sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
      setState("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setState("error");
    }
  };

  if (!isSample && items.length === 0 && state === "form") {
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

  if (isSample && sampleLoading) {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div className="spinner" style={{ margin: "0 auto var(--space-6)" }} />
          <h2>Loading sample order...</h2>
        </div>
      </div>
    );
  }

  if (isSample && !sampleProduct && state === "form") {
    return (
      <div className="checkout-page">
        <div className="checkout-card">
          <h2>Product not found</h2>
          <p style={{ color: "var(--color-text-secondary)" }}>
            Could not load the product for sample ordering. Make sure you are logged in and the product is published.
          </p>
          <Link to="/dashboard/products" className="btn" style={{ textDecoration: "none", marginTop: "var(--space-4)", display: "inline-block" }}>
            Back to Products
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
              <strong>Note:</strong> You may request a refund within 14 days of receiving your order. See our <a href="/policies/refund" style={{ color: "var(--color-primary)" }}>Refund Policy</a> for details.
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

  if (state === "dev_payment") {
    const handleSimulateSuccess = async () => {
      setDevSimulating(true);
      try {
        const res = await fetch(`${API}/payments/ozow/simulate-success`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderRef: devOrderRef }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { error?: string }).error || "Simulation failed");
        }
        const storeParam = storeSlug ? `&store=${encodeURIComponent(storeSlug)}` : "";
        navigate(`/checkout/success?ref=${encodeURIComponent(devOrderRef)}&Status=Complete${storeParam}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Simulation failed");
        setDevSimulating(false);
      }
    };

    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center" }}>
          <div style={{ background: "#fef3c7", color: "#92400e", padding: "12px 16px", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid #fcd34d", fontSize: "0.85rem" }}>
            DEV MODE: Ozow sandbox cannot redirect back to localhost. Use the options below to continue.
          </div>
          <h2 style={{ marginBottom: "var(--space-2)" }}>Payment Ready</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            Order <strong>{devOrderRef}</strong> has been created.
          </p>

          {error && (
            <div style={{ background: "rgba(248, 113, 113, 0.1)", color: "#fca5a5", padding: "0.75rem 1rem", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid rgba(248, 113, 113, 0.2)" }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <a
              href={devOzowUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
              style={{ textDecoration: "none", display: "block", padding: "var(--space-3)", fontSize: "1rem" }}
            >
              Pay via Ozow Sandbox
            </a>
            <button
              type="button"
              className="btn"
              style={{ padding: "var(--space-3)", fontSize: "1rem", background: "#10b981" }}
              onClick={handleSimulateSuccess}
              disabled={devSimulating}
            >
              {devSimulating ? "Simulating..." : "Simulate Successful Payment"}
            </button>
          </div>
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
              ? "You'll be redirected to Ozow for secure payment."
              : "Please do not close this window."}
          </p>
        </div>
      </div>
    );
  }

  // Compute totals — sample mode uses base price only, regular mode uses cart
  const displaySubtotal = isSample && sampleProduct ? sampleProduct.basePrice : subtotal;
  const displayTotal = displaySubtotal + shippingAmount;
  const displayVat = displayTotal * (vatRatePercent / (100 + vatRatePercent));

  return (
    <div className="checkout-page">
      <style>{`
        @media (max-width: 480px) {
          .checkout-form-grid { grid-template-columns: 1fr !important; }
          .checkout-bank-buttons { flex-wrap: wrap; }
          .checkout-bank-buttons button { flex: 1 1 100%; min-width: 0; }
        }
      `}</style>
      <div className="checkout-layout">
        {/* Order summary */}
        <div className="checkout-summary">
          {isSample && (
            <div style={{ background: "rgba(59, 130, 246, 0.08)", color: "var(--color-primary, #2563EB)", padding: "8px 12px", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid rgba(59, 130, 246, 0.2)", fontSize: "0.85rem", fontWeight: 600 }}>
              Sample Order — Base cost only, no markup
            </div>
          )}
          <h3 style={{ marginBottom: "var(--space-4)" }}>
            {isSample ? "Sample Order" : `Order Summary (${items.length} ${items.length === 1 ? "item" : "items"})`}
          </h3>

          {isSample && sampleProduct ? (
            <div className="checkout-item">
              {sampleProduct.imageUrl && (
                <img src={sampleProduct.imageUrl} alt={sampleProduct.name} className="checkout-item__img" loading="lazy" />
              )}
              <div className="checkout-item__info">
                <div style={{ fontWeight: 600 }}>{sampleProduct.name}</div>
                <div style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: 6 }}>
                  Qty: 1
                  <span style={{ width: 14, height: 14, borderRadius: 3, background: sampleColor, border: "1px solid #ccc", display: "inline-block" }} />
                  {COLOR_NAMES[sampleColor.toUpperCase()] || ""}
                </div>
                <span style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>Size: {sampleSize}</span>
              </div>
              <div style={{ fontWeight: 700 }}>R{sampleProduct.basePrice.toFixed(2)}</div>
            </div>
          ) : (
            items.map((item) => (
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
            ))
          )}
          <div className="checkout-divider" />

          <div className="checkout-totals">
            <div className="checkout-totals__row">
              <span>{isSample ? "Base cost" : "Subtotal"}</span>
              <span>R{displaySubtotal.toFixed(2)}</span>
            </div>
            <div className="checkout-totals__row">
              <span>Shipping (nationwide)</span>
              <span>R{shippingAmount.toFixed(2)}</span>
            </div>
            <div className="checkout-divider" />
            <div className="checkout-totals__row checkout-totals__total">
              <span>Total</span>
              <span>R{displayTotal.toFixed(2)}</span>
            </div>
            <div className="checkout-totals__row" style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
              <span>Includes VAT ({vatRatePercent.toFixed(0)}%)</span>
              <span>R{displayVat.toFixed(2)}</span>
            </div>
          </div>

          <div style={{ marginTop: "var(--space-4)", padding: "var(--space-3)", background: "rgba(59, 130, 246, 0.08)", borderRadius: "var(--radius-md)", border: "1px solid rgba(59, 130, 246, 0.15)" }}>
            <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", margin: 0 }}>
              {isSample
                ? "Sample orders are for marketing purposes. Standard shipping applies."
                : <>14-day refund policy applies. <a href="/policies/refund" style={{ color: "var(--color-primary)", textDecoration: "underline" }}>View Refund Policy</a></>
              }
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
          <div className="checkout-form-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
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

          {/* Trust strip — sits directly above the primary CTA so it's the
              last thing a hesitant buyer sees before tapping Pay. */}
          <div style={{ marginTop: "var(--space-4)" }}>
            <TrustBar />
          </div>

          <button
            type="button"
            className="btn w-full"
            style={{ marginTop: "var(--space-3)", padding: "var(--space-3)", fontSize: "1rem" }}
            onClick={() => handleCheckout()}
            disabled={state !== "form"}
          >
            Pay R{displayTotal.toFixed(2)} with OZOW
          </button>

          {/* Bank pullout buttons — direct Capitec Pay & ABSA Pay */}
          <div className="checkout-bank-buttons" style={{ display: "flex", gap: "var(--space-3)", marginTop: "var(--space-3)" }}>
            <button
              type="button"
              onClick={() => handleCheckout("capitec")}
              disabled={state !== "form"}
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                padding: "12px 16px", borderRadius: "var(--radius-md)",
                background: state !== "form" ? "#94a3b8" : "#003B7C", color: "#fff",
                border: "none", cursor: state !== "form" ? "not-allowed" : "pointer",
                fontWeight: 600, fontSize: "0.9rem", transition: "opacity 0.15s",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
              Capitec Pay
            </button>
            <button
              type="button"
              onClick={() => handleCheckout("absa")}
              disabled={state !== "form"}
              style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                padding: "12px 16px", borderRadius: "var(--radius-md)",
                background: state !== "form" ? "#94a3b8" : "#AF1832", color: "#fff",
                border: "none", cursor: state !== "form" ? "not-allowed" : "pointer",
                fontWeight: 600, fontSize: "0.9rem", transition: "opacity 0.15s",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
              ABSA Pay
            </button>
          </div>

          <div style={{ textAlign: "center", marginTop: "var(--space-3)" }}>
            <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
              Secure payment via OZOW — instant EFT, Capitec Pay, or ABSA Pay. No card needed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
