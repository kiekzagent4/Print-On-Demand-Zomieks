import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth, type UserRole } from "../context/AuthContext";

type ProtectedRouteProps = {
  /** If set, only these roles can access the route */
  allowedRoles?: UserRole[];
  /** Redirect path when not authenticated (default: /login) */
  loginPath?: string;
  /** Redirect when role is not allowed (default: /dashboard) */
  fallbackPath?: string;
};

export function ProtectedRoute({
  allowedRoles,
  loginPath = "/login",
  fallbackPath = "/dashboard",
}: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={fallbackPath} replace />;
  }

  // Require email verification for sellers before accessing dashboard
  if (user.role === "seller" && !user.isEmailVerified && location.pathname.startsWith("/dashboard")) {
    return <Navigate to="/verify-email-required" replace />;
  }

  return <Outlet />;
}
