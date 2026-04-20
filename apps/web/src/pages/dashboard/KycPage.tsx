import { useState, useEffect, useRef } from "react";
import { API_BASE, authFetch } from "../../lib/api";
import { useDashboard } from "../../context/DashboardContext";

type KycStatus = "not_started" | "pending" | "verified" | "rejected";

export function KycPage() {
  const { refreshKycStatus } = useDashboard();
  const [status, setStatus] = useState<KycStatus>("not_started");
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const [fullName, setFullName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [idDocFile, setIdDocFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);

  const idDocRef = useRef<HTMLInputElement>(null);
  const selfieRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    try {
      const res = await authFetch(`${API_BASE}/kyc/status`);
      const data = await res.json();
      setStatus(data.status || "not_started");
      setRejectionReason(data.rejectionReason || null);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idDocFile || !selfieFile || !fullName.trim() || !idNumber.trim()) {
      setMessage("All fields are required.");
      return;
    }

    // Client-side size + type guard. Server re-validates, but rejecting here
    // saves the user a slow upload round-trip on a file we won't accept.
    const MAX_ID_BYTES = 10 * 1024 * 1024; // 10 MB — IDs may be PDFs
    const MAX_SELFIE_BYTES = 5 * 1024 * 1024; // 5 MB — photo only
    const ID_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    const SELFIE_TYPES = ["image/jpeg", "image/png", "image/webp"];
    if (idDocFile.size > MAX_ID_BYTES) {
      setMessage("ID document is larger than 10 MB. Please upload a smaller file.");
      return;
    }
    if (selfieFile.size > MAX_SELFIE_BYTES) {
      setMessage("Selfie is larger than 5 MB. Please upload a smaller photo.");
      return;
    }
    if (idDocFile.type && !ID_TYPES.includes(idDocFile.type)) {
      setMessage("ID document must be a JPEG, PNG, WebP, or PDF.");
      return;
    }
    if (selfieFile.type && !SELFIE_TYPES.includes(selfieFile.type)) {
      setMessage("Selfie must be a JPEG, PNG, or WebP image.");
      return;
    }

    setSubmitting(true);
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("id_document", idDocFile);
      formData.append("selfie", selfieFile);
      formData.append("full_name", fullName.trim());
      formData.append("id_number", idNumber.trim());

      const res = await authFetch(`${API_BASE}/kyc/upload`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Upload failed");
      }

      setStatus("pending");
      setMessage("Documents submitted successfully! We'll review them shortly.");
      // Refresh dashboard VM so Finances page shows updated status
      refreshKycStatus().catch(() => { /* silent */ });
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "Failed to submit documents.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Identity Verification (KYC)</h1>
        <p className="page-header__subtitle">
          Verify your identity to enable payouts and publish products.
        </p>
      </div>

      {message && (
        <div style={{
          padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
          borderRadius: "var(--radius-md)", fontSize: "0.88rem", fontWeight: 500,
          background: message.includes("success") ? "var(--color-success-light)" : "var(--color-danger-light)",
          color: message.includes("success") ? "var(--color-success)" : "var(--color-danger)",
          display: "flex", alignItems: "center", gap: "var(--space-2)",
        }}>
          {message.includes("success") ? "✓" : "⚠"} {message}
        </div>
      )}

      {status === "verified" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", padding: "var(--space-6)" }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: "var(--color-success-light)", display: "flex",
              alignItems: "center", justifyContent: "center", fontSize: "1.6rem",
            }}>✓</div>
            <div>
              <h3 style={{ margin: 0, color: "var(--color-success)" }}>Identity Verified</h3>
              <p style={{ margin: "var(--space-1) 0 0", color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
                Your identity has been verified. You can now receive payouts and publish products.
              </p>
            </div>
          </div>
        </div>
      )}

      {status === "pending" && (
        <div className="card" style={{ maxWidth: 640 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", padding: "var(--space-6)" }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: "var(--color-warning-light)", display: "flex",
              alignItems: "center", justifyContent: "center", fontSize: "1.6rem",
            }}>⏳</div>
            <div>
              <h3 style={{ margin: 0, color: "var(--color-warning)" }}>Under Review</h3>
              <p style={{ margin: "var(--space-1) 0 0", color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
                Your documents are being reviewed. This usually takes 1-2 business days.
              </p>
            </div>
          </div>
        </div>
      )}

      {(status === "not_started" || status === "rejected") && (
        <>
          {status === "rejected" && (
            <div style={{
              padding: "var(--space-3) var(--space-4)", marginBottom: "var(--space-4)",
              borderRadius: "var(--radius-md)", fontSize: "0.88rem",
              background: "var(--color-danger-light)", color: "var(--color-danger)",
              display: "flex", alignItems: "flex-start", gap: "var(--space-2)",
            }}>
              <span style={{ fontWeight: 600 }}>✗ Rejected:</span>
              {rejectionReason || "Your documents were not accepted. Please re-submit with valid documents."}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="card" style={{ maxWidth: 640 }}>
              <h3 style={{ margin: "0 0 var(--space-4)" }}>Upload Your Documents</h3>

              {/* Full Name */}
              <div className="form-group" style={{ marginBottom: "var(--space-4)" }}>
                <label className="form-label">Full Legal Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="As it appears on your ID"
                  required
                />
              </div>

              {/* ID Number */}
              <div className="form-group" style={{ marginBottom: "var(--space-4)" }}>
                <label className="form-label">ID / Passport Number</label>
                <input
                  type="text"
                  className="form-input"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder="Enter your ID or passport number"
                  required
                />
              </div>

              {/* ID Document Upload */}
              <div className="form-group" style={{ marginBottom: "var(--space-4)" }}>
                <label className="form-label">ID Document</label>
                <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", margin: "0 0 var(--space-2)" }}>
                  Upload a clear photo of your South African ID, passport, or driver's license. Max 5MB.
                </p>
                <div
                  onClick={() => idDocRef.current?.click()}
                  style={{
                    border: "2px dashed var(--color-border)",
                    borderRadius: "var(--radius-md)",
                    padding: "var(--space-6)",
                    textAlign: "center",
                    cursor: "pointer",
                    background: idDocFile ? "var(--color-success-light)" : "var(--color-bg-secondary)",
                    transition: "all 0.2s",
                  }}
                >
                  <input
                    ref={idDocRef}
                    type="file"
                    accept="image/*,.pdf"
                    style={{ display: "none" }}
                    onChange={(e) => setIdDocFile(e.target.files?.[0] || null)}
                  />
                  {idDocFile ? (
                    <span style={{ color: "var(--color-success)", fontWeight: 600 }}>
                      ✓ {idDocFile.name} ({(idDocFile.size / 1024 / 1024).toFixed(1)}MB)
                    </span>
                  ) : (
                    <span style={{ color: "var(--color-text-muted)" }}>
                      Click to upload ID document
                    </span>
                  )}
                </div>
              </div>

              {/* Selfie Upload */}
              <div className="form-group" style={{ marginBottom: "var(--space-5)" }}>
                <label className="form-label">Selfie</label>
                <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", margin: "0 0 var(--space-2)" }}>
                  Take a clear selfie holding your ID document next to your face. Max 5MB.
                </p>
                <div
                  onClick={() => selfieRef.current?.click()}
                  style={{
                    border: "2px dashed var(--color-border)",
                    borderRadius: "var(--radius-md)",
                    padding: "var(--space-6)",
                    textAlign: "center",
                    cursor: "pointer",
                    background: selfieFile ? "var(--color-success-light)" : "var(--color-bg-secondary)",
                    transition: "all 0.2s",
                  }}
                >
                  <input
                    ref={selfieRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                  />
                  {selfieFile ? (
                    <span style={{ color: "var(--color-success)", fontWeight: 600 }}>
                      ✓ {selfieFile.name} ({(selfieFile.size / 1024 / 1024).toFixed(1)}MB)
                    </span>
                  ) : (
                    <span style={{ color: "var(--color-text-muted)" }}>
                      Click to upload selfie
                    </span>
                  )}
                </div>
              </div>

              <button
                type="submit"
                className="btn"
                disabled={submitting || !idDocFile || !selfieFile || !fullName.trim() || !idNumber.trim()}
              >
                {submitting ? "Submitting..." : "Submit for Verification"}
              </button>
            </div>
          </form>
        </>
      )}
    </>
  );
}
