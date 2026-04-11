import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { usePartnerAuth } from "../../context/PartnerAuthContext";

interface PartnerProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  companyName: string | null;
  bankName: string | null;
  accountNumberMasked: string | null;
  contractSignedAt: string | null;
  createdAt: string;
}

export function PartnerSettingsPage() {
  const navigate = useNavigate();
  const { partnerToken, getHeaders, logout } = usePartnerAuth();
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  // Form state
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  const fetchProfile = useCallback(async () => {
    if (!partnerToken) return;
    try {
      const res = await fetch(`${API_BASE}/partner/profile`, { headers: getHeaders() });
      if (res.status === 401) { logout(); navigate("/partner/login"); return; }
      const data = await res.json();
      const p = data.partner;
      setProfile(p);
      setPhone(p.phone || "");
      setCompanyName(p.companyName || "");
      setBankName(p.bankName || "");
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [partnerToken, getHeaders, logout, navigate]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const saveProfile = async () => {
    setSaving(true); setError(""); setSuccess(false);
    try {
      const res = await fetch(`${API_BASE}/partner/profile`, {
        method: "PUT", headers: getHeaders(),
        body: JSON.stringify({
          phone: phone || undefined,
          companyName: companyName || undefined,
          bankName: bankName || undefined,
          accountNumber: accountNumber || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Failed to save."); return; }
      setSuccess(true);
      setAccountNumber(""); // Clear sensitive field
      fetchProfile(); // Refresh
      setTimeout(() => setSuccess(false), 3000);
    } catch { setError("Network error."); }
    finally { setSaving(false); }
  };

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading...</div>;

  return (
    <div>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", marginBottom: "1.5rem" }}>Settings</h1>

      <div style={{ maxWidth: 560 }}>
        {/* Account info (read-only) */}
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb", marginBottom: "1.5rem" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Account Info</h3>
          <div style={{ fontSize: "0.88rem", color: "#3b434c", lineHeight: 2 }}>
            <div><span style={{ color: "#9ca3af", fontWeight: 600, display: "inline-block", width: 120 }}>Name:</span> {profile?.name}</div>
            <div><span style={{ color: "#9ca3af", fontWeight: 600, display: "inline-block", width: 120 }}>Email:</span> {profile?.email}</div>
            <div><span style={{ color: "#9ca3af", fontWeight: 600, display: "inline-block", width: 120 }}>Member since:</span> {profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString("en-ZA") : "-"}</div>
            <div><span style={{ color: "#9ca3af", fontWeight: 600, display: "inline-block", width: 120 }}>Contract:</span> {profile?.contractSignedAt ? "Signed" : "Not signed"}</div>
          </div>
        </div>

        {/* Editable profile */}
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb", marginBottom: "1.5rem" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Profile Details</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Phone Number</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 082 123 4567"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
            </div>
            <div>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Company Name</label>
              <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Your company name"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
            </div>
          </div>
        </div>

        {/* Banking details */}
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb", marginBottom: "1.5rem" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", marginBottom: "0.5rem" }}>Banking Details</h3>
          <p style={{ fontSize: "0.82rem", color: "#9ca3af", marginBottom: "1rem" }}>Used for withdrawals. Account number is stored securely.</p>
          {profile?.accountNumberMasked && (
            <div style={{ fontSize: "0.85rem", color: "#6b7280", marginBottom: "1rem", background: "#f9fafb", padding: "8px 12px", borderRadius: 6 }}>
              Current: {profile.bankName || "Unknown bank"} — {profile.accountNumberMasked}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Bank Name</label>
              <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. FNB, Standard Bank, Capitec"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
            </div>
            <div>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Account Number (to update)</label>
              <input type="text" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Leave blank to keep current"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
            </div>
          </div>
        </div>

        {/* Save */}
        {error && <div style={{ fontSize: "0.85rem", color: "#ef4444", fontWeight: 600, marginBottom: "1rem" }}>{error}</div>}
        {success && <div style={{ fontSize: "0.85rem", color: "#10b981", fontWeight: 600, marginBottom: "1rem" }}>Profile updated successfully!</div>}
        <button type="button" onClick={saveProfile} disabled={saving} style={{
          padding: "12px 28px", borderRadius: 10, background: "#4338ca", color: "white", border: "none",
          fontWeight: 700, fontSize: "0.9rem", cursor: "pointer", opacity: saving ? 0.6 : 1,
        }}>
          {saving ? "Saving..." : "Save Changes"}
        </button>

        {/* Password Change */}
        <PasswordChangeSection />
      </div>
    </div>
  );
}

function PasswordChangeSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState(false);

  const handlePasswordChange = async () => {
    setPwError("");
    setPwSuccess(false);
    if (!currentPassword || !newPassword) {
      setPwError("Both current and new password are required.");
      return;
    }
    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch(`${API_BASE}/partner/password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Password change failed");
      setPwSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Password change failed");
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div style={{ marginTop: "2.5rem", padding: "1.5rem", background: "#f9fafb", borderRadius: 12, border: "1px solid #e5e7eb" }}>
      <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1e293b", marginBottom: "1rem" }}>Change Password</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 360 }}>
        <div>
          <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Current Password</label>
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Enter current password"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem", boxSizing: "border-box" }} />
        </div>
        <div>
          <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>New Password</label>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem", boxSizing: "border-box" }} />
        </div>
        <div>
          <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Confirm New Password</label>
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            style={{
              width: "100%", padding: "10px 12px", borderRadius: 8, fontSize: "0.88rem", boxSizing: "border-box",
              border: `1px solid ${confirmPassword && confirmPassword !== newPassword ? "#ef4444" : "#e5e7eb"}`,
            }} />
        </div>
        {pwError && <div style={{ fontSize: "0.82rem", color: "#ef4444", fontWeight: 600 }}>{pwError}</div>}
        {pwSuccess && <div style={{ fontSize: "0.82rem", color: "#10b981", fontWeight: 600 }}>Password changed successfully!</div>}
        <button type="button" onClick={handlePasswordChange} disabled={pwSaving} style={{
          padding: "10px 20px", borderRadius: 8, background: "#374151", color: "white", border: "none",
          fontWeight: 600, fontSize: "0.85rem", cursor: "pointer", opacity: pwSaving ? 0.6 : 1, alignSelf: "flex-start",
        }}>
          {pwSaving ? "Changing..." : "Change Password"}
        </button>
      </div>
    </div>
  );
}
