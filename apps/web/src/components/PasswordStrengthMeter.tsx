import { checkPasswordStrength, type StrengthResult } from "../lib/passwordStrength";

interface Props {
  password: string;
}

export function PasswordStrengthMeter({ password }: Props) {
  const result: StrengthResult = checkPasswordStrength(password);

  if (!password) return null;

  return (
    <div style={{ marginTop: 6, marginBottom: 4 }}>
      {/* Meter bar */}
      <div style={{
        display: "flex",
        gap: 3,
        marginBottom: 4,
      }}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              background: i < result.score ? result.color : "rgba(0,0,0,0.06)",
              transition: "background 0.3s ease",
            }}
          />
        ))}
      </div>
      {/* Label + feedback */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{
          fontSize: "0.75rem",
          fontWeight: 600,
          color: result.color,
          transition: "color 0.3s ease",
        }}>
          {result.label}
        </span>
        {result.feedback.length > 0 && (
          <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
            {result.feedback[0]}
          </span>
        )}
      </div>
    </div>
  );
}
