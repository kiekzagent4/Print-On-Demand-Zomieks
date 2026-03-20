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

    fetch(`${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`, {
      redirect: "manual",
    })
      .then(async (res) => {
        // The API returns a redirect — follow it client-side
        if (res.type === "opaqueredirect" || res.status === 302 || res.status === 301) {
          const location = res.headers.get("Location");
          if (location) {
            // Extract the path from the full URL
            try {
              const url = new URL(location);
              navigate(url.pathname + url.search, { replace: true });
            } catch {
              navigate("/dashboard?emailVerified=success", { replace: true });
            }
            return;
          }
        }

        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.error) {
            navigate("/dashboard?emailVerified=error&msg=" + encodeURIComponent(data.error), { replace: true });
          } else {
            navigate("/dashboard?emailVerified=success", { replace: true });
          }
          return;
        }

        // For redirect responses that we can't follow, just call the API endpoint
        // directly and let the browser handle the redirect
        window.location.href = `${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`;
      })
      .catch(() => {
        // Fallback: redirect to the API endpoint directly
        window.location.href = `${API_BASE}/auth/verify-email?token=${encodeURIComponent(token)}`;
      });
  }, [token, navigate]);

  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh", flexDirection: "column", gap: 16 }}>
      <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#7b2cbf", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
      <p style={{ color: "#6b7280", fontSize: "0.9rem" }}>Verifying your email...</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
