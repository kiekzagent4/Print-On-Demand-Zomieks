import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from "react";

export interface CartItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  size: string;
  sellerId: string;
  storeSlug: string;
  imageUrl?: string;
  tshirtColor: string;
}

interface CartContextType {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  storeSlug: string | null;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (productId: string, tshirtColor: string) => void;
  updateQuantity: (productId: string, tshirtColor: string, quantity: number) => void;
  clearCart: () => void;
  restoreItems: (items: CartItem[], storeSlug?: string | null) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | null>(null);

const CART_SCHEMA_VERSION = 1;

function getStorageKey(slug: string | null): string {
  return slug ? `zomieks_cart_v${CART_SCHEMA_VERSION}_${slug}` : `zomieks_cart_v${CART_SCHEMA_VERSION}`;
}

function getStoreSlugFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/store\/([^/]+)/);
  if (match) return match[1];
  // Fallback: check ?store= query param (used by checkout, track-order, etc.)
  try {
    const params = new URLSearchParams(window.location.search);
    const storeParam = params.get("store");
    if (storeParam) return storeParam;
  } catch { /* ignore */ }
  // Fallback: last known store slug from localStorage
  try {
    const last = localStorage.getItem("zomieks_last_store_slug");
    if (last) return last;
  } catch { /* ignore */ }
  return null;
}

function loadCart(slug: string | null): CartItem[] {
  try {
    const stored = localStorage.getItem(getStorageKey(slug));
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    // Validate structure: must be an array of items with required fields
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item: unknown) =>
        typeof item === "object" && item !== null &&
        "productId" in item && "price" in item && "quantity" in item,
    ) as CartItem[];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [storeSlug, setStoreSlug] = useState<string | null>(getStoreSlugFromUrl);
  const [items, setItems] = useState<CartItem[]>(() => loadCart(getStoreSlugFromUrl()));
  const [isOpen, setIsOpen] = useState(false);

  // One-time migration from old cart keys to versioned keys.
  // Intentionally uses empty deps — runs once on mount only. Re-running on
  // storeSlug changes would re-migrate already-migrated data.
  useEffect(() => {
    try {
      const oldKey = storeSlug ? `zomieks_cart_${storeSlug}` : "zomieks_cart";
      const oldData = localStorage.getItem(oldKey);
      if (oldData) {
        const newKey = getStorageKey(storeSlug);
        if (!localStorage.getItem(newKey)) {
          localStorage.setItem(newKey, oldData);
        }
        localStorage.removeItem(oldKey);
      }
    } catch { /* ignore */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update store slug when URL changes
  useEffect(() => {
    const checkSlug = () => {
      const newSlug = getStoreSlugFromUrl();
      // Only update if we're navigating TO a store page (non-null slug).
      // When navigating to /checkout or other non-store pages, keep the
      // current store's cart intact so checkout can access the items.
      if (newSlug !== null) {
        try { localStorage.setItem("zomieks_last_store_slug", newSlug); } catch { /* ignore */ }
        setStoreSlug((prev) => {
          if (prev !== newSlug) {
            setItems(loadCart(newSlug));
            return newSlug;
          }
          return prev;
        });
      }
    };

    // Listen for popstate (back/forward) and pushState/replaceState (SPA navigation)
    window.addEventListener("popstate", checkSlug);

    // Intercept pushState/replaceState so cart detects SPA navigation.
    // Guard: only patch if not already patched (prevents React strict-mode double-patch)
    const origPush = (history.pushState as { __cartOrig?: typeof history.pushState }).__cartOrig || history.pushState;
    const origReplace = (history.replaceState as { __cartOrig?: typeof history.replaceState }).__cartOrig || history.replaceState;
    const patchedPush = Object.assign(
      (...args: Parameters<typeof history.pushState>) => { origPush.apply(history, args); checkSlug(); },
      { __cartOrig: origPush },
    );
    const patchedReplace = Object.assign(
      (...args: Parameters<typeof history.replaceState>) => { origReplace.apply(history, args); checkSlug(); },
      { __cartOrig: origReplace },
    );
    history.pushState = patchedPush as typeof history.pushState;
    history.replaceState = patchedReplace as typeof history.replaceState;

    return () => {
      window.removeEventListener("popstate", checkSlug);
      history.pushState = origPush;
      history.replaceState = origReplace;
    };
  }, []);

  // Persist cart to localStorage scoped by store slug
  useEffect(() => {
    try {
      const key = getStorageKey(storeSlug);
      if (items.length > 0) {
        localStorage.setItem(key, JSON.stringify(items));
      } else {
        localStorage.removeItem(key);
      }
    } catch { /* storage full */ }
  }, [items, storeSlug]);

  const addItem = useCallback((newItem: Omit<CartItem, "quantity">, quantity: number = 1) => {
    const qty = Math.max(1, Math.round(quantity));
    // When adding, enforce single-store cart: if current items are from a different store, clear first
    setItems((prev) => {
      if (prev.length > 0 && prev[0].storeSlug !== newItem.storeSlug) {
        // Different store — replace cart
        return [{ ...newItem, quantity: qty }];
      }
      const existing = prev.find(
        (i) => i.productId === newItem.productId && i.tshirtColor === newItem.tshirtColor && i.size === newItem.size
      );
      if (existing) {
        return prev.map((i) =>
          i.productId === newItem.productId && i.tshirtColor === newItem.tshirtColor && i.size === newItem.size
            ? { ...i, quantity: i.quantity + qty }
            : i
        );
      }
      return [...prev, { ...newItem, quantity: qty }];
    });
    // Update storeSlug context to match the item being added + persist for cross-page nav
    setStoreSlug(newItem.storeSlug);
    try { localStorage.setItem("zomieks_last_store_slug", newItem.storeSlug); } catch { /* ignore */ }
    setIsOpen(true);
  }, []);

  const removeItem = useCallback((productId: string, tshirtColor: string) => {
    setItems((prev) => prev.filter((i) => !(i.productId === productId && i.tshirtColor === tshirtColor)));
  }, []);

  const updateQuantity = useCallback((productId: string, tshirtColor: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => !(i.productId === productId && i.tshirtColor === tshirtColor)));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.productId === productId && i.tshirtColor === tshirtColor ? { ...i, quantity } : i))
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setIsOpen(false);
  }, []);

  /** Restore cart items from a pending checkout snapshot (e.g. after cancelled payment) */
  const restoreItems = useCallback((restoredItems: CartItem[], restoredSlug?: string | null) => {
    if (!restoredItems?.length) return;
    setItems(restoredItems);
    if (restoredSlug) setStoreSlug(restoredSlug);
  }, []);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  // Memoised so consumers of useCart don't re-render on every parent render.
  // The callbacks are already stable (useCallback with []), itemCount and
  // subtotal are derived from `items`, so the effective deps are items +
  // storeSlug + isOpen.
  const value = useMemo<CartContextType>(
    () => ({ items, itemCount, subtotal, storeSlug, addItem, removeItem, updateQuantity, clearCart, restoreItems, isOpen, setIsOpen }),
    [items, itemCount, subtotal, storeSlug, addItem, removeItem, updateQuantity, clearCart, restoreItems, isOpen],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
