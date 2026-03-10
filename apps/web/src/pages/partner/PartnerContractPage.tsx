import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";

export function PartnerContractPage() {
  const navigate = useNavigate();
  const [agreedNda, setAgreedNda] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState("");

  const handleSign = async () => {
    if (!agreedNda || !agreedTerms) return;
    setSigning(true);
    setError("");

    try {
      const token = localStorage.getItem("partner_token");
      const res = await fetch(`${API_BASE}/partner/contract/sign`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ agreedNda: true, agreedTerms: true }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to sign contract");
      }

      navigate("/partner/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign contract");
    } finally {
      setSigning(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", background: "#f9fafb", padding: "2rem 1rem",
    }}>
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <h1 style={{ fontSize: "1.6rem", fontWeight: 800, color: "#1f2937" }}>
            Partner Agreement
          </h1>
          <p style={{ color: "#6b7280", fontSize: "0.92rem" }}>
            Please review and accept the following agreements before accessing the partner portal.
          </p>
        </div>

        {error && (
          <div style={{
            padding: "0.75rem 1rem", marginBottom: "1rem", borderRadius: 10,
            background: "rgba(239,68,68,0.08)", color: "#dc2626", fontSize: "0.85rem",
          }}>
            {error}
          </div>
        )}

        {/* NDA Section */}
        <div style={{
          background: "white", borderRadius: 16, padding: "2rem",
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)", marginBottom: "1.5rem",
          border: "1px solid #e5e7eb",
        }}>
          <h2 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: "1rem", color: "#1f2937" }}>
            Non-Disclosure Agreement (NDA)
          </h2>
          <div style={{
            maxHeight: 300, overflowY: "auto", padding: "1rem",
            background: "#f9fafb", borderRadius: 10, fontSize: "0.85rem",
            lineHeight: 1.7, color: "#374151", marginBottom: "1rem",
            border: "1px solid #e5e7eb",
          }}>
            <p><strong>MUTUAL NON-DISCLOSURE AGREEMENT</strong></p>
            <p>This Non-Disclosure Agreement ("Agreement") is entered into between Zomieks (Pty) Ltd ("Platform") and the undersigned Printing Partner ("Partner").</p>

            <p><strong>1. Confidential Information</strong></p>
            <p>The Partner acknowledges that in the course of providing printing services, they may have access to confidential information including but not limited to: business models, pricing structures, customer data, seller information, design files, platform technology, and trade secrets.</p>

            <p><strong>2. Non-Disclosure Obligations</strong></p>
            <p>The Partner agrees to:</p>
            <ul>
              <li>Keep all confidential information strictly confidential</li>
              <li>Not disclose any confidential information to third parties</li>
              <li>Not use confidential information for any purpose other than providing printing services as agreed</li>
              <li>Not copy, reproduce, or replicate any business concept, platform design, or business model observed through this partnership</li>
            </ul>

            <p><strong>3. Non-Compete</strong></p>
            <p>The Partner agrees not to create, develop, or participate in any competing print-on-demand platform or similar business that replicates the Platform's business model during the term of this agreement and for 24 months after termination.</p>

            <p><strong>4. Intellectual Property</strong></p>
            <p>All designs, artwork, and creative content processed through the Platform remain the intellectual property of their respective creators. The Partner shall not reproduce, distribute, or use any designs for purposes other than fulfilling assigned orders.</p>

            <p><strong>5. Data Protection</strong></p>
            <p>The Partner agrees to handle all personal data in compliance with the Protection of Personal Information Act (POPIA) and shall not store, share, or process customer data beyond what is necessary for order fulfillment.</p>

            <p><strong>6. Breach</strong></p>
            <p>Any breach of this agreement may result in immediate termination of the partnership, legal action, and claims for damages.</p>

            <p><strong>7. Duration</strong></p>
            <p>This agreement remains in effect for the duration of the partnership and 24 months following its termination.</p>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={agreedNda}
              onChange={(e) => setAgreedNda(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: "#4338ca" }}
            />
            <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "#374151" }}>
              I have read and agree to the Non-Disclosure Agreement
            </span>
          </label>
        </div>

        {/* Service Terms Section */}
        <div style={{
          background: "white", borderRadius: 16, padding: "2rem",
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)", marginBottom: "1.5rem",
          border: "1px solid #e5e7eb",
        }}>
          <h2 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: "1rem", color: "#1f2937" }}>
            Service Terms & Conditions
          </h2>
          <div style={{
            maxHeight: 300, overflowY: "auto", padding: "1rem",
            background: "#f9fafb", borderRadius: 10, fontSize: "0.85rem",
            lineHeight: 1.7, color: "#374151", marginBottom: "1rem",
            border: "1px solid #e5e7eb",
          }}>
            <p><strong>PRINTING PARTNER SERVICE AGREEMENT</strong></p>

            <p><strong>1. Service Description</strong></p>
            <p>The Partner will provide garment printing services for orders assigned by the Platform. The Partner will receive print-ready files, product specifications, and shipping details for each assigned order.</p>

            <p><strong>2. Pricing</strong></p>
            <p>The agreed price per product type is fixed and set by the Platform administrator. This price constitutes the full amount payable to the Partner per unit produced. Prices can only be changed by mutual written agreement.</p>

            <p><strong>3. Quality Standards</strong></p>
            <p>The Partner agrees to maintain high quality standards including:</p>
            <ul>
              <li>Accurate color reproduction matching the provided print files</li>
              <li>Proper garment sizing and quality</li>
              <li>Professional packaging for shipping</li>
              <li>Defect rate below 2%</li>
            </ul>

            <p><strong>4. Turnaround Time</strong></p>
            <p>Orders must be completed within the agreed turnaround time (typically 3-5 business days from assignment). Delays must be communicated immediately.</p>

            <p><strong>5. Payment Terms</strong></p>
            <p>Payment for completed orders will be processed according to the agreed schedule. The Platform will maintain a balance of amounts owed and process payments regularly.</p>

            <p><strong>6. Order Information</strong></p>
            <p>The Partner acknowledges that:</p>
            <ul>
              <li>They will only see information necessary for printing (product details, print files, sizes, colors)</li>
              <li>They will NOT see customer pricing, seller information, or platform financial details</li>
              <li>All order information is confidential and subject to the NDA</li>
            </ul>

            <p><strong>7. Termination</strong></p>
            <p>Either party may terminate this agreement with 30 days written notice. The Platform may terminate immediately in cases of quality issues, NDA breach, or failure to meet deadlines.</p>

            <p><strong>8. Liability</strong></p>
            <p>The Partner is liable for defective products and must replace or refund at their cost. The Partner maintains appropriate business insurance.</p>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.checked)}
              style={{ width: 18, height: 18, accentColor: "#4338ca" }}
            />
            <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "#374151" }}>
              I have read and agree to the Service Terms & Conditions
            </span>
          </label>
        </div>

        {/* Sign Button */}
        <button
          type="button"
          disabled={!agreedNda || !agreedTerms || signing}
          onClick={handleSign}
          style={{
            width: "100%", padding: "1rem", borderRadius: 14,
            background: agreedNda && agreedTerms
              ? "linear-gradient(135deg, #4338ca, #7c3aed)"
              : "#d1d5db",
            color: "white", fontWeight: 700, fontSize: "1rem",
            border: "none", cursor: agreedNda && agreedTerms ? "pointer" : "not-allowed",
            transition: "all 0.2s",
            boxShadow: agreedNda && agreedTerms ? "0 4px 16px rgba(67, 56, 202, 0.3)" : "none",
          }}
        >
          {signing ? "Signing..." : "Sign Agreement & Continue"}
        </button>

        <p style={{ textAlign: "center", marginTop: "1rem", fontSize: "0.82rem", color: "#9ca3af" }}>
          By signing, you acknowledge this is a legally binding digital agreement.
          <br />Date: {new Date().toLocaleDateString("en-ZA")} | Contract Version: 1.0
        </p>
      </div>
    </div>
  );
}
