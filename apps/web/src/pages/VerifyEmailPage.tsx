import { useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { API_BASE } from "../lib/api";

/**
 * /verify-email?token=xxx
 * Calls the API verification endpoint and redirects to dashboard with the result.
 */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token");

  useEffect(() => {
    if (!token) {
      navigate("/dashboard?emailVerified=error&msg=" + encodeURIComponent("Missing verification token."), { replace: true });
      return;
    }

    // Redirect directly to the API verification endpoint.
    // The API validates the token, marks email as verified, and redirects
    // back to the dashboard with ?emailVerified=success|error.
    window.location.href = `${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`;
  }, [token, navigate]);

  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh", flexDirection: "column", gap: 16 }}>
      <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#7b2cbf", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
      <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>Verifying your email...</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
