import type { PublicStorefront } from "../types";

type PublicStorefrontSectionProps = {
  publicSellerId: string;
  publicStorefront: PublicStorefront | null;
  onPublicSellerIdChange: (value: string) => void;
  onLoadPublicStorefront: () => void;
};

export function PublicStorefrontSection({
  publicSellerId,
  publicStorefront,
  onPublicSellerIdChange,
  onLoadPublicStorefront
}: PublicStorefrontSectionProps) {
  return (
    <section className="card">
      <h2>Public Storefront Preview</h2>
      <label>Seller ID</label>
      <input value={publicSellerId} onChange={(event) => onPublicSellerIdChange(event.target.value)} placeholder="Enter seller ID" />
      <button type="button" onClick={onLoadPublicStorefront}>
        Load public storefront
      </button>
      {publicStorefront && (
        <div>
          <h3>{publicStorefront.settings.menu.title}</h3>
          <p>{publicStorefront.settings.banner.heading}</p>
          {publicStorefront.settings.banner.imageUrl && (
            <img src={publicStorefront.settings.banner.imageUrl} alt="Public store banner" style={{ width: "100%", borderRadius: 12, marginBottom: 8 }} />
          )}
          <div className="product-grid">
            {publicStorefront.products.length === 0 && <p>No published products yet.</p>}
            {publicStorefront.products.map((product) => (
              <article key={product.id} className="product-card">
                <h4>{product.name}</h4>
                {product.designImageUrl && <img src={product.designImageUrl} alt={product.name} style={{ width: "100%", borderRadius: 8 }} loading="lazy" decoding="async" />}
                <p>Price: R{product.salePrice.toFixed(2)}</p>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
