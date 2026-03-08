import { useState, useEffect } from "react";

type CountdownTimerProps = {
  endDate: string;
  label?: string;
  primaryColor: string;
  secondaryColor?: string;
};

function getTimeLeft(endDate: string) {
  const diff = new Date(endDate).getTime() - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    expired: false,
  };
}

export function CountdownTimer({ endDate, label = "Sale ends in", primaryColor, secondaryColor }: CountdownTimerProps) {
  const [time, setTime] = useState(getTimeLeft(endDate));

  useEffect(() => {
    const timer = setInterval(() => setTime(getTimeLeft(endDate)), 1000);
    return () => clearInterval(timer);
  }, [endDate]);

  if (time.expired) {
    return (
      <div style={{ textAlign: "center", padding: "1rem", color: "#ef4444", fontWeight: 700, fontSize: "1.1rem" }}>
        Sale has ended!
      </div>
    );
  }

  const units = [
    { value: time.days, label: "Days" },
    { value: time.hours, label: "Hours" },
    { value: time.minutes, label: "Mins" },
    { value: time.seconds, label: "Secs" },
  ];

  return (
    <div style={{ textAlign: "center", padding: "1.5rem 1rem" }}>
      <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "rgba(255,255,255,0.9)", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>
        {label}
      </div>
      <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
        {units.map((u) => (
          <div key={u.label} style={{
            background: "rgba(255,255,255,0.15)",
            backdropFilter: "blur(8px)",
            borderRadius: 12,
            padding: "0.75rem 1rem",
            minWidth: 64,
          }}>
            <div style={{
              fontSize: "1.75rem",
              fontWeight: 800,
              color: "#fff",
              lineHeight: 1,
              background: secondaryColor ? `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` : undefined,
              WebkitBackgroundClip: secondaryColor ? "text" : undefined,
              WebkitTextFillColor: secondaryColor ? "transparent" : undefined,
            }}>
              {String(u.value).padStart(2, "0")}
            </div>
            <div style={{ fontSize: "0.65rem", color: "rgba(255,255,255,0.7)", marginTop: "0.25rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {u.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
