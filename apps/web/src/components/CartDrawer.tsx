import { useCart } from "../context/CartContext";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

const SHIPPING_ESTIMATE = 65; // ZAR flat rate estimate
const VAT_RATE = 0.15; // 15% VAT

const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White",
  "#1A1A1A": "Black",
  "#2563EB": "Royal Blue",
  "#DC2626": "Red",
  "#16A34A": "Green",
  "#7C3AED": "Purple",
  "#F59E0B": "Gold",
  "#EC4899": "Pink",
  "#6B7280": "Grey",
  "#0891B2": "Teal",
};

function getColorName(hex: string): string {
  return COLOR_NAMES[hex.toUpperCase()] || hex;
}

export function CartDrawer() {
  const { items, itemCount, subtotal, removeItem, updateQuantity, clearCart, isOpen, setIsOpen } = useCart();
  const navigate = useNavigate();

  const vatAmount = subtotal * VAT_RATE;
  const estimatedTotal = subtotal + SHIPPING_ESTIMATE + vatAmount;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsOpen(false)}
            style={{
              position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
              zIndex: 9998, cursor: "pointer", backdropFilter: "blur(4px)",
            }}
          />
          {/* Drawer */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 400, damping: 35 }}
            style={{
              position: "fixed", top: 0, right: 0, bottom: 0, width: 400, maxWidth: "92vw",
              background: "var(--color-surface, white)", zIndex: 9999,
              display: "flex", flexDirection: "column",
              boxShadow: "-8px 0 32px rgba(0,0,0,0.12)",
            }}
          >
            {/* Header */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "1.25rem 1.5rem", borderBottom: "1px solid var(--color-border, #e5e7eb)",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--color-primary, #7b2cbf)" }}>
                  <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                </svg>
                <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text)" }}>
                  Cart
                  {itemCount > 0 && (
                    <span style={{
                      marginLeft: 6, fontSize: "0.75rem", fontWeight: 600,
                      background: "var(--color-primary-light, rgba(123, 44, 191, 0.08))",
                      color: "var(--color-primary, #7b2cbf)",
                      padding: "2px 8px", borderRadius: 20,
                    }}>
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </span>
                  )}
                </h3>
              </div>
              <button type="button" onClick={() => setIsOpen(false)}
                aria-label="Close cart"
                style={{
                  background: "var(--color-surface-hover, #f3f4f6)", border: "none",
                  width: 32, height: 32, borderRadius: 8,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  cursor: "pointer", color: "var(--color-text-muted, #6b7280)", transition: "all 0.15s",
                }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Items */}
            <div style={{ flex: 1, overflowY: "auto", padding: "1rem 1.5rem" }}>
              <AnimatePresence mode="popLayout">
                {items.length === 0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--color-text-muted, #9ca3af)" }}
                  >
                    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 1rem", opacity: 0.4 }}>
                      <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                    </svg>
                    <p style={{ fontSize: "0.95rem", fontWeight: 600, marginBottom: 4 }}>Your cart is empty</p>
                    <p style={{ fontSize: "0.82rem" }}>Add items from the store to get started</p>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      style={{
                        marginTop: 16, padding: "8px 20px", borderRadius: 10,
                        background: "var(--color-primary-light, rgba(123, 44, 191, 0.08))",
                        color: "var(--color-primary, #7b2cbf)",
                        border: "none", fontWeight: 600, fontSize: "0.85rem",
                        cursor: "pointer",
                      }}
                    >
                      Continue Shopping
                    </button>
                  </motion.div>
                ) : (
                  items.map((item) => (
                    <motion.div
                      key={`${item.productId}-${item.tshirtColor}`}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -40, scale: 0.95 }}
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      style={{
                        display: "flex", gap: "1rem", padding: "1rem 0",
                        borderBottom: "1px solid var(--color-border-light, #f3f4f6)",
                      }}
                    >
                      {/* Thumbnail */}
                      <div style={{
                        width: 72, height: 72, borderRadius: 10, overflow: "hidden",
                        background: "var(--color-border-light, #f3f4f6)", flexShrink: 0,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.productName}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.3 }}>
                            <path d="M20.38 3.46 16 2 12 3.46 8 2 3.62 3.46A2 2 0 0 0 2 5.4V21l4-2 4 2 4-2 4 2 2-1V5.4a2 2 0 0 0-1.62-1.94Z"/>
                          </svg>
                        )}
                      </div>
                      {/* Details */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontWeight: 600, fontSize: "0.88rem",
                          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                          color: "var(--color-text)",
                        }}>
                          {item.productName}
                        </div>
                        <div style={{
                          fontSize: "0.78rem", color: "var(--color-text-muted, #9ca3af)",
                          display: "flex", alignItems: "center", gap: 6, marginTop: 4,
                        }}>
                          <span style={{
                            width: 20, height: 20, borderRadius: 6,
                            background: item.tshirtColor,
                            border: "2px solid rgba(0,0,0,0.08)",
                            display: "inline-block", flexShrink: 0,
                            boxShadow: "inset 0 1px 2px rgba(0,0,0,0.06)",
                          }} />
                          <span>{getColorName(item.tshirtColor)}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: 8 }}>
                          <button type="button" onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            style={{
                              width: 28, height: 28, borderRadius: 6,
                              border: "1px solid var(--color-border, #e5e7eb)",
                              background: "var(--color-surface, white)", cursor: "pointer",
                              fontSize: "0.9rem", display: "flex", alignItems: "center", justifyContent: "center",
                              color: "var(--color-text)",
                            }}>
                            -
                          </button>
                          <span style={{ fontSize: "0.88rem", fontWeight: 700, minWidth: 24, textAlign: "center", color: "var(--color-text)" }}>
                            {item.quantity}
                          </span>
                          <button type="button" onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                            aria-label="Increase quantity"
                            style={{
                              width: 28, height: 28, borderRadius: 6,
                              border: "1px solid var(--color-border, #e5e7eb)",
                              background: "var(--color-surface, white)", cursor: "pointer",
                              fontSize: "0.9rem", display: "flex", alignItems: "center", justifyContent: "center",
                              color: "var(--color-text)",
                            }}>
                            +
                          </button>
                        </div>
                      </div>
                      {/* Price + Remove */}
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text)" }}>
                          R{(item.price * item.quantity).toFixed(2)}
                        </span>
                        {item.quantity > 1 && (
                          <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted, #9ca3af)" }}>
                            R{item.price.toFixed(2)} each
                          </span>
                        )}
                        <button type="button" onClick={() => removeItem(item.productId)}
                          style={{
                            background: "none", border: "none",
                            color: "var(--color-danger, #ef4444)",
                            fontSize: "0.75rem", cursor: "pointer", fontWeight: 600,
                            padding: "2px 0", marginTop: "auto",
                          }}>
                          Remove
                        </button>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            </div>

            {/* Footer */}
            {items.length > 0 && (
              <div style={{
                padding: "1.25rem 1.5rem",
                borderTop: "1px solid var(--color-border, #e5e7eb)",
                background: "var(--color-surface, white)",
              }}>
                {/* Price breakdown */}
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "var(--color-text-secondary)" }}>
                    <span>Subtotal</span>
                    <span>R{subtotal.toFixed(2)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--color-text-muted, #9ca3af)" }}>
                    <span>Shipping (estimate)</span>
                    <span>R{SHIPPING_ESTIMATE.toFixed(2)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--color-text-muted, #9ca3af)" }}>
                    <span>VAT (15%)</span>
                    <span>R{vatAmount.toFixed(2)}</span>
                  </div>
                  <div style={{
                    display: "flex", justifyContent: "space-between",
                    paddingTop: 8, borderTop: "1px solid var(--color-border-light, #f3f4f6)",
                  }}>
                    <span style={{ fontWeight: 700, color: "var(--color-text)" }}>Estimated Total</span>
                    <span style={{ fontWeight: 700, fontSize: "1.15rem", color: "var(--color-text)" }}>R{estimatedTotal.toFixed(2)}</span>
                  </div>
                </div>

                <button type="button"
                  onClick={() => {
                    setIsOpen(false);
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
                    background: "linear-gradient(135deg, var(--color-primary, #7b2cbf), #6366f1)",
                    color: "white", fontWeight: 700, fontSize: "0.95rem",
                    border: "none", cursor: "pointer",
                    boxShadow: "0 4px 16px rgba(123, 44, 191, 0.25)",
                    transition: "all 0.2s ease",
                  }}
                >
                  Proceed to Checkout
                </button>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button"
                    onClick={() => setIsOpen(false)}
                    style={{
                      flex: 1, padding: "0.6rem", background: "none",
                      border: "1px solid var(--color-border, #e5e7eb)",
                      borderRadius: 10, color: "var(--color-text-secondary, #3b434c)",
                      fontSize: "0.82rem", fontWeight: 600, cursor: "pointer",
                    }}
                  >
                    Continue Shopping
                  </button>
                  <button type="button" onClick={clearCart}
                    style={{
                      padding: "0.6rem 1rem", background: "none", border: "none",
                      color: "var(--color-text-muted, #9ca3af)",
                      fontSize: "0.82rem", cursor: "pointer",
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
