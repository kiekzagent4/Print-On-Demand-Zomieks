import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE as API } from "../../lib/api";
import { useCart } from "../../context/CartContext";
import { validateForm, validateField, field, required, email as emailRule, phone as phoneRule, postalCode as postalCodeRule, minLength } from "../../lib/validation";
import { FormField } from "../../components/FormField";
import { TrustBar } from "../../components/TrustBar";
import { tokens, brandGradient } from "../../styles/tokens";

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

  // Compute totals — sample mode uses base price only, regular mode uses cart
  const displaySubtotal = isSample && sampleProduct ? sampleProduct.basePrice : subtotal;
  const displayTotal = displaySubtotal + shippingAmount;
  const displayVat = displayTotal * (vatRatePercent / (100 + vatRatePercent));
  const isProcessing = state === "processing" || state === "redirecting";

  // SAMPLE ORDER — isolated, opinionated path for sellers buying their own
  // product. Kept in the same file so route logic stays simple, but rendered
  // through a dedicated component so the buyer-facing flow above doesn't have
  // to know about it.
  if (isSample && sampleProduct) {
    return (
      <SampleCheckoutView
        product={sampleProduct}
        size={sampleSize}
        color={sampleColor}
        shippingAmount={shippingAmount}
        vatRatePercent={vatRatePercent}
        // Buyer fields + handler reused from the parent state
        name={name} setName={setName}
        email={email} setEmail={setEmail}
        phone={phone} setPhone={setPhone}
        address={address} setAddress={setAddress}
        city={city} setCity={setCity}
        province={province} setProvince={setProvince}
        postalCode={postalCode} setPostalCode={setPostalCode}
        fieldErrors={fieldErrors} handleBlur={handleBlur}
        error={error} state={state}
        onCheckout={handleCheckout}
      />
    );
  }

  return (
    <div className="checkout-page">
      <div className="checkout-layout">
        {/* ── Form column (LEFT on desktop, BELOW summary on mobile) ── */}
        <div className="checkout-form">
          {/* 3-step progress so buyers know how close they are. */}
          <div className="checkout-stepper" aria-label="Checkout progress">
            <span className="checkout-stepper__dot checkout-stepper__dot--done">✓</span> Cart
            <span aria-hidden>›</span>
            <span className="checkout-stepper__dot checkout-stepper__dot--active">2</span>
            <strong style={{ color: "var(--color-text)" }}>Your details</strong>
            <span aria-hidden>›</span>
            <span className="checkout-stepper__dot">3</span> Pay
          </div>

          <h2 style={{ margin: "0 0 var(--space-1)", fontSize: "1.4rem", fontWeight: 800 }}>
            Almost done — where should we ship it?
          </h2>
          <p style={{ margin: "0 0 var(--space-5)", color: "var(--color-text-muted, #6b7280)", fontSize: "0.88rem" }}>
            Pay with your bank app via Ozow. We don't store any card details.
          </p>

          {error && (
            <div
              role="alert"
              style={{
                background: "#fef2f2",
                color: "#b91c1c",
                padding: "10px 14px",
                borderRadius: "var(--radius-md)",
                marginBottom: "var(--space-4)",
                border: "1px solid #fecaca",
                fontSize: "0.88rem",
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <span className="checkout-section-label">Contact</span>
          <FormField label="Email *" htmlFor="checkout-email" error={fieldErrors.email}>
            <input type="email" className="form-input" id="checkout-email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => handleBlur("email", email)} placeholder="you@example.com" autoComplete="email" inputMode="email" />
          </FormField>
          <FormField label="Phone *" htmlFor="checkout-phone" error={fieldErrors.phone}>
            <input type="tel" className="form-input" id="checkout-phone" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => handleBlur("phone", phone)} placeholder="082 123 4567" autoComplete="tel" inputMode="tel" />
          </FormField>

          <span className="checkout-section-label">Shipping address</span>
          <FormField label="Full name *" htmlFor="checkout-name" error={fieldErrors.fullName}>
            <input type="text" className="form-input" id="checkout-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => handleBlur("fullName", name)} placeholder="John Doe" autoComplete="name" />
          </FormField>
          <FormField label="Street address *" htmlFor="checkout-address" error={fieldErrors.address}>
            <input type="text" className="form-input" id="checkout-address" value={address} onChange={(e) => setAddress(e.target.value)} onBlur={() => handleBlur("address", address)} placeholder="123 Main Street" autoComplete="street-address" />
          </FormField>
          <div className="checkout-form-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
            <FormField label="City *" htmlFor="checkout-city" error={fieldErrors.city}>
              <input type="text" className="form-input" id="checkout-city" value={city} onChange={(e) => setCity(e.target.value)} onBlur={() => handleBlur("city", city)} autoComplete="address-level2" />
            </FormField>
            <FormField label="Province *" htmlFor="checkout-province" error={fieldErrors.province}>
              <select className="form-input" id="checkout-province" value={province} onChange={(e) => setProvince(e.target.value)} onBlur={() => handleBlur("province", province)} autoComplete="address-level1">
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
            </FormField>
          </div>
          <FormField label="Postal code *" htmlFor="checkout-postal" error={fieldErrors.postalCode}>
            <input type="text" className="form-input" id="checkout-postal" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} onBlur={() => handleBlur("postalCode", postalCode)} placeholder="2000" autoComplete="postal-code" inputMode="numeric" />
          </FormField>

          {/* Trust strip — sits directly above the primary CTA. */}
          <div style={{ marginTop: "var(--space-4)" }}>
            <TrustBar />
          </div>

          {/* Primary CTA — single, dominant. */}
          <button
            type="button"
            className="btn w-full"
            style={{
              marginTop: "var(--space-3)",
              padding: "14px",
              fontSize: "1rem",
              fontWeight: 700,
              background: isProcessing ? "#a78bfa" : brandGradient,
              cursor: isProcessing ? "wait" : "pointer",
            }}
            onClick={() => handleCheckout()}
            disabled={state !== "form"}
          >
            {isProcessing
              ? state === "redirecting" ? "Opening Ozow…" : "Processing…"
              : `Pay R${displayTotal.toFixed(2)} — Secure EFT via Ozow`}
          </button>

          {/* Inline progress strip — replaces the full-screen takeover so
              the buyer doesn't lose page context if Ozow takes a moment. */}
          {isProcessing && (
            <div className="checkout-processing-strip" role="status" aria-live="polite">
              <div className="spinner" />
              <span>
                {state === "redirecting"
                  ? "Redirecting to Ozow for secure payment…"
                  : "Creating your order…"}
              </span>
            </div>
          )}

          {/* Other ways to pay — disclosure so Capitec/ABSA stay one tap
              away without competing with the primary CTA. */}
          <details className="checkout-other-pay">
            <summary
              className="checkout-other-pay__toggle"
              style={{ listStyle: "none", cursor: "pointer" }}
            >
              <span aria-hidden>▾</span> Other ways to pay (Capitec Pay, ABSA Pay)
            </summary>
            <div className="checkout-bank-buttons" style={{ display: "flex", gap: "var(--space-3)", marginTop: "var(--space-3)" }}>
              <BankButton bank="capitec" disabled={state !== "form"} onClick={() => handleCheckout("capitec")} />
              <BankButton bank="absa" disabled={state !== "form"} onClick={() => handleCheckout("absa")} />
            </div>
          </details>

          <p style={{ textAlign: "center", marginTop: "var(--space-3)", fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
            🔒 Secure payment via Ozow — instant EFT. No card needed.
          </p>
        </div>

        {/* ── Summary column (RIGHT on desktop, ABOVE form on mobile) ── */}
        <aside className="checkout-summary" aria-labelledby="checkout-summary-title">
          <h3 id="checkout-summary-title" style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
            Your order
          </h3>
          <p style={{ margin: "2px 0 var(--space-4)", color: "var(--color-text-muted)", fontSize: "0.78rem" }}>
            {items.length} {items.length === 1 ? "item" : "items"}
          </p>

          {items.map((item) => (
            <div key={`${item.productId}-${item.tshirtColor}-${item.size}`} className="checkout-item">
              {item.imageUrl && (
                <img src={item.imageUrl} alt={item.productName} className="checkout-item__img" loading="lazy" />
              )}
              <div className="checkout-item__info">
                <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{item.productName}</div>
                <div style={{ color: "var(--color-text-muted)", fontSize: "0.78rem", display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                  Qty {item.quantity}
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: item.tshirtColor, border: "1px solid #ccc", display: "inline-block" }} />
                  {COLOR_NAMES[item.tshirtColor.toUpperCase()] || ""} · {item.size || "M"}
                </div>
              </div>
              <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>R{(item.price * item.quantity).toFixed(2)}</div>
            </div>
          ))}

          <div className="checkout-divider" />

          <div className="checkout-totals">
            <div className="checkout-totals__row">
              <span>Subtotal</span>
              <span>R{displaySubtotal.toFixed(2)}</span>
            </div>
            <div className="checkout-totals__row">
              <span>Shipping (nationwide, tracked)</span>
              <span>R{shippingAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="checkout-total">
            <span className="checkout-total__label">Total</span>
            <div style={{ textAlign: "right" }}>
              <div className="checkout-total__amount">R{displayTotal.toFixed(2)}</div>
              <small className="checkout-total__vat">incl. R{displayVat.toFixed(2)} VAT ({vatRatePercent.toFixed(0)}%)</small>
            </div>
          </div>

          <p style={{ marginTop: "var(--space-4)", fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
            Free returns within 14 days · <a href="/policies/refund" style={{ color: "var(--color-primary)", textDecoration: "underline" }}>Refund policy</a>
          </p>
        </aside>
      </div>

      {/* Sticky mobile pay bar — total + Pay CTA always reachable while
          scrolling the form. Hidden on desktop via CSS. */}
      <div className="checkout-mobile-paybar" role="region" aria-label="Sticky payment bar">
        <div className="checkout-mobile-paybar__total">
          <span className="checkout-mobile-paybar__amount">R{displayTotal.toFixed(2)}</span>
          <span className="checkout-mobile-paybar__label">incl. shipping &amp; VAT</span>
        </div>
        <button
          type="button"
          className="checkout-mobile-paybar__btn"
          onClick={() => handleCheckout()}
          disabled={state !== "form"}
        >
          {isProcessing
            ? state === "redirecting" ? "Opening Ozow…" : "Processing…"
            : "Pay with Ozow"}
        </button>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────── */
/*  BankButton — small presentational helper, kept out of the main render  */
/*  so the primary path reads cleanly.                                     */
/* ────────────────────────────────────────────────────────────────────── */
function BankButton({ bank, disabled, onClick }: { bank: "capitec" | "absa"; disabled: boolean; onClick: () => void }) {
  const meta = bank === "capitec"
    ? { label: "Capitec Pay", color: "#003B7C" }
    : { label: "ABSA Pay",    color: "#AF1832" };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        flex: 1,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        padding: "12px 16px",
        borderRadius: "var(--radius-md)",
        background: disabled ? "#94a3b8" : meta.color,
        color: tokens.colors.textInverse,
        border: "none",
        cursor: disabled ? "not-allowed" : "pointer",
        fontWeight: 600,
        fontSize: "0.9rem",
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="6" width="20" height="12" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
      </svg>
      {meta.label}
    </button>
  );
}

/* ────────────────────────────────────────────────────────────────────── */
/*  SampleCheckoutView — isolated path for sellers buying their own        */
/*  product. Visually distinct (yellow context strip), simpler form copy,  */
/*  and reuses the parent's checkout handler so the Ozow flow stays the    */
/*  same. The buyer-facing CheckoutPage above never renders this.          */
/* ────────────────────────────────────────────────────────────────────── */
type SampleCheckoutViewProps = {
  product: { name: string; basePrice: number; imageUrl?: string };
  size: string;
  color: string;
  shippingAmount: number;
  vatRatePercent: number;
  name: string; setName: (v: string) => void;
  email: string; setEmail: (v: string) => void;
  phone: string; setPhone: (v: string) => void;
  address: string; setAddress: (v: string) => void;
  city: string; setCity: (v: string) => void;
  province: string; setProvince: (v: string) => void;
  postalCode: string; setPostalCode: (v: string) => void;
  fieldErrors: Record<string, string | undefined>;
  handleBlur: (fieldName: string, value: string) => void;
  error: string;
  state: CheckoutState;
  onCheckout: (bank?: "capitec" | "absa") => Promise<void>;
};
function SampleCheckoutView(props: SampleCheckoutViewProps) {
  const total = props.product.basePrice + props.shippingAmount;
  const vat = total * (props.vatRatePercent / (100 + props.vatRatePercent));
  const isProcessing = props.state === "processing" || props.state === "redirecting";

  return (
    <div className="checkout-page">
      <div className="checkout-layout">
        <div className="checkout-form">
          {/* Sample-context banner — yellow so it can't be confused with the
              regular blue trust styling on the buyer surface. */}
          <div
            style={{
              background: "#fffbeb",
              border: "1px solid #fde68a",
              color: "#92400e",
              padding: "10px 14px",
              borderRadius: 10,
              marginBottom: "var(--space-4)",
              fontSize: "0.85rem",
              fontWeight: 600,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span>👕 Sample order — base cost only, no markup</span>
            <Link to="/dashboard/products" style={{ color: "#92400e", fontSize: "0.78rem", fontWeight: 700, textDecoration: "underline" }}>
              Back to products
            </Link>
          </div>

          <h2 style={{ margin: "0 0 var(--space-1)", fontSize: "1.3rem", fontWeight: 800 }}>
            Order a sample for yourself
          </h2>
          <p style={{ margin: "0 0 var(--space-5)", color: "var(--color-text-muted)", fontSize: "0.85rem" }}>
            Wear it once, post a clip — real photos sell more than mockups.
          </p>

          {props.error && (
            <div role="alert" style={{ background: "#fef2f2", color: "#b91c1c", padding: "10px 14px", borderRadius: "var(--radius-md)", marginBottom: "var(--space-4)", border: "1px solid #fecaca", fontSize: "0.88rem", fontWeight: 600 }}>
              {props.error}
            </div>
          )}

          <span className="checkout-section-label">Contact</span>
          <FormField label="Email *" htmlFor="sample-email" error={props.fieldErrors.email}>
            <input type="email" className="form-input" id="sample-email" value={props.email} onChange={(e) => props.setEmail(e.target.value)} onBlur={() => props.handleBlur("email", props.email)} autoComplete="email" />
          </FormField>
          <FormField label="Phone *" htmlFor="sample-phone" error={props.fieldErrors.phone}>
            <input type="tel" className="form-input" id="sample-phone" value={props.phone} onChange={(e) => props.setPhone(e.target.value)} onBlur={() => props.handleBlur("phone", props.phone)} autoComplete="tel" />
          </FormField>

          <span className="checkout-section-label">Shipping address</span>
          <FormField label="Full name *" htmlFor="sample-name" error={props.fieldErrors.fullName}>
            <input type="text" className="form-input" id="sample-name" value={props.name} onChange={(e) => props.setName(e.target.value)} onBlur={() => props.handleBlur("fullName", props.name)} autoComplete="name" />
          </FormField>
          <FormField label="Street address *" htmlFor="sample-address" error={props.fieldErrors.address}>
            <input type="text" className="form-input" id="sample-address" value={props.address} onChange={(e) => props.setAddress(e.target.value)} onBlur={() => props.handleBlur("address", props.address)} autoComplete="street-address" />
          </FormField>
          <div className="checkout-form-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
            <FormField label="City *" htmlFor="sample-city" error={props.fieldErrors.city}>
              <input type="text" className="form-input" id="sample-city" value={props.city} onChange={(e) => props.setCity(e.target.value)} onBlur={() => props.handleBlur("city", props.city)} autoComplete="address-level2" />
            </FormField>
            <FormField label="Province *" htmlFor="sample-province" error={props.fieldErrors.province}>
              <select className="form-input" id="sample-province" value={props.province} onChange={(e) => props.setProvince(e.target.value)} onBlur={() => props.handleBlur("province", props.province)} autoComplete="address-level1">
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
            </FormField>
          </div>
          <FormField label="Postal code *" htmlFor="sample-postal" error={props.fieldErrors.postalCode}>
            <input type="text" className="form-input" id="sample-postal" value={props.postalCode} onChange={(e) => props.setPostalCode(e.target.value)} onBlur={() => props.handleBlur("postalCode", props.postalCode)} autoComplete="postal-code" inputMode="numeric" />
          </FormField>

          <button
            type="button"
            className="btn w-full"
            style={{
              marginTop: "var(--space-4)",
              padding: "14px",
              fontSize: "1rem",
              fontWeight: 700,
              background: isProcessing ? "#a78bfa" : brandGradient,
              cursor: isProcessing ? "wait" : "pointer",
            }}
            onClick={() => props.onCheckout()}
            disabled={props.state !== "form"}
          >
            {isProcessing
              ? props.state === "redirecting" ? "Opening Ozow…" : "Processing…"
              : `Order sample for R${total.toFixed(2)}`}
          </button>

          {isProcessing && (
            <div className="checkout-processing-strip" role="status" aria-live="polite">
              <div className="spinner" />
              <span>{props.state === "redirecting" ? "Redirecting to Ozow…" : "Creating your sample order…"}</span>
            </div>
          )}
        </div>

        <aside className="checkout-summary" aria-labelledby="sample-summary-title">
          <h3 id="sample-summary-title" style={{ margin: "0 0 var(--space-4)", fontSize: "1rem", fontWeight: 700 }}>
            Sample summary
          </h3>
          <div className="checkout-item">
            {props.product.imageUrl && (
              <img src={props.product.imageUrl} alt={props.product.name} className="checkout-item__img" loading="lazy" />
            )}
            <div className="checkout-item__info">
              <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{props.product.name}</div>
              <div style={{ color: "var(--color-text-muted)", fontSize: "0.78rem", display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                Qty 1
                <span style={{ width: 12, height: 12, borderRadius: 3, background: props.color, border: "1px solid #ccc", display: "inline-block" }} />
                {COLOR_NAMES[props.color.toUpperCase()] || ""} · {props.size}
              </div>
            </div>
            <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>R{props.product.basePrice.toFixed(2)}</div>
          </div>
          <div className="checkout-divider" />
          <div className="checkout-totals">
            <div className="checkout-totals__row">
              <span>Base cost</span>
              <span>R{props.product.basePrice.toFixed(2)}</span>
            </div>
            <div className="checkout-totals__row">
              <span>Shipping</span>
              <span>R{props.shippingAmount.toFixed(2)}</span>
            </div>
          </div>
          <div className="checkout-total">
            <span className="checkout-total__label">Total</span>
            <div style={{ textAlign: "right" }}>
              <div className="checkout-total__amount">R{total.toFixed(2)}</div>
              <small className="checkout-total__vat">incl. R{vat.toFixed(2)} VAT</small>
            </div>
          </div>
          <p style={{ marginTop: "var(--space-4)", fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
            Sellers don't earn markup on samples. Standard shipping applies.
          </p>
        </aside>
      </div>

      <div className="checkout-mobile-paybar">
        <div className="checkout-mobile-paybar__total">
          <span className="checkout-mobile-paybar__amount">R{total.toFixed(2)}</span>
          <span className="checkout-mobile-paybar__label">sample order</span>
        </div>
        <button
          type="button"
          className="checkout-mobile-paybar__btn"
          onClick={() => props.onCheckout()}
          disabled={props.state !== "form"}
        >
          {isProcessing ? "Opening Ozow…" : "Order sample"}
        </button>
      </div>
    </div>
  );
}
