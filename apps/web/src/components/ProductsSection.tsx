import type { Product, ProductInsight } from "../types";

type MockupPreviewComponent = React.ComponentType<{
  designImageUrl: string | null;
  tshirtColor?: string;
  width?: number;
}>;

type ProductsSectionProps = {
  sessionId: string;
  sessionRole: string;
  planCode: string;
  listingLimit: number;
  products: Product[];
  productInsights: Record<string, ProductInsight>;
  loadingProducts: boolean;
  errorMessage: string;
  totalPotentialProfit: number;
  onAddProduct: () => void;
  onUpdateProductMarkup: (id: string, markup: number) => void;
  onCheckoutProduct: (productId: string) => void;
  onSaveProduct: (product: Product) => void;
  onRemoveProduct: (id: string) => void;
  /** Optional mockup preview component injected from the design-tool package. */
  MockupPreview?: MockupPreviewComponent;
};

export function ProductsSection({
  sessionId,
  sessionRole,
  planCode,
  listingLimit,
  products,
  productInsights,
  loadingProducts,
  errorMessage,
  totalPotentialProfit,
  onAddProduct,
  onUpdateProductMarkup,
  onCheckoutProduct,
  onSaveProduct,
  onRemoveProduct,
  MockupPreview,
}: ProductsSectionProps) {
  return (
    <section className="card products">
      <h2>My Products</h2>
      <p>Editable products with markup and estimated seller payout after platform fee on markup.</p>
      <p>
        Signed in as: {sessionId} ({sessionRole})
      </p>
      <p>
        Plan: {planCode} | Listing usage: {products.length}/{listingLimit}
      </p>
      {errorMessage && <p>{errorMessage}</p>}
      <button
        type="button"
        onClick={onAddProduct}
        style={{
          background: "#4f46e5",
          color: "#fff",
          border: "none",
          borderRadius: 10,
          padding: "10px 20px",
          cursor: "pointer",
          fontWeight: 700,
          fontSize: "0.9rem",
          marginBottom: 12,
        }}
      >
        + Create New Design
      </button>
      <div className="product-grid">
        {loadingProducts && <p>Loading products...</p>}
        {products.map((product) => {
          const salePrice = product.basePrice + product.markup;
          const sellerShare = product.markup * 0.85;
          return (
            <article key={product.id} className="product-card">
              {/* Mockup thumbnail */}
              {MockupPreview && (
                <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
                  <MockupPreview
                    designImageUrl={product.designImageUrl}
                    tshirtColor={product.tshirtColor || "#FFFFFF"}
                    width={160}
                  />
                </div>
              )}
              {!MockupPreview && product.designImageUrl && (
                <img
                  src={product.designImageUrl}
                  alt={product.name}
                  style={{ width: "100%", borderRadius: 8, marginBottom: 8 }}
                />
              )}
              <h3>{product.name}</h3>
              <p>Base: R{product.basePrice.toFixed(2)}</p>
              <label>Markup (R)</label>
              <input
                type="number"
                min={0}
                value={product.markup}
                onChange={(event) => onUpdateProductMarkup(product.id, Number(event.target.value))}
              />
              <p>Sale price: R{salePrice.toFixed(2)}</p>
              <p>Est. seller payout: R{sellerShare.toFixed(2)}</p>
              <p>Orders: {productInsights[product.id]?.order_count || 0}</p>
              <p>Gross sales: R{Number(productInsights[product.id]?.gross_sales || 0).toFixed(2)}</p>
              <p>Earnings: R{Number(productInsights[product.id]?.seller_earnings || 0).toFixed(2)}</p>
              <p>
                Reviews: {productInsights[product.id]?.review_count || 0} | Avg rating: {Number(productInsights[product.id]?.avg_rating || 0).toFixed(1)}
              </p>
              <div className="actions">
                <button type="button" onClick={() => onCheckoutProduct(product.id)}>
                  Checkout
                </button>
                <button type="button" onClick={() => onSaveProduct(product)}>
                  Save
                </button>
                <button type="button" onClick={() => onRemoveProduct(product.id)}>
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <strong>Potential combined markup: R{totalPotentialProfit.toFixed(2)}</strong>
    </section>
  );
}
