import { type FormEvent, useState } from "react";
import { API_BASE } from "../../lib/api";

export function TrackOrderPage() {
  const [orderRef, setOrderRef] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const apiBase = API_BASE;

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!orderRef.trim()) return;

    setLoading(true);
    setResult("");
    try {
      const res = await fetch(`${apiBase}/orders/track/${encodeURIComponent(orderRef.trim())}`);
      if (!res.ok) {
        setResult("Order not found. Please check the reference number.");
        return;
      }
      const data = await res.json();
      setResult(JSON.stringify(data, null, 2));
    } catch {
      setResult("Failed to look up the order. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "var(--space-12) var(--space-4)" }}>
      <div style={{ textAlign: "center", marginBottom: "var(--space-8)" }}>
        <div style={{ fontSize: "3rem", marginBottom: "var(--space-4)" }}>📦</div>
        <h1>Track Your Order</h1>
        <p style={{ color: "var(--color-text-secondary)" }}>
          Enter your order reference number to see its current status.
        </p>
      </div>

      <form onSubmit={handleTrack} style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-6)" }}>
        <input
          type="text"
          value={orderRef}
          onChange={(e) => setOrderRef(e.target.value)}
          placeholder="Order reference number"
          style={{ flex: 1 }}
          autoFocus
        />
        <button type="submit" disabled={loading}>
          {loading ? "Searching…" : "Track"}
        </button>
      </form>

      {result && (
        <div className="card" style={{ whiteSpace: "pre-wrap", fontFamily: "var(--font-mono)", fontSize: "0.85rem" }}>
          {result}
        </div>
      )}
    </div>
  );
}
