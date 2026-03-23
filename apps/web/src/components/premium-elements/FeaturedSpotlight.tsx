import { motion } from "framer-motion";

type SpotlightProduct = {
  id: string;
  name: string;
  salePrice: number;
  designImageUrl: string | null;
  mockupImageUrlFront: string | null;
  tshirtColor: string;
  previewColor: string;
};

type FeaturedSpotlightProps = {
  product: SpotlightProduct;
  primaryColor: string;
  secondaryColor?: string;
  onBuyClick?: () => void;
};

export function FeaturedSpotlight({ product, primaryColor, secondaryColor, onBuyClick }: FeaturedSpotlightProps) {
  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "3rem",
      padding: "3rem 2rem",
      flexWrap: "wrap",
    }}>
      {/* Product mockup */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{
          width: 320,
          height: 320,
          borderRadius: 24,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(255,255,255,0.1)",
          backdropFilter: "blur(12px)",
          border: "1px solid rgba(255,255,255,0.15)",
        }}
      >
        {product.mockupImageUrlFront ? (
          <img src={product.mockupImageUrlFront} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "contain" }} loading="lazy" decoding="async" />
        ) : product.designImageUrl ? (
          <img src={product.designImageUrl} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "contain" }} loading="lazy" decoding="async" />
        ) : (
          <span style={{ fontSize: "5rem" }}>👕</span>
        )}
      </motion.div>

      {/* Product info */}
      <motion.div
        initial={{ opacity: 0, x: 30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        style={{ maxWidth: 400 }}
      >
        <div style={{
          fontSize: "0.8rem",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.15em",
          color: secondaryColor || primaryColor,
          marginBottom: "0.5rem",
        }}>
          Featured Product
        </div>
        <h2 style={{
          fontSize: "2.5rem",
          fontWeight: 800,
          color: "#fff",
          margin: "0 0 1rem",
          lineHeight: 1.1,
        }}>
          {product.name}
        </h2>
        <div style={{
          fontSize: "2rem",
          fontWeight: 800,
          color: secondaryColor || primaryColor,
          marginBottom: "1.5rem",
        }}>
          R{product.salePrice.toFixed(2)}
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onBuyClick}
          style={{
            background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor || primaryColor})`,
            color: "#fff",
            border: "none",
            borderRadius: 30,
            padding: "1rem 2.5rem",
            fontSize: "1.1rem",
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: `0 8px 24px ${primaryColor}40`,
          }}
        >
          Buy Now
        </motion.button>
      </motion.div>
    </div>
  );
}
