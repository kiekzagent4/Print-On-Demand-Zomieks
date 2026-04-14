/* ------------------------------------------------------------------ *
 *  Shared style tokens for the onboarding wizard.                     *
 *                                                                     *
 *  Each step used to ship its own copy of the card wrapper, button    *
 *  gradients, title typography, and input borders — with just enough  *
 *  drift between copies to make the wizard feel inconsistent (one     *
 *  step had a 2px active border, the next had 3px; primary CTAs       *
 *  varied between #7b2cbf→#6366f1 and #7c3aed→#a855f7). Centralising  *
 *  in one file makes the whole flow feel premium and cohesive, and    *
 *  means future tweaks land everywhere at once.                       *
 *                                                                     *
 *  Rules of engagement:                                               *
 *    • cards: 16px radius, 1px rgba(15,23,42,0.06) border             *
 *    • step title: 1.5rem 800, step subtitle: 0.9rem #6b7280          *
 *    • primary button: purple gradient, secondary: light grey         *
 *    • consistent 16px / 20px / 24px rhythm                            *
 * ------------------------------------------------------------------ */

import type { CSSProperties } from "react";

/* ---- Palette ---- */
export const ONB_PURPLE = "#7c3aed";
export const ONB_PURPLE_SOFT = "#a855f7";
export const ONB_GRADIENT = "linear-gradient(135deg, #7c3aed, #a855f7)";

/* ---- Card wrapper (use around the main step content) ---- */
export const cardStyle: CSSProperties = {
  background: "#fff",
  borderRadius: 16,
  padding: 28,
  border: "1px solid rgba(15,23,42,0.06)",
  boxShadow: "0 4px 24px rgba(15,23,42,0.04)",
};

/* A compact card for sub-blocks inside a step (pricing card,
 * preview card, etc.). */
export const subCardStyle: CSSProperties = {
  background: "#fff",
  borderRadius: 12,
  padding: 16,
  border: "1px solid rgba(15,23,42,0.06)",
};

/* ---- Typography ---- */
export const stepTitle: CSSProperties = {
  margin: "0 0 6px",
  fontSize: "1.5rem",
  fontWeight: 800,
  color: "#111827",
  letterSpacing: "-0.01em",
  lineHeight: 1.2,
};

export const stepSubtitle: CSSProperties = {
  margin: "0 0 24px",
  color: "#6b7280",
  fontSize: "0.9rem",
  lineHeight: 1.5,
};

/* ---- Buttons ---- */
export const primaryBtn = (disabled?: boolean): CSSProperties => ({
  flex: 1,
  padding: "12px 18px",
  borderRadius: 12,
  border: "none",
  background: disabled ? "#cbd5e1" : ONB_GRADIENT,
  color: "#fff",
  fontWeight: 700,
  fontSize: "0.92rem",
  cursor: disabled ? "not-allowed" : "pointer",
  transition: "transform 0.15s ease, box-shadow 0.15s ease",
  boxShadow: disabled ? "none" : "0 6px 18px rgba(124,58,237,0.28)",
});

export const secondaryBtn: CSSProperties = {
  padding: "12px 20px",
  borderRadius: 12,
  border: "1px solid rgba(15,23,42,0.08)",
  background: "#f3f4f6",
  color: "#4b5563",
  fontSize: "0.88rem",
  fontWeight: 600,
  cursor: "pointer",
  transition: "background 0.15s ease",
};

/* ---- Form inputs ---- */
export const inputStyle: CSSProperties = {
  width: "100%",
  padding: "11px 14px",
  borderRadius: 10,
  border: "1px solid #d1d5db",
  fontSize: "0.92rem",
  outline: "none",
  boxSizing: "border-box",
  transition: "border-color 0.15s ease, box-shadow 0.15s ease",
};
