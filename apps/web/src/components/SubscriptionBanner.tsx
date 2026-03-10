import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useDashboard } from "../context/DashboardContext";

export function SubscriptionBanner() {
  const { planCode, subscriptionStatus, currentPeriodEnd } = useDashboard();

  const bannerInfo = useMemo(() => {
    if (planCode !== "pro") return null;

    if (subscriptionStatus === "expired") {
      return {
        type: "expired" as const,
        message: "Your Pro plan has expired. Your store features have been limited.",
        color: "#dc2626",
        bg: "rgba(220, 38, 38, 0.08)",
        border: "rgba(220, 38, 38, 0.2)",
      };
    }

    if (!currentPeriodEnd) return null;

    const endDate = new Date(currentPeriodEnd);
    const now = new Date();
    const daysLeft = Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (daysLeft <= 0) {
      return {
        type: "expired" as const,
        message: "Your Pro plan has expired. Your store features have been limited.",
        color: "#dc2626",
        bg: "rgba(220, 38, 38, 0.08)",
        border: "rgba(220, 38, 38, 0.2)",
      };
    }

    if (daysLeft <= 7) {
      return {
        type: "warning" as const,
        message: daysLeft <= 1
          ? "Your Pro plan expires tomorrow! Renew now to keep your features."
          : `Your Pro plan expires in ${daysLeft} days. Renew now to keep your features.`,
        color: "#d97706",
        bg: "rgba(217, 119, 6, 0.08)",
        border: "rgba(217, 119, 6, 0.2)",
      };
    }

    return null;
  }, [planCode, subscriptionStatus, currentPeriodEnd]);

  if (!bannerInfo) return null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "10px 20px",
        background: bannerInfo.bg,
        borderBottom: `1px solid ${bannerInfo.border}`,
        color: bannerInfo.color,
        fontSize: 14,
        fontWeight: 500,
      }}
    >
      <span>{bannerInfo.message}</span>
      <Link
        to="/dashboard/settings"
        style={{
          padding: "6px 16px",
          borderRadius: 6,
          background: bannerInfo.color,
          color: "#fff",
          fontSize: 13,
          fontWeight: 600,
          textDecoration: "none",
          whiteSpace: "nowrap",
        }}
      >
        Renew Now
      </Link>
    </div>
  );
}
