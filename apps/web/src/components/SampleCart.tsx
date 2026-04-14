/**
 * SampleCart — seller sample purchase cart with multi-item support.
 * Separate from buyer CartContext. Uses localStorage for persistence.
 */
import { useState, useEffect, useCallback } from "react";

export interface SampleCartItem {
  productId: string;
  productName: string;
  basePrice: number;
  size: string;
  color: string;
  imageUrl?: string | null;
}

const STORAGE_KEY = "zomieks_sample_cart";

function loadItems(): SampleCartItem[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
}

function saveItems(items: SampleCartItem[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch { /* ignore */ }
}

export function useSampleCart() {
  const [items, setItems] = useState<SampleCartItem[]>(loadItems);
  /* Rush-delivery is a per-cart flag (not per-item) — sellers either
     want their entire sample bundle in 2-3 days for an extra R50, or
     they don't. Lives in component state so it resets per session;
     persisting it would risk silently re-charging on the next visit. */
  const [rushDelivery, setRushDelivery] = useState(false);

  useEffect(() => { saveItems(items); }, [items]);

  const addItem = useCallback((item: SampleCartItem) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === item.productId && i.size === item.size && i.color === item.color);
      if (existing) return prev; // no duplicates
      return [...prev, item];
    });
  }, []);

  const removeItem = useCallback((productId: string, size: string, color: string) => {
    setItems((prev) => prev.filter((i) => !(i.productId === productId && i.size === size && i.color === color)));
  }, []);

  const clearCart = useCallback(() => { setItems([]); setRushDelivery(false); }, []);
  const toggleRush = useCallback(() => { setRushDelivery((r) => !r); }, []);

  const subtotal = items.reduce((sum, i) => sum + i.basePrice, 0);
  const shipping = items.length > 0 ? 100 + Math.max(0, items.length - 1) * 30 : 0; // R100 base + R30 per extra

  return { items, addItem, removeItem, clearCart, subtotal, shipping, itemCount: items.length, rushDelivery, toggleRush };
}

interface SampleCartDrawerProps {
  items: SampleCartItem[];
  subtotal: number;
  shipping: number;
  rushDelivery: boolean;
  onToggleRush: () => void;
  onRemove: (productId: string, size: string, color: string) => void;
  onCheckout: () => void;
  onClose: () => void;
}

export function SampleCartDrawer({ items, subtotal, shipping, rushDelivery, onToggleRush, onRemove, onCheckout, onClose }: SampleCartDrawerProps) {
  const rushFee = rushDelivery ? 50 : 0;
  const total = subtotal + shipping + rushFee;
  const vat = Math.round(total * (15 / 115) * 100) / 100;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.4)" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        position: "absolute", right: 0, top: 0, bottom: 0, width: 400, maxWidth: "90vw",
        background: "#fff", boxShadow: "-4px 0 20px rgba(0,0,0,0.15)", display: "flex", flexDirection: "column",
      }}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Sample Cart ({items.length})</h3>
          <button type="button" onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#6b7280" }}>x</button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px" }}>
          {items.length === 0 ? (
            <p style={{ color: "#9ca3af", textAlign: "center", marginTop: 40 }}>No samples in cart yet.</p>
          ) : items.map((item) => (
            <div key={`${item.productId}-${item.size}-${item.color}`} style={{
              display: "flex", gap: 12, padding: "12px 0", borderBottom: "1px solid #f3f4f6", alignItems: "center",
            }}>
              <div style={{ width: 50, height: 50, borderRadius: 8, background: item.color || "#f3f4f6", flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: "0.85rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.productName}</div>
                <div style={{ fontSize: "0.75rem", color: "#6b7280" }}>Size: {item.size} | Color: {item.color}</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>R{item.basePrice.toFixed(2)}</div>
                <button type="button" onClick={() => onRemove(item.productId, item.size, item.color)}
                  style={{ fontSize: "0.7rem", color: "#ef4444", background: "none", border: "none", cursor: "pointer" }}>Remove</button>
              </div>
            </div>
          ))}
        </div>

        {items.length > 0 && (
          <div style={{ padding: "16px 24px", borderTop: "1px solid #e5e7eb" }}>
            {/* Rush delivery toggle */}
            <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={rushDelivery} onChange={onToggleRush} style={{ accentColor: "#7c3aed" }} />
              <span style={{ fontSize: "0.82rem", fontWeight: 500 }}>Rush Delivery (+R50) — 1-2 business days</span>
            </label>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 4 }}>
              <span>Subtotal</span><span>R{subtotal.toFixed(2)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 4 }}>
              <span>Shipping ({items.length} item{items.length > 1 ? "s" : ""})</span><span>R{shipping.toFixed(2)}</span>
            </div>
            {rushDelivery && (
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 4, color: "#7c3aed" }}>
                <span>Rush Delivery</span><span>R{rushFee.toFixed(2)}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 8, color: "#6b7280" }}>
              <span>VAT (15%)</span><span>R{vat.toFixed(2)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1rem", marginBottom: 16, paddingTop: 8, borderTop: "1px solid #e5e7eb" }}>
              <span>Total</span><span>R{total.toFixed(2)}</span>
            </div>

            <button type="button" onClick={onCheckout} style={{
              width: "100%", padding: "12px", borderRadius: 10, border: "none",
              background: "linear-gradient(135deg, #7c3aed, #6366f1)", color: "#fff",
              fontWeight: 700, fontSize: "0.9rem", cursor: "pointer",
            }}>
              Proceed to Checkout
            </button>
            <p style={{ fontSize: "0.7rem", color: "#9ca3af", textAlign: "center", marginTop: 8 }}>
              No markup — you pay only production &amp; shipping cost
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
