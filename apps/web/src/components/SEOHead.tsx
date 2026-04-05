import { useEffect } from "react";

interface SEOHeadProps {
  title: string;
  description?: string;
  image?: string | null;
  url?: string;
  type?: "website" | "product";
  price?: number;
  currency?: string;
  storeName?: string;
  canonicalUrl?: string;
  images?: string[];
  availability?: "InStock" | "OutOfStock" | "PreOrder";
}

function setMetaTag(property: string, content: string) {
  let el = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.querySelector(`meta[name="${property}"]`) as HTMLMetaElement | null;
  }
  if (!el) {
    el = document.createElement("meta");
    if (property.startsWith("og:") || property.startsWith("article:")) {
      el.setAttribute("property", property);
    } else {
      el.setAttribute("name", property);
    }
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setJsonLd(data: Record<string, unknown>) {
  const id = "seo-jsonld";
  let el = document.getElementById(id) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement("script");
    el.id = id;
    el.type = "application/ld+json";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export function SEOHead({ title, description, image, url, type = "website", price, currency = "ZAR", storeName, canonicalUrl, images, availability = "InStock" }: SEOHeadProps) {
  useEffect(() => {
    const fullTitle = storeName ? `${title} | ${storeName}` : `${title} | Zomieks`;
    document.title = fullTitle;

    setMetaTag("description", description || "Design and sell custom t-shirts with Zomieks print-on-demand platform.");
    setMetaTag("og:title", fullTitle);
    setMetaTag("og:description", description || "Design and sell custom t-shirts with Zomieks.");
    setMetaTag("og:type", type === "product" ? "product" : "website");
    setMetaTag("og:site_name", "Zomieks");
    if (url) setMetaTag("og:url", url);
    if (image) setMetaTag("og:image", image);

    // Canonical URL
    const canonical = canonicalUrl || url;
    if (canonical) {
      let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.rel = "canonical";
        document.head.appendChild(link);
      }
      link.href = canonical;
    }

    // Twitter card
    setMetaTag("twitter:card", image ? "summary_large_image" : "summary");
    setMetaTag("twitter:title", fullTitle);
    setMetaTag("twitter:description", description || "Design and sell custom t-shirts with Zomieks.");
    if (image) setMetaTag("twitter:image", image);

    // Product JSON-LD with expanded schema
    if (type === "product" && price) {
      const imageArray = images?.length ? images.filter(Boolean) : image ? [image] : [];
      setJsonLd({
        "@context": "https://schema.org",
        "@type": "Product",
        name: title,
        description: description || "",
        image: imageArray.length > 1 ? imageArray : imageArray[0] || undefined,
        brand: { "@type": "Brand", name: storeName || "Zomieks" },
        offers: {
          "@type": "Offer",
          price: price.toFixed(2),
          priceCurrency: currency,
          availability: `https://schema.org/${availability}`,
          seller: { "@type": "Organization", name: storeName || "Zomieks" },
          url: canonical || undefined,
        },
      });
    } else {
      // Clean up JSON-LD if switching away from product page
      const el = document.getElementById("seo-jsonld");
      if (el && type !== "product") el.remove();
    }

    return () => {
      // Cleanup JSON-LD and canonical on unmount
      const el = document.getElementById("seo-jsonld");
      if (el) el.remove();
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.remove();
    };
  }, [title, description, image, url, type, price, currency, storeName, canonicalUrl, images, availability]);

  return null;
}
