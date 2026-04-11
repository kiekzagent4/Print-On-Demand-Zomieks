import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth, getAuthHeaders, getToken } from "../context/AuthContext";
import { API_BASE } from "../lib/api";
import { useRealtimeEvents } from "../hooks/useRealtimeEvents";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  read: number;
  metadata_json: string | null;
  created_at: string;
}

const FALLBACK_POLL_INTERVAL = 60_000; // 60 seconds (fallback only)

export function NotificationBell() {
  const { user } = useAuth();
  const token = getToken();
  const sse = useRealtimeEvents(token);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Sync SSE state into local state
  useEffect(() => {
    if (sse.connected) {
      setNotifications(sse.notifications as Notification[]);
      setUnreadCount(sse.unreadCount);
    }
  }, [sse.connected, sse.notifications, sse.unreadCount]);

  // PWA: Update app badge with unread count
  useEffect(() => {
    try {
      if (unreadCount > 0) {
        (navigator as { setAppBadge?: (n: number) => Promise<void> }).setAppBadge?.(unreadCount);
      } else {
        (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.();
      }
    } catch { /* Badge API not supported */ }
  }, [unreadCount]);

  // Fallback polling in case SSE is not delivering data
  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API_BASE}/seller/notifications`, {
        headers: getAuthHeaders(user),
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // silent fail
    }
  }, [user]);

  useEffect(() => {
    // Only use fallback polling if SSE is not connected
    if (sse.connected) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, FALLBACK_POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchNotifications, sse.connected]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  const markAsRead = async (id: string) => {
    if (!user) return;
    try {
      await fetch(`${API_BASE}/seller/notifications/${id}/read`, {
        method: "PUT",
        headers: getAuthHeaders(user),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: 1 } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // silent
    }
  };

  const markAllRead = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await fetch(`${API_BASE}/seller/notifications/read-all`, {
        method: "PUT",
        headers: getAuthHeaders(user),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: 1 })));
      setUnreadCount(0);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  const getTimeAgo = (dateStr: string) => {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "referral_earning": return "R";
      case "order": return "O";
      case "payout": return "P";
      case "subscription_warning":
      case "subscription_urgent":
      case "subscription_expired": return "S";
      default: return "N";
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "referral_earning": return "#10b981";
      case "order": return "#6366f1";
      case "payout": return "#f59e0b";
      case "subscription_warning": return "#d97706";
      case "subscription_urgent": return "#dc2626";
      case "subscription_expired": return "#dc2626";
      default: return "#7b2cbf";
    }
  };

  return (
    <div ref={dropdownRef} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        style={{
          position: "relative",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 34,
          height: 34,
          borderRadius: "var(--radius-md, 8px)",
          background: isOpen ? "rgba(123, 44, 191, 0.14)" : "rgba(123, 44, 191, 0.08)",
          color: "#7b2cbf",
          border: "none",
          cursor: "pointer",
          transition: "all 0.2s ease",
        }}
        onMouseEnter={(e) => { if (!isOpen) e.currentTarget.style.background = "rgba(123, 44, 191, 0.14)"; e.currentTarget.style.transform = "scale(1.05)"; }}
        onMouseLeave={(e) => { if (!isOpen) e.currentTarget.style.background = "rgba(123, 44, 191, 0.08)"; e.currentTarget.style.transform = ""; }}
      >
        {/* Bell SVG */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {/* Unread badge */}
        {unreadCount > 0 && (
          <span style={{
            position: "absolute",
            top: -2,
            right: -2,
            minWidth: 16,
            height: 16,
            borderRadius: 999,
            background: "#ef4444",
            color: "white",
            fontSize: "0.65rem",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 4px",
            border: "2px solid white",
            lineHeight: 1,
          }}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div style={{
          position: "absolute",
          top: "calc(100% + 8px)",
          right: 0,
          width: 360,
          maxHeight: 440,
          borderRadius: "var(--radius-lg, 12px)",
          background: "white",
          boxShadow: "0 10px 40px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)",
          border: "1px solid rgba(0,0,0,0.06)",
          zIndex: 1000,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}>
          {/* Header */}
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0.875rem 1rem",
            borderBottom: "1px solid rgba(0,0,0,0.06)",
          }}>
            <span style={{ fontWeight: 700, fontSize: "0.9rem", color: "#1a1a2e" }}>
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                disabled={loading}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--color-primary, #7b2cbf)",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  opacity: loading ? 0.5 : 1,
                }}
              >
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div style={{ overflowY: "auto", flex: 1, maxHeight: 380 }}>
            {notifications.length === 0 ? (
              <div style={{
                padding: "2.5rem 1rem",
                textAlign: "center",
                color: "#9ca3af",
                fontSize: "0.85rem",
              }}>
                No notifications yet
              </div>
            ) : (
              notifications.map((notif) => (
                <button
                  type="button"
                  key={notif.id}
                  onClick={() => { if (!notif.read) markAsRead(notif.id); }}
                  style={{
                    display: "flex",
                    gap: "0.75rem",
                    padding: "0.75rem 1rem",
                    width: "100%",
                    textAlign: "left",
                    background: notif.read ? "transparent" : "rgba(123, 44, 191, 0.03)",
                    border: "none",
                    borderBottom: "1px solid rgba(0,0,0,0.04)",
                    cursor: notif.read ? "default" : "pointer",
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={(e) => { if (!notif.read) e.currentTarget.style.background = "rgba(123, 44, 191, 0.06)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = notif.read ? "transparent" : "rgba(123, 44, 191, 0.03)"; }}
                >
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background: `${getTypeColor(notif.type)}15`,
                    color: getTypeColor(notif.type),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    flexShrink: 0,
                  }}>
                    {getTypeIcon(notif.type)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      marginBottom: 2,
                    }}>
                      <span style={{
                        fontWeight: notif.read ? 500 : 700,
                        fontSize: "0.82rem",
                        color: "#1a1a2e",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}>
                        {notif.title}
                      </span>
                      {!notif.read && (
                        <span style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: "var(--color-primary, #7b2cbf)",
                          flexShrink: 0,
                        }} />
                      )}
                    </div>
                    <div style={{
                      fontSize: "0.78rem",
                      color: "#6b7280",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}>
                      {notif.body}
                    </div>
                    <div style={{
                      fontSize: "0.7rem",
                      color: "#9ca3af",
                      marginTop: 4,
                    }}>
                      {getTimeAgo(notif.created_at)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
