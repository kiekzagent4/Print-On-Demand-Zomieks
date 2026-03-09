type MarqueeTickerProps = {
  text: string;
  speed?: number;
  bgColor: string;
  textColor: string;
};

export function MarqueeTicker({ text, speed = 30, bgColor, textColor }: MarqueeTickerProps) {
  if (!text) return null;

  const duration = Math.max(10, 100 / speed * 10);
  const repeated = `${text}  ★  `.repeat(8);

  return (
    <div style={{
      background: bgColor,
      overflow: "hidden",
      whiteSpace: "nowrap",
      padding: "0.75rem 0",
      position: "relative",
    }}>
      <div style={{
        display: "inline-block",
        animation: `marquee-scroll ${duration}s linear infinite`,
        color: textColor,
        fontSize: "0.9rem",
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.15em",
      }}>
        {repeated}
      </div>
      <style>{`
        @keyframes marquee-scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
