import { motion } from "framer-motion";
import type { ReactNode } from "react";

type ScrollAnimationWrapperProps = {
  animation?: "fadeUp" | "scaleIn" | "slideIn";
  delay?: number;
  children: ReactNode;
};

const variants = {
  fadeUp: {
    hidden: { opacity: 0, y: 40 },
    visible: { opacity: 1, y: 0 },
  },
  scaleIn: {
    hidden: { opacity: 0, scale: 0.85 },
    visible: { opacity: 1, scale: 1 },
  },
  slideIn: {
    hidden: { opacity: 0, x: -40 },
    visible: { opacity: 1, x: 0 },
  },
};

export function ScrollAnimationWrapper({
  animation = "fadeUp",
  delay = 0,
  children,
}: ScrollAnimationWrapperProps) {
  const v = variants[animation] || variants.fadeUp;

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-50px" }}
      variants={v}
      transition={{
        duration: 0.6,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
