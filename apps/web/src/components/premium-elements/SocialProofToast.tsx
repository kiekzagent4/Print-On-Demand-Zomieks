import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

type SocialProofToastProps = {
  enabled: boolean;
  interval?: number;
  primaryColor: string;
  productNames?: string[];
};

const NAMES = ["Thabo", "Naledi", "Sipho", "Amara", "Lerato", "Kagiso", "Zinhle", "Bongani", "Nomsa", "Thandeka"];
const CITIES = ["Johannesburg", "Cape Town", "Durban", "Pretoria", "Bloemfontein", "Port Elizabeth"];

export function SocialProofToast({ enabled, interval = 8000, primaryColor, productNames = [] }: SocialProofToastProps) {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");

  const generateMessage = useCallback(() => {
    const name = NAMES[Math.floor(Math.random() * NAMES.length)];
    const city = CITIES[Math.floor(Math.random() * CITIES.length)];
    const time = Math.floor(Math.random() * 15) + 1;
    const product = productNames.length > 0
      ? productNames[Math.floor(Math.random() * productNames.length)]
      : "a product";
    return `${name} from ${city} purchased ${product} ${time} min ago`;
  }, [productNames]);

  useEffect(() => {
    if (!enabled) return;

    const show = () => {
      setMessage(generateMessage());
      setVisible(true);
      setTimeout(() => setVisible(false), 4000);
    };

    // First toast after short delay
    const initial = setTimeout(show, 3000);
    const timer = setInterval(show, interval);

    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [enabled, interval, generateMessage]);

  if (!enabled) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, x: -100, y: 20 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: -100 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          style={{
            position: "fixed",
            bottom: 24,
            left: 24,
            background: "#fff",
            borderRadius: 12,
            padding: "0.75rem 1.25rem",
            boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
            border: `2px solid ${primaryColor}20`,
            zIndex: 1000,
            maxWidth: 320,
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          <div style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            background: `${primaryColor}15`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.1rem",
            flexShrink: 0,
          }}>
            🛒
          </div>
          <div>
            <div style={{ fontSize: "0.8rem", color: "#374151", fontWeight: 500, lineHeight: 1.4 }}>
              {message}
            </div>
            <div style={{ fontSize: "0.7rem", color: primaryColor, fontWeight: 600, marginTop: "0.15rem" }}>
              Verified Purchase
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
