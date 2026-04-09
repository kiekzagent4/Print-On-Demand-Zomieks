import { Navigate, Outlet } from "react-router-dom";
import { usePartnerAuth } from "../context/PartnerAuthContext";

/**
 * Route guard for partner pages. Shows a loading spinner while auth
 * is being verified, then redirects to /partner/login if not authenticated.
 */
export function PartnerProtectedRoute() {
  const { partnerToken, loading } = usePartnerAuth();

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!partnerToken) {
    return <Navigate to="/partner/login" replace />;
  }

  return <Outlet />;
}
