import { useDashboard } from "../../context/DashboardContext";

export function StorefrontPage() {
  const vm = useDashboard();

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Storefront Builder</h1>
        <p className="page-header__subtitle">
          Customize your online store. Buyers will see this at your store link.
        </p>
      </div>

      {/* Storefront Settings */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3>Store Settings</h3>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)", marginTop: "var(--space-4)" }}>
          <div>
            <label htmlFor="menu-label">Menu Label</label>
            <input
              id="menu-label"
              type="text"
              value={vm.menuLabel}
              onChange={(e) => vm.setMenuLabel(e.target.value)}
              placeholder="My Store"
            />
          </div>
          <div>
            <label htmlFor="banner-title">Banner Title</label>
            <input
              id="banner-title"
              type="text"
              value={vm.bannerTitle}
              onChange={(e) => vm.setBannerTitle(e.target.value)}
              placeholder="Welcome to our store!"
            />
          </div>
        </div>

        {/* Banner Image */}
        <div style={{ marginTop: "var(--space-4)" }}>
          <label>Banner Image</label>
          <div className="banner">
            <div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) vm.uploadBannerAsset(file);
                }}
              />
            </div>
            <div className="banner-preview">
              {vm.bannerImage ? (
                <img src={vm.bannerImage} alt="Banner preview" />
              ) : (
                <div className="placeholder" style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-text-muted)" }}>
                  No banner uploaded
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: "var(--space-6)", display: "flex", gap: "var(--space-2)" }}>
          <button type="button" onClick={vm.saveStorefrontSettings}>
            Save Settings
          </button>
          <button type="button" className="btn-outline" onClick={vm.loadPublicStorefront}>
            Preview Store
          </button>
        </div>
      </div>

      {/* Templates */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3>Templates</h3>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
          Save your current settings as a template, or apply a pre-built one.
        </p>

        <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "end", marginTop: "var(--space-4)" }}>
          <div style={{ flex: 1 }}>
            <label htmlFor="tpl-name">Template Name</label>
            <input
              id="tpl-name"
              type="text"
              value={vm.templateName}
              onChange={(e) => vm.setTemplateName(e.target.value)}
              placeholder="My Template"
            />
          </div>
          <button type="button" onClick={vm.saveTemplate}>
            Save as Template
          </button>
        </div>

        {/* Default templates */}
        {vm.defaultTemplates.length > 0 && (
          <div style={{ marginTop: "var(--space-4)" }}>
            <label>Pre-built Templates</label>
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              {vm.defaultTemplates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn-outline btn-sm"
                  onClick={() => vm.applyTemplate(t.id)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Saved templates */}
        {vm.storefrontTemplates.length > 0 && (
          <div style={{ marginTop: "var(--space-4)" }}>
            <label>Your Templates</label>
            <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
              {vm.storefrontTemplates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn-outline btn-sm"
                  onClick={() => vm.applyTemplate(t.id)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Public Storefront Preview */}
      {vm.publicStorefront && (
        <div className="card">
          <h3>Store Preview</h3>
          <div style={{ padding: "var(--space-4)", background: "var(--color-bg)", borderRadius: "var(--radius-md)", marginTop: "var(--space-3)" }}>
            <h4>{vm.publicStorefront.settings.banner.heading || "Your Store"}</h4>
            {vm.publicStorefront.settings.banner.imageUrl && (
              <img
                src={vm.publicStorefront.settings.banner.imageUrl}
                alt="Store banner"
                style={{ width: "100%", borderRadius: "var(--radius-md)", height: 160, objectFit: "cover", marginBottom: "var(--space-4)" }}
              />
            )}
            <div className="product-grid">
              {vm.publicStorefront.products.map((p) => (
                <div key={p.id} className="product-card" style={{ padding: "var(--space-3)" }}>
                  <div className="product-card__name">{p.name}</div>
                  <div className="product-card__price">R{p.salePrice.toFixed(2)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
