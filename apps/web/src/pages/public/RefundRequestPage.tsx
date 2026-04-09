import { type FormEvent, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";

export function RefundRequestPage() {
  const [params] = useSearchParams();
  const [orderRef, setOrderRef] = useState(params.get("ref") || "");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [phone, setPhone] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (imageUrls.length + files.length > 5) {
      setError("Maximum 5 images allowed.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        if (file.size > 5 * 1024 * 1024) {
          setError("Each image must be under 5MB.");
          setUploading(false);
          return;
        }
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch(`${API_BASE}/assets/upload`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error("Upload failed");
        const data = await res.json() as { url?: string };
        if (data.url && (data.url.startsWith("/") || data.url.startsWith("https://"))) {
          uploaded.push(data.url);
        }
      }
      setImageUrls((prev) => [...prev, ...uploaded]);
    } catch {
      setError("Failed to upload image. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (index: number) => {
    setImageUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (!orderRef.trim() || !email.trim()) {
      setError("Order reference and email are required.");
      return;
    }
    if (!reason.trim()) {
      setError("Please describe the reason for your refund request.");
      return;
    }
    if (!phone.trim()) {
      setError("A phone number is required so we can contact you.");
      return;
    }
    if (!bankName || !accountHolder.trim() || !accountNumber.trim()) {
      setError("Banking details (bank name, account holder, and account number) are required for refund processing.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/refund-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderRef: orderRef.trim(),
          buyerEmail: email.trim(),
          buyerName: name.trim(),
          buyerPhone: phone.trim(),
          reason: reason.trim(),
          bankName: bankName.trim(),
          accountHolder: accountHolder.trim(),
          accountNumber: accountNumber.trim(),
          branchCode: branchCode.trim(),
          imageUrls,
        }),
      });
      const data = await res.json() as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error || "Failed to submit refund request.");
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="checkout-page">
        <div className="checkout-card" style={{ textAlign: "center", maxWidth: 520 }}>
          <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>&#10003;</div>
          <h2>Refund Request Submitted</h2>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            We've received your refund request for order <strong>{orderRef}</strong>.
            <br />We'll review it within <strong>3 business days</strong> and contact you at <strong>{email}</strong>.
          </p>
          <Link to="/track-order" className="btn" style={{ textDecoration: "none" }}>
            Track Your Order
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "var(--space-6) var(--space-4)" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "var(--space-2)" }}>
          Request a Refund
        </h1>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-6)", fontSize: "0.9rem" }}>
          You may request a refund within 14 days of receiving your order. Eligible reasons include
          defective products, wrong items, or non-delivery. See our{" "}
          <Link to="/policies/refund" style={{ color: "var(--color-primary)" }}>Refund Policy</Link> for full details.
        </p>

        <form onSubmit={handleSubmit}>
          {error && (
            <div style={{
              background: "var(--color-danger-light)", color: "var(--color-danger)",
              padding: "var(--space-3) var(--space-4)", borderRadius: "var(--radius-md)",
              marginBottom: "var(--space-4)", fontSize: "0.85rem",
            }}>
              {error}
            </div>
          )}

          {/* Order Details */}
          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "var(--space-3)" }}>
              Order Details
            </h3>
            <div style={{ display: "grid", gap: "var(--space-3)" }}>
              <div>
                <label htmlFor="rr-ref" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                  Order Reference *
                </label>
                <input
                  id="rr-ref"
                  type="text"
                  value={orderRef}
                  onChange={(e) => setOrderRef(e.target.value)}
                  placeholder="ZOM-XXXXXXX"
                  style={{ width: "100%" }}
                  required
                />
              </div>
              <div>
                <label htmlFor="rr-email" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                  Email Address *
                </label>
                <input
                  id="rr-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="The email used for your order"
                  style={{ width: "100%" }}
                  required
                />
              </div>
              <div>
                <label htmlFor="rr-name" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                  Full Name *
                </label>
                <input
                  id="rr-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  style={{ width: "100%" }}
                  required
                />
              </div>
              <div>
                <label htmlFor="rr-phone" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                  Phone Number *
                </label>
                <input
                  id="rr-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 072 123 4567"
                  style={{ width: "100%" }}
                  required
                />
                <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>We may call you to verify or discuss your refund request.</span>
              </div>
            </div>
          </div>

          {/* Reason */}
          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "var(--space-3)" }}>
              Reason for Refund *
            </h3>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please describe the issue — e.g. defective print, wrong size, item not received, etc."
              rows={4}
              style={{ width: "100%", resize: "vertical" }}
              required
            />
          </div>

          {/* Photo Evidence */}
          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "var(--space-3)" }}>
              Photo Evidence
            </h3>
            <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginBottom: "var(--space-3)" }}>
              Upload up to 5 images showing the issue (max 5MB each). This helps us process your request faster.
            </p>

            {imageUrls.length > 0 && (
              <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", marginBottom: "var(--space-3)" }}>
                {imageUrls.map((url, i) => (
                  <div key={i} style={{ position: "relative", width: 80, height: 80 }}>
                    <img
                      src={url}
                      alt={`Evidence ${i + 1}`}
                      style={{ width: 80, height: 80, objectFit: "cover", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border-light)" }}
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(i)}
                      style={{
                        position: "absolute", top: -6, right: -6,
                        width: 20, height: 20, borderRadius: "50%",
                        background: "var(--color-danger)", color: "#fff",
                        border: "none", fontSize: "0.7rem", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}
                    >
                      x
                    </button>
                  </div>
                ))}
              </div>
            )}

            {imageUrls.length < 5 && (
              <label style={{
                display: "inline-flex", alignItems: "center", gap: "var(--space-2)",
                padding: "var(--space-2) var(--space-4)",
                border: "1px dashed var(--color-border-light)", borderRadius: "var(--radius-md)",
                cursor: uploading ? "wait" : "pointer", fontSize: "0.85rem",
                color: "var(--color-text-secondary)",
              }}>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => handleImageUpload(e.target.files)}
                  style={{ display: "none" }}
                  disabled={uploading}
                />
                {uploading ? "Uploading..." : "Upload Images"}
              </label>
            )}
          </div>

          {/* Banking Details */}
          <div className="card" style={{ marginBottom: "var(--space-4)" }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "var(--space-3)" }}>
              Banking Details for Refund *
            </h3>
            <p style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginBottom: "var(--space-3)" }}>
              Your South African bank details are required to process the refund payment.
            </p>
            <div style={{ display: "grid", gap: "var(--space-3)" }}>
              <div>
                <label htmlFor="rr-bank" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                  Bank Name *
                </label>
                <select
                  id="rr-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  style={{ width: "100%" }}
                >
                  <option value="">Select your bank</option>
                  <option value="ABSA">ABSA</option>
                  <option value="Capitec">Capitec</option>
                  <option value="FNB">FNB</option>
                  <option value="Nedbank">Nedbank</option>
                  <option value="Standard Bank">Standard Bank</option>
                  <option value="TymeBank">TymeBank</option>
                  <option value="African Bank">African Bank</option>
                  <option value="Discovery Bank">Discovery Bank</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="rr-holder" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                  Account Holder Name *
                </label>
                <input
                  id="rr-holder"
                  type="text"
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  placeholder="Name on bank account"
                  style={{ width: "100%" }}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                <div>
                  <label htmlFor="rr-accnum" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                    Account Number *
                  </label>
                  <input
                    id="rr-accnum"
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Account number"
                    style={{ width: "100%" }}
                  />
                </div>
                <div>
                  <label htmlFor="rr-branch" style={{ display: "block", fontWeight: 500, fontSize: "0.85rem", marginBottom: 4 }}>
                    Branch Code
                  </label>
                  <input
                    id="rr-branch"
                    type="text"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    placeholder="e.g. 250655"
                    style={{ width: "100%" }}
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-full btn-lg"
            disabled={loading}
            style={{ marginBottom: "var(--space-4)" }}
          >
            {loading ? "Submitting..." : "Submit Refund Request"}
          </button>

          <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", textAlign: "center" }}>
            By submitting, you agree to our <Link to="/policies/refund" style={{ color: "var(--color-primary)" }}>Refund Policy</Link>.
            Refund requests are reviewed within 3 business days.
          </p>
        </form>
      </div>
    </div>
  );
}
