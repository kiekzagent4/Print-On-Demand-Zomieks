import { useEffect, useRef } from "react";

type SeasonalParticlesProps = {
  type: "snow" | "confetti" | "leaves";
  density?: number;
};

const PARTICLE_CHARS: Record<string, string[]> = {
  snow: ["❄", "❅", "❆", "•"],
  confetti: ["●", "■", "▲", "★", "◆"],
  leaves: ["🍂", "🍁", "🍃", "🌿"],
};

const PARTICLE_COLORS: Record<string, string[]> = {
  snow: ["#fff", "#e0f2fe", "#bae6fd"],
  confetti: ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899"],
  leaves: ["#f97316", "#dc2626", "#ca8a04", "#16a34a"],
};

export function SeasonalParticles({ type, density = 30 }: SeasonalParticlesProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chars = PARTICLE_CHARS[type] || PARTICLE_CHARS.snow;
    const colors = PARTICLE_COLORS[type] || PARTICLE_COLORS.snow;
    const particles: HTMLSpanElement[] = [];
    const count = Math.min(density, 60);

    for (let i = 0; i < count; i++) {
      const span = document.createElement("span");
      const char = chars[Math.floor(Math.random() * chars.length)];
      span.textContent = char;
      span.style.cssText = `
        position: absolute;
        top: -20px;
        left: ${Math.random() * 100}%;
        font-size: ${Math.random() * 12 + 8}px;
        color: ${colors[Math.floor(Math.random() * colors.length)]};
        opacity: ${Math.random() * 0.6 + 0.3};
        pointer-events: none;
        animation: particle-fall-${i} ${Math.random() * 8 + 6}s linear infinite;
        animation-delay: ${Math.random() * 6}s;
      `;
      container.appendChild(span);
      particles.push(span);

      const style = document.createElement("style");
      const sway = Math.random() * 100 - 50;
      style.textContent = `
        @keyframes particle-fall-${i} {
          0% { transform: translateY(0) translateX(0) rotate(0deg); opacity: 0; }
          10% { opacity: ${Math.random() * 0.6 + 0.3}; }
          90% { opacity: ${Math.random() * 0.4 + 0.1}; }
          100% { transform: translateY(100vh) translateX(${sway}px) rotate(${Math.random() * 360}deg); opacity: 0; }
        }
      `;
      container.appendChild(style);
    }

    return () => {
      particles.forEach((p) => p.remove());
      // Clean up style elements
      container.querySelectorAll("style").forEach((s) => s.remove());
    };
  }, [type, density]);

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 999,
        overflow: "hidden",
      }}
    />
  );
}
