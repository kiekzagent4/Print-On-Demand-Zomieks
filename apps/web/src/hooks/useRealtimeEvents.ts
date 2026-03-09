import { useEffect, useRef, useCallback, useState } from "react";
import { API_BASE } from "../lib/api";

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  read: number;
  metadata_json: string | null;
  created_at: string;
};

type SSEState = {
  connected: boolean;
  unreadCount: number;
  notifications: Notification[];
};

/**
 * Hook that connects to the SSE endpoint for real-time notification updates.
 *
 * Cloudflare Workers can't hold connections open indefinitely, so the server
 * sends the current state and closes. The browser's EventSource auto-reconnects,
 * creating an efficient polling pattern (~10s interval via onerror retry).
 */
export function useRealtimeEvents(token: string | null): SSEState {
  const [state, setState] = useState<SSEState>({
    connected: false,
    unreadCount: 0,
    notifications: [],
  });
  const eventSourceRef = useRef<EventSource | null>(null);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (!token) return;

    // Close existing connection
    eventSourceRef.current?.close();
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    // EventSource doesn't support custom headers, so pass token as query param
    const url = `${API_BASE}/seller/events?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.addEventListener("connected", () => {
      setState((prev) => ({ ...prev, connected: true }));
    });

    es.addEventListener("unread_count", (e) => {
      try {
        const data = JSON.parse(e.data);
        setState((prev) => ({ ...prev, unreadCount: data.count }));
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener("notifications", (e) => {
      try {
        const data = JSON.parse(e.data);
        setState((prev) => ({ ...prev, notifications: data.notifications || [] }));
      } catch {
        // ignore parse errors
      }
    });

    es.onerror = () => {
      es.close();
      setState((prev) => ({ ...prev, connected: false }));
      // Reconnect after 10 seconds (instead of default ~3s)
      retryTimeoutRef.current = setTimeout(connect, 10_000);
    };
  }, [token]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    };
  }, [connect]);

  return state;
}
