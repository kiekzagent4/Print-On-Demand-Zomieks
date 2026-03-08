import { useCart } from "../context/CartContext";
import { useNavigate } from "react-router-dom";

export function CartDrawer() {
  const { items, itemCount, subtotal, removeItem, updateQuantity, clearCart, isOpen, setIsOpen } = useCart();
  const navigate = useNavigate();

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        onClick={() => setIsOpen(false)}
        style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)",
          zIndex: 9998, cursor: "pointer",
        }}
      />
      {/* Drawer */}
      <div style={{
        position: "fixed", top: 0, right: 0, bottom: 0, width: 380, maxWidth: "90vw",
        background: "white", zIndex: 9999, display: "flex", flexDirection: "column",
        boxShadow: "-4px 0 20px rgba(0,0,0,0.1)",
      }}>
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "1.25rem 1.5rem", borderBottom: "1px solid #e5e7eb",
        }}>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
            Cart ({itemCount})
          </h3>
          <button type="button" onClick={() => setIsOpen(false)}
            style={{ background: "none", border: "none", fontSize: "1.5rem", cursor: "pointer", color: "#6b7280", lineHeight: 1 }}>
            &times;
          </button>
        </div>

        {/* Items */}
        <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem" }}>
          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "3rem 0", color: "#9ca3af" }}>
              <div style={{ fontSize: "3rem", marginBottom: "0.75rem" }}>🛒</div>
              <p>Your cart is empty</p>
            </div>
          ) : (
            items.map((item) => (
              <div key={`${item.productId}-${item.tshirtColor}`} style={{
                display: "flex", gap: "1rem", padding: "1rem 0",
                borderBottom: "1px solid #f3f4f6",
              }}>
                {/* Thumbnail */}
                <div style={{
                  width: 64, height: 64, borderRadius: 8, overflow: "hidden",
                  background: "#f3f4f6", flexShrink: 0, display: "flex",
                  alignItems: "center", justifyContent: "center",
                }}>
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.productName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <span style={{ fontSize: "1.5rem" }}>👕</span>
                  )}
                </div>
                {/* Details */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: "0.88rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.productName}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#9ca3af", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: item.tshirtColor, border: "1px solid #ddd", display: "inline-block" }} />
                    {item.tshirtColor === "#FFFFFF" ? "White" : item.tshirtColor === "#1A1A1A" ? "Black" : ""}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: 6 }}>
                    <button type="button" onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      style={{ width: 24, height: 24, borderRadius: 4, border: "1px solid #e5e7eb", background: "white", cursor: "pointer", fontSize: "0.85rem" }}>
                      -
                    </button>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600, minWidth: 20, textAlign: "center" }}>{item.quantity}</span>
                    <button type="button" onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      style={{ width: 24, height: 24, borderRadius: 4, border: "1px solid #e5e7eb", background: "white", cursor: "pointer", fontSize: "0.85rem" }}>
                      +
                    </button>
                  </div>
                </div>
                {/* Price + Remove */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: "0.9rem" }}>R{(item.price * item.quantity).toFixed(2)}</span>
                  <button type="button" onClick={() => removeItem(item.productId)}
                    style={{ background: "none", border: "none", color: "#ef4444", fontSize: "0.75rem", cursor: "pointer", fontWeight: 500 }}>
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div style={{ padding: "1.25rem 1.5rem", borderTop: "1px solid #e5e7eb" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.75rem" }}>
              <span style={{ fontWeight: 600 }}>Subtotal</span>
              <span style={{ fontWeight: 700, fontSize: "1.1rem" }}>R{subtotal.toFixed(2)}</span>
            </div>
            <p style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: "1rem" }}>
              Shipping calculated at checkout
            </p>
            <button type="button"
              onClick={() => {
                setIsOpen(false);
                // Navigate to checkout with first item (for now single-item checkout still works)
                const first = items[0];
                const ckParams = new URLSearchParams({
                  productId: first.productId,
                  productName: first.productName,
                  price: first.price.toString(),
                  sellerId: first.sellerId,
                  color: first.tshirtColor,
                  ...(first.imageUrl ? { imageUrl: first.imageUrl } : {}),
                });
                navigate(`/checkout?${ckParams.toString()}`);
              }}
              style={{
                width: "100%", padding: "0.85rem", borderRadius: 12,
                background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
                color: "white", fontWeight: 700, fontSize: "0.95rem",
                border: "none", cursor: "pointer",
                boxShadow: "0 4px 16px rgba(123, 44, 191, 0.25)",
              }}
            >
              Checkout — R{subtotal.toFixed(2)}
            </button>
            <button type="button" onClick={clearCart}
              style={{
                width: "100%", padding: "0.6rem", marginTop: "0.5rem",
                background: "none", border: "none", color: "#9ca3af",
                fontSize: "0.82rem", cursor: "pointer",
              }}
            >
              Clear Cart
            </button>
          </div>
        )}
      </div>
    </>
  );
}
