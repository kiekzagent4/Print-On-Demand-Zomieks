import { useMemo } from "react";
import { motion } from "framer-motion";
import type { NavigateFunction } from "react-router-dom";
import type { Winner } from "./types";
import { pastelColor, initials, formatDate, anonymizeName } from "./helpers";

export function WinnerSpotlight({
  winners,
  navigate,
}: {
  winners: Winner[];
  navigate: NavigateFunction;
}) {
  const grouped = useMemo(() => {
    const map = new Map<string, { title: string; date: string; winners: Winner[] }>();
    for (const w of winners) {
      const key = w.competition_id;
      if (!map.has(key)) {
        map.set(key, { title: w.competition_title, date: w.competition_end_date, winners: [] });
      }
      map.get(key)!.winners.push(w);
    }
    for (const group of map.values()) {
      group.winners.sort((a, b) => a.place - b.place);
    }
    return Array.from(map.values());
  }, [winners]);

  const borderColors: Record<number, string> = { 1: "#FFD700", 2: "#C0C0C0", 3: "#CD7F32" };
  const placeLabels: Record<number, string> = { 1: "1st Place", 2: "2nd Place", 3: "3rd Place" };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.7 }}
      style={{ margin: "40px 0", padding: "0 20px", maxWidth: 1100, marginLeft: "auto", marginRight: "auto" }}
    >
      <h2
        style={{
          fontSize: "clamp(22px, 4vw, 28px)",
          fontWeight: 800,
          textAlign: "center",
          margin: "0 0 32px",
          background: "linear-gradient(90deg, #7c3aed, #FFD700)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >
        Previous Winners
      </h2>

      {grouped.map((group, gIdx) => (
        <div key={gIdx} style={{ marginBottom: 48 }}>
          <div style={{ textAlign: "center", marginBottom: 20 }}>
            <h3 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700, color: "#1f2937" }}>
              {group.title}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: "#6b7280" }}>
              Ended {formatDate(group.date)}
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 20,
            }}
          >
            {group.winners.map((w) => (
              <motion.div
                key={`${w.competition_id}-${w.place}`}
                whileHover={{ y: -6 }}
                style={{
                  background: "#fff",
                  borderRadius: 16,
                  padding: 28,
                  border: `3px solid ${borderColors[w.place] ?? "#e5e7eb"}`,
                  boxShadow: w.place === 1 ? "0 8px 32px rgba(255,215,0,0.2)" : "0 4px 16px rgba(0,0,0,0.06)",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: borderColors[w.place] ?? "#6b7280",
                    marginBottom: 8,
                  }}
                >
                  {placeLabels[w.place] ?? `#${w.place}`}
                </div>

                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: "50%",
                    background: pastelColor(w.name),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#374151",
                    margin: "0 auto 12px",
                  }}
                >
                  {initials(w.name)}
                </div>

                <div style={{ fontSize: 18, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
                  {anonymizeName(w.name)}
                </div>

                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    background: "linear-gradient(90deg, #FFD700, #f59e0b)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    marginBottom: 8,
                  }}
                >
                  R{w.prize_amount?.toLocaleString()}
                </div>

                {w.quote && (
                  <p style={{ margin: "0 0 16px", fontSize: 13, color: "#6b7280", fontStyle: "italic" }}>
                    "{w.quote}"
                  </p>
                )}

                {w.place === 1 && (
                  <>
                    {w.store_thumbnail && (
                      <img
                        src={w.store_thumbnail}
                        alt={`${w.name}'s store`}
                        style={{
                          width: "100%",
                          height: 140,
                          objectFit: "cover",
                          borderRadius: 10,
                          marginBottom: 12,
                        }}
                      />
                    )}

                    {w.featuredProducts && w.featuredProducts.length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          justifyContent: "center",
                          marginBottom: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        {w.featuredProducts.slice(0, 3).map((p) => (
                          <img
                            key={p.id}
                            src={p.thumbnail_url}
                            alt={p.title}
                            title={p.title}
                            style={{
                              width: 64,
                              height: 64,
                              objectFit: "cover",
                              borderRadius: 8,
                              border: "2px solid #FFD700",
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {w.store_slug && (
                      <button
                        onClick={() => navigate(`/store/${w.store_slug}`)}
                        style={{
                          background: "linear-gradient(135deg, #FFD700, #f59e0b)",
                          color: "#78350f",
                          border: "none",
                          borderRadius: 10,
                          padding: "10px 24px",
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Visit Store
                      </button>
                    )}
                  </>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      ))}
    </motion.div>
  );
}
