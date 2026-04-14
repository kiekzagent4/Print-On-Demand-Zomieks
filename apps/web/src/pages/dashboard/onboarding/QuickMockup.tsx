import type { StarterColor, StarterTemplate } from "./quickDesignData";

type Props = {
  color: StarterColor;
  template: StarterTemplate["id"];
  line1: string;
  line2?: string;
};

/**
 * Lightweight SVG t-shirt mockup for the onboarding fast-start step.
 *
 * Deliberately NOT using the design-tool canvas engine — that's ~1 MB of
 * code, would dwarf the wizard bundle, and is overkill for "show me what
 * my shirt looks like with one of four templates on it". The full editor
 * stays one click away as the "Open advanced editor" CTA.
 */
export function QuickMockup({ color, template, line1, line2 }: Props) {
  const ink = color.dark ? "#FFFFFF" : "#0F172A";
  const accent = color.dark ? "rgba(255,255,255,0.15)" : "rgba(15,23,42,0.08)";

  // Same shirt silhouette used in HowItWorksSection (kept consistent so a
  // returning visitor recognises the shape).
  const shirtPath =
    "M60,50 L100,30 L120,45 Q150,60 180,45 L200,30 L240,50 L270,90 L230,110 L220,80 L220,290 L80,290 L80,80 L70,110 L30,90 Z";

  return (
    <svg
      viewBox="0 0 300 320"
      width="100%"
      height="100%"
      style={{
        maxWidth: 320,
        display: "block",
        filter: "drop-shadow(0 18px 36px rgba(0,0,0,0.12))",
      }}
      role="img"
      aria-label={`Mockup of a ${color.name.toLowerCase()} t-shirt`}
    >
      {/* Garment */}
      <path d={shirtPath} fill={color.hex} stroke={accent} strokeWidth={2} />

      {/* Print area indicator (only visible while empty so users know
          where their design will land). */}
      {!line1 && (
        <rect
          x="100"
          y="100"
          width="100"
          height="120"
          rx="6"
          fill="none"
          stroke={ink}
          strokeOpacity="0.18"
          strokeWidth="1.5"
          strokeDasharray="6 5"
        />
      )}

      {/* Design overlay — content depends on template */}
      {template === "monogram" && line1 && (
        <>
          <circle cx="150" cy="160" r="48" fill="none" stroke={ink} strokeWidth="3" />
          <text
            x="150"
            y="160"
            textAnchor="middle"
            dominantBaseline="central"
            fill={ink}
            fontFamily="'Inter', system-ui, sans-serif"
            fontWeight={800}
            fontSize="48"
          >
            {line1.slice(0, 1).toUpperCase()}
          </text>
        </>
      )}

      {template === "big-logo" && line1 && (
        <text
          x="150"
          y="160"
          textAnchor="middle"
          dominantBaseline="central"
          fill={ink}
          fontFamily="'Inter', system-ui, sans-serif"
          fontWeight={800}
          fontSize={Math.min(28, Math.max(14, 240 / Math.max(line1.length, 4)))}
          letterSpacing="2"
        >
          {line1.toUpperCase()}
        </text>
      )}

      {template === "quote" && (line1 || line2) && (
        <>
          {line1 && (
            <text
              x="150"
              y="148"
              textAnchor="middle"
              fill={ink}
              fontFamily="'Inter', system-ui, sans-serif"
              fontWeight={800}
              fontSize={Math.min(30, Math.max(16, 240 / Math.max(line1.length, 3)))}
              letterSpacing="2"
            >
              {line1.toUpperCase()}
            </text>
          )}
          {line2 && (
            <text
              x="150"
              y="180"
              textAnchor="middle"
              fill={ink}
              fontFamily="'Inter', system-ui, sans-serif"
              fontWeight={800}
              fontSize={Math.min(30, Math.max(16, 240 / Math.max(line2.length, 3)))}
              letterSpacing="2"
            >
              {line2.toUpperCase()}
            </text>
          )}
        </>
      )}

      {template === "custom" && line1 && (
        <text
          x="150"
          y="160"
          textAnchor="middle"
          dominantBaseline="central"
          fill={ink}
          fontFamily="'Inter', system-ui, sans-serif"
          fontWeight={700}
          fontSize={Math.min(26, Math.max(14, 220 / Math.max(line1.length, 3)))}
        >
          {line1}
        </text>
      )}
    </svg>
  );
}
