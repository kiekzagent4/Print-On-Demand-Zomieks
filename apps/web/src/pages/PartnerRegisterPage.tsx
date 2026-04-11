import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../lib/api";
import { PasswordStrengthMeter } from "../components/PasswordStrengthMeter";

export function PartnerRegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, "");
    if (!/^\+?\d{10,15}$/.test(cleanPhone)) {
      setError("Enter a valid phone number (e.g. 0821234567 or +27821234567).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/partner/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: cleanPhone,
          companyName: companyName.trim() || undefined,
          password,
        }),
        credentials: "include",
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");

      // Auto-logged in via cookie — redirect to contract signing
      navigate("/partner/contract");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "0.75rem 1rem", borderRadius: 10,
    border: "1.5px solid #e5e7eb", fontSize: "0.95rem",
    outline: "none", transition: "border 0.2s", boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: "0.85rem", fontWeight: 600,
    color: "#374151", marginBottom: 6,
  };

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)",
      padding: "1rem",
    }}>
      <div style={{
        width: "100%", maxWidth: 460, background: "white", borderRadius: 20,
        padding: "2.5rem", boxShadow: "0 25px 50px rgba(0,0,0,0.3)",
      }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <div style={{
            fontSize: "2rem", fontWeight: 800,
            background: "linear-gradient(135deg, #4338ca, #7c3aed)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>
            Zomieks
          </div>
          <div style={{ fontSize: "0.85rem", color: "#6b7280", marginTop: 4 }}>
            Register as a Printing Partner
          </div>
        </div>

        {error && (
          <div style={{
            padding: "0.75rem 1rem", marginBottom: "1rem", borderRadius: 10,
            background: "rgba(239,68,68,0.08)", color: "#dc2626", fontSize: "0.85rem",
            border: "1px solid rgba(239,68,68,0.15)",
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleRegister}>
          {/* Full Name */}
          <div style={{ marginBottom: "1rem" }}>
            <label style={labelStyle}>Full Name *</label>
            <input
              type="text" value={name} onChange={(e) => setName(e.target.value)}
              required placeholder="e.g. John Smith"
              style={inputStyle}
            />
          </div>

          {/* Email */}
          <div style={{ marginBottom: "1rem" }}>
            <label style={labelStyle}>Email *</label>
            <input
              type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              required placeholder="partner@company.co.za"
              style={inputStyle}
            />
          </div>

          {/* Phone */}
          <div style={{ marginBottom: "1rem" }}>
            <label style={labelStyle}>Cell / Phone Number *</label>
            <input
              type="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
              required placeholder="e.g. 082 123 4567"
              style={inputStyle}
            />
            <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginTop: 4 }}>
              Required for onboarding. We'll contact you to get started.
            </div>
          </div>

          {/* Company Name */}
          <div style={{ marginBottom: "1rem" }}>
            <label style={labelStyle}>Company Name <span style={{ color: "#9ca3af", fontWeight: 400 }}>(optional)</span></label>
            <input
              type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Print Co"
              style={inputStyle}
            />
          </div>

          {/* Password */}
          <div style={{ marginBottom: "0.5rem" }}>
            <label style={labelStyle}>Password *</label>
            <input
              type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              required placeholder="Minimum 8 characters"
              minLength={8}
              style={inputStyle}
            />
            <PasswordStrengthMeter password={password} />
          </div>

          {/* Confirm Password */}
          <div style={{ marginBottom: "1.5rem" }}>
            <label style={labelStyle}>Confirm Password *</label>
            <input
              type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
              required placeholder="Re-enter your password"
              style={{
                ...inputStyle,
                borderColor: confirmPassword && confirmPassword !== password ? "#ef4444" : "#e5e7eb",
              }}
            />
            {confirmPassword && confirmPassword !== password && (
              <div style={{ fontSize: "0.75rem", color: "#ef4444", marginTop: 4 }}>
                Passwords do not match
              </div>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%", padding: "0.85rem", borderRadius: 12,
              background: "linear-gradient(135deg, #4338ca, #7c3aed)",
              color: "white", fontWeight: 700, fontSize: "0.95rem",
              border: "none", cursor: loading ? "wait" : "pointer",
              opacity: loading ? 0.7 : 1, transition: "all 0.2s",
            }}
          >
            {loading ? "Creating your account..." : "Create Partner Account"}
          </button>
        </form>

        {/* Login link */}
        <div style={{ textAlign: "center", marginTop: "1.5rem", fontSize: "0.85rem", color: "#6b7280" }}>
          Already have an account?{" "}
          <Link to="/partner/login" style={{ color: "#4338ca", fontWeight: 600, textDecoration: "none" }}>
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
