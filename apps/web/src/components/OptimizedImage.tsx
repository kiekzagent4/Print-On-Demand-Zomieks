import { memo, useMemo, useState, type CSSProperties } from "react";

interface OptimizedImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  style?: CSSProperties;
  className?: string;
  sizes?: string;
  priority?: boolean;
}

/**
 * Optimized image component with:
 * - Lazy loading by default
 * - Blur-up placeholder effect
 * - Responsive srcset when using Cloudflare Image Resizing
 * - Explicit dimensions for CLS prevention
 */
export const OptimizedImage = memo(function OptimizedImage({
  src,
  alt,
  width,
  height,
  style,
  className,
  sizes = "(max-width: 640px) 400px, (max-width: 1024px) 800px, (max-width: 1440px) 1600px, 2400px",
  priority = false,
}: OptimizedImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  // Cloudflare Image Resizing is a paid feature (Pro+ plan). Only emit
  // /cdn-cgi/image/ srcSet URLs when explicitly enabled via build flag,
  // otherwise those URLs 404 and every image shows "Image unavailable".
  const imageResizingEnabled = import.meta.env.VITE_CF_IMAGE_RESIZING === "true";
  const isResizable = imageResizingEnabled && (src.startsWith("/") || src.includes("r2.dev") || src.includes("zomieks"));

  // Item 7: Adaptive quality by network speed
  const quality = useMemo(() => {
    const conn = (navigator as any).connection;
    if (!conn) return 92;
    switch (conn.effectiveType) {
      case "slow-2g": case "2g": return 65;
      case "3g": return 80;
      default: return 92;
    }
  }, []);

  const srcSet = useMemo(() => {
    if (!isResizable) return undefined;
    const widths = [400, 800, 1200, 1600, 2000, 2400, 3200];
    return widths
      .map((w) => {
        const resizedUrl = `/cdn-cgi/image/width=${w},format=auto,quality=${quality}/${src}`;
        return `${resizedUrl} ${w}w`;
      })
      .join(", ");
  }, [src, isResizable, quality]);

  if (error) {
    return (
      <div
        style={{
          width: width || "100%",
          height: height || "auto",
          background: "#f3f4f6",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 8,
          color: "#9ca3af",
          fontSize: "0.85rem",
          ...style,
        }}
        className={className}
      >
        Image unavailable
      </div>
    );
  }

  return (
    <div
      style={{
        position: "relative",
        width: width || "100%",
        height: height || "auto",
        overflow: "hidden",
        ...style,
      }}
      className={className}
    >
      {/* Blur placeholder */}
      {!loaded && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 50%, #f1f5f9 100%)",
            backgroundSize: "200% 100%",
            animation: "shimmer 1.5s ease-in-out infinite",
          }}
        />
      )}
      <img
        src={src}
        srcSet={srcSet}
        sizes={isResizable ? sizes : undefined}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          opacity: loaded ? 1 : 0,
          transition: "opacity 0.3s ease",
        }}
      />
      <style>{`@keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }`}</style>
    </div>
  );
});
