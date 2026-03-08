import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

type ParallaxHeroProps = {
  imageUrl?: string | null;
  speed?: number;
  children: ReactNode;
};

export function ParallaxHero({ imageUrl, speed = 0.4, children }: ParallaxHeroProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      if (!ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const scrolled = -rect.top * speed;
      setOffset(scrolled);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [speed]);

  return (
    <div
      ref={ref}
      style={{
        position: "relative",
        overflow: "hidden",
      }}
    >
      {imageUrl && (
        <div
          style={{
            position: "absolute",
            inset: "-20%",
            backgroundImage: `url(${imageUrl})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            transform: `translateY(${offset}px)`,
            willChange: "transform",
          }}
        />
      )}
      <div style={{ position: "relative", zIndex: 1 }}>
        {children}
      </div>
    </div>
  );
}
