import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import { API_BASE, authFetch } from "../../lib/api";

function useErrorToast() {
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback((msg: string) => {
    setError(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setError(null), 4000);
  }, []);
  return { error, show };
}

interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  item_count: number;
}

interface Product {
  id: string;
  name: string;
  base_price: number;
  markup: number;
  status: string;
  mockup_image_url_front: string | null;
  design_image_url: string | null;
}

export function CollectionsPage() {
  const { user } = useAuth();
  const toast = useErrorToast();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // Product picker
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [collectionProducts, setCollectionProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadCollections = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await authFetch(`${API_BASE}/seller/collections`);
      const data = await res.json();
      setCollections(data.collections || []);
    } catch { toast.show("Failed to load collections"); }
    setLoading(false);
  }, [user]);

  useEffect(() => { loadCollections(); }, [loadCollections]);

  const createCollection = async () => {
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      await authFetch(`${API_BASE}/seller/collections`, {
        method: "POST",
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      });
      setNewName("");
      setNewDesc("");
      setShowCreate(false);
      loadCollections();
    } catch { toast.show("Failed to create collection"); }
    setCreating(false);
  };

  const updateCollection = async (id: string) => {
    try {
      await authFetch(`${API_BASE}/seller/collections/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name: editName.trim(), description: editDesc.trim() }),
      });
      setEditingId(null);
      loadCollections();
    } catch { toast.show("Failed to update collection"); }
  };

  const deleteCollection = async (id: string, name: string) => {
    if (!confirm(`Delete collection "${name}"? Products will NOT be deleted.`)) return;
    try {
      await authFetch(`${API_BASE}/seller/collections/${id}`, { method: "DELETE" });
      loadCollections();
    } catch { toast.show("Failed to delete collection"); }
  };

  const loadCollectionProducts = async (collectionId: string) => {
    setLoadingProducts(true);
    try {
      const res = await authFetch(`${API_BASE}/seller/collections/${collectionId}/items`);
      const data = await res.json();
      setCollectionProducts(data.items || []);
    } catch { toast.show("Failed to load products"); }
    setLoadingProducts(false);
  };

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    await loadCollectionProducts(id);
  };

  const openPicker = async (collectionId: string) => {
    setPickingFor(collectionId);
    try {
      const res = await authFetch(`${API_BASE}/seller/products`);
      const data = await res.json();
      setAllProducts(data.products || []);
    } catch { toast.show("Failed to load products"); }
  };

  const addToCollection = async (productId: string) => {
    if (!pickingFor) return;
    try {
      await authFetch(`${API_BASE}/seller/collections/${pickingFor}/items`, {
        method: "POST",
        body: JSON.stringify({ productIds: [productId] }),
      });
      loadCollections();
      loadCollectionProducts(pickingFor);
    } catch { toast.show("Failed to add product"); }
  };

  const removeFromCollection = async (collectionId: string, productId: string) => {
    try {
      await authFetch(`${API_BASE}/seller/collections/${collectionId}/items/${productId}`, { method: "DELETE" });
      loadCollections();
      loadCollectionProducts(collectionId);
    } catch { toast.show("Failed to remove product"); }
  };

  return (
    <>
      {toast.error && (
        <div style={{
          position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 10000,
          background: "#ef4444", color: "#fff", padding: "8px 20px", borderRadius: 8,
          fontSize: "0.85rem", fontWeight: 600, boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
        }}>
          {toast.error}
        </div>
      )}
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
        <div>
          <h1 className="page-header__title">Collections</h1>
          <p className="page-header__subtitle">Organize your products into groups for your storefront.</p>
        </div>
        <button type="button" className="btn" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? "Cancel" : "+ New Collection"}
        </button>
      </div>

      {/* Create Form */}
      {showCreate && (
        <div className="card" style={{ marginBottom: "var(--space-4)", padding: "var(--space-4)" }}>
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <div>
              <label htmlFor="col-name" style={{ fontSize: "0.82rem", fontWeight: 600 }}>Collection Name</label>
              <input
                id="col-name" type="text" className="form-input" value={newName}
                onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Summer Vibes"
              />
            </div>
            <div>
              <label htmlFor="col-desc" style={{ fontSize: "0.82rem", fontWeight: 600 }}>Description (optional)</label>
              <input
                id="col-desc" type="text" className="form-input" value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)} placeholder="A short description..."
              />
            </div>
            <button type="button" className="btn" onClick={createCollection} disabled={creating || !newName.trim()}>
              {creating ? "Creating..." : "Create Collection"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "var(--space-8)" }}><div className="spinner" /></div>
      ) : collections.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "var(--space-8)", color: "var(--color-text-muted)" }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "var(--space-3)" }}>📁</div>
          <h3>No collections yet</h3>
          <p style={{ fontSize: "0.85rem" }}>Create collections to organize your products on your storefront.</p>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          {collections.map((col) => (
            <div key={col.id} className="card" style={{ padding: "var(--space-4)" }}>
              {editingId === col.id ? (
                <div style={{ display: "grid", gap: "var(--space-2)" }}>
                  <input type="text" className="form-input" value={editName} onChange={(e) => setEditName(e.target.value)} />
                  <input type="text" className="form-input" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} placeholder="Description..." />
                  <div style={{ display: "flex", gap: "var(--space-2)" }}>
                    <button type="button" className="btn" onClick={() => updateCollection(col.id)}>Save</button>
                    <button type="button" className="btn" style={{ background: "#6b7280" }} onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ cursor: "pointer" }} onClick={() => toggleExpand(col.id)}>
                      <h3 style={{ margin: 0, fontSize: "1rem" }}>
                        {expandedId === col.id ? "▼" : "▶"} {col.name}
                      </h3>
                      <p style={{ margin: "2px 0 0", fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                        {col.item_count} product{col.item_count !== 1 ? "s" : ""}{col.description ? ` \u2022 ${col.description}` : ""}
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: "var(--space-2)", flexShrink: 0 }}>
                      <button type="button" className="btn" style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                        onClick={() => openPicker(col.id)}>+ Add Products</button>
                      <button type="button" className="btn" style={{ padding: "4px 10px", fontSize: "0.75rem", background: "#6b7280" }}
                        onClick={() => { setEditingId(col.id); setEditName(col.name); setEditDesc(col.description); }}>Edit</button>
                      <button type="button" className="btn" style={{ padding: "4px 10px", fontSize: "0.75rem", background: "#ef4444" }}
                        onClick={() => deleteCollection(col.id, col.name)}>Delete</button>
                    </div>
                  </div>

                  {/* Expanded products list */}
                  {expandedId === col.id && (
                    <div style={{ marginTop: "var(--space-3)", borderTop: "1px solid var(--color-border)", paddingTop: "var(--space-3)" }}>
                      {loadingProducts ? (
                        <div style={{ textAlign: "center", padding: "var(--space-3)" }}><div className="spinner" /></div>
                      ) : collectionProducts.length === 0 ? (
                        <p style={{ color: "var(--color-text-muted)", fontSize: "0.82rem", textAlign: "center" }}>No products in this collection yet.</p>
                      ) : (
                        <div style={{ display: "grid", gap: "var(--space-2)" }}>
                          {collectionProducts.map((p) => (
                            <div key={p.id} style={{
                              display: "flex", alignItems: "center", gap: "var(--space-3)",
                              padding: "var(--space-2)", borderRadius: 8, background: "rgba(0,0,0,0.02)",
                            }}>
                              <img
                                src={p.mockup_image_url_front || p.design_image_url || ""}
                                alt={p.name}
                                style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover", background: "#f3f4f6" }}
                              />
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{p.name}</div>
                                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                                  R{(Number(p.base_price) + Number(p.markup)).toFixed(2)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFromCollection(col.id, p.id)}
                                style={{
                                  background: "none", border: "none", cursor: "pointer",
                                  color: "#ef4444", fontSize: "0.75rem", fontWeight: 600,
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Product Picker Modal */}
      {pickingFor && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9999,
          display: "flex", alignItems: "center", justifyContent: "center",
        }} onClick={() => setPickingFor(null)}>
          <div
            style={{
              background: "#fff", borderRadius: 12, padding: "var(--space-5)",
              width: "90%", maxWidth: 500, maxHeight: "70vh", overflow: "auto",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginBottom: "var(--space-3)" }}>Add Products to Collection</h3>
            {allProducts.length === 0 ? (
              <p style={{ color: "var(--color-text-muted)" }}>No products found.</p>
            ) : (
              <div style={{ display: "grid", gap: "var(--space-2)" }}>
                {allProducts.map((p) => (
                  <div key={p.id} style={{
                    display: "flex", alignItems: "center", gap: "var(--space-3)",
                    padding: "var(--space-2)", borderRadius: 8, border: "1px solid var(--color-border)",
                  }}>
                    <img
                      src={p.mockup_image_url_front || p.design_image_url || ""}
                      alt={p.name}
                      style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover", background: "#f3f4f6" }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{p.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                        R{(Number(p.base_price) + Number(p.markup)).toFixed(2)} \u2022 {p.status}
                      </div>
                    </div>
                    <button
                      type="button" className="btn"
                      style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                      onClick={() => addToCollection(p.id)}
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" className="btn" style={{ marginTop: "var(--space-3)", width: "100%", background: "#6b7280" }}
              onClick={() => setPickingFor(null)}>
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
