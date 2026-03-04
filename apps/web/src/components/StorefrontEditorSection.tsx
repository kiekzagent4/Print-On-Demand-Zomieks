type StorefrontEditorSectionProps = {
  menuLabel: string;
  bannerTitle: string;
  bannerImage: string | null;
  onMenuLabelChange: (value: string) => void;
  onBannerTitleChange: (value: string) => void;
  onSaveStorefront: () => void;
  onUploadBanner: (file: File) => Promise<void>;
};

export function StorefrontEditorSection({
  menuLabel,
  bannerTitle,
  bannerImage,
  onMenuLabelChange,
  onBannerTitleChange,
  onSaveStorefront,
  onUploadBanner
}: StorefrontEditorSectionProps) {
  return (
    <>
      <header className="card nav">
        <div>
          <label>Menu title</label>
          <input value={menuLabel} onChange={(event) => onMenuLabelChange(event.target.value)} />
        </div>
        <strong>{menuLabel}</strong>
        <button type="button" onClick={onSaveStorefront}>
          Save storefront
        </button>
      </header>

      <section className="card banner">
        <div className="banner-controls">
          <label>Banner heading</label>
          <input value={bannerTitle} onChange={(event) => onBannerTitleChange(event.target.value)} />
          <label>Banner image upload</label>
          <input
            type="file"
            accept="image/*"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              await onUploadBanner(file);
            }}
          />
        </div>
        <div className="banner-preview">
          {bannerImage ? <img src={bannerImage} alt="Store banner" /> : <div className="placeholder" />}
          <h1>{bannerTitle}</h1>
        </div>
      </section>
    </>
  );
}
