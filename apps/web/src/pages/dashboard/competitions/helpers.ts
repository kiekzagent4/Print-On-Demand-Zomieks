import type { AuthUser } from "../../../context/AuthContext";
import { authFetch } from "../../../lib/api";

/* ------------------------------------------------------------------ */
/*  Shared keyframe styles (injected once)                             */
/* ------------------------------------------------------------------ */

export const SHARED_KEYFRAMES = `
  @keyframes gradientShift {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes sparkle {
    0%, 100% { opacity: 0; transform: scale(0.5) rotate(0deg); }
    50% { opacity: 1; transform: scale(1) rotate(180deg); }
  }
  @keyframes pulseGlow {
    0%, 100% { text-shadow: 0 0 20px rgba(255,215,0,0.5); }
    50% { text-shadow: 0 0 40px rgba(255,215,0,0.9), 0 0 80px rgba(255,215,0,0.4); }
  }
  @keyframes floatUp {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-10px); }
  }
  @keyframes shimmer {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
  @keyframes pulseGreen {
    0%, 100% { box-shadow: 0 0 10px rgba(16,185,129,0.4); }
    50% { box-shadow: 0 0 30px rgba(16,185,129,0.8), 0 0 60px rgba(16,185,129,0.3); }
  }
  @keyframes pulseRed {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.7; }
  }
  @keyframes pulseOrange {
    0%, 100% { box-shadow: 0 0 10px rgba(249,115,22,0.3); }
    50% { box-shadow: 0 0 20px rgba(249,115,22,0.6); }
  }
  @keyframes marquee {
    0% { transform: translateX(100%); }
    100% { transform: translateX(-100%); }
  }
`;

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

export function pastelColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 70%, 80%)`;
}

export function initials(name: string): string {
  if (!name || !name.trim()) return "?";
  return name
    .trim()
    .split(" ")
    .filter((w) => w.length > 0)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

/** Anonymize a name — show only first 3 letters + ellipsis */
export function anonymizeName(name: string): string {
  if (!name || name.trim().length <= 3) return name ? name.trim() : "???";
  return name.trim().slice(0, 3) + "...";
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Build auth + JSON headers, reactive to current token */
export function buildHeaders(user: AuthUser | null): Record<string, string> {
  const token = localStorage.getItem("zomieks_token");
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  if (user) { /* keep reactivity to user changes */ }
  return h;
}

/* ------------------------------------------------------------------ */
/*  Confetti (Feature 3) — with cleanup support                        */
/* ------------------------------------------------------------------ */

export function launchConfetti(): (() => void) {
  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "99999";
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    document.body.removeChild(canvas);
    return () => {};
  }

  let cancelled = false;
  const COLORS = ["#FFD700", "#7c3aed", "#10b981", "#3b82f6", "#ec4899"];
  type Particle = {
    x: number; y: number; vx: number; vy: number;
    w: number; h: number; color: string;
    rotation: number; rotSpeed: number; opacity: number;
  };

  const particles: Particle[] = Array.from({ length: 200 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * -canvas.height,
    vx: (Math.random() - 0.5) * 6,
    vy: Math.random() * 4 + 2,
    w: Math.random() * 8 + 4,
    h: Math.random() * 6 + 2,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.2,
    opacity: 1,
  }));

  const start = performance.now();
  const DURATION = 3500;

  function cleanup() {
    cancelled = true;
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }

  function frame(now: number) {
    if (cancelled) return;
    const elapsed = now - start;
    if (elapsed > DURATION) {
      cleanup();
      return;
    }
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    const fade = elapsed > 2500 ? 1 - (elapsed - 2500) / 1000 : 1;

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05;
      p.rotation += p.rotSpeed;
      p.opacity = fade;

      ctx!.save();
      ctx!.translate(p.x, p.y);
      ctx!.rotate(p.rotation);
      ctx!.globalAlpha = p.opacity;
      ctx!.fillStyle = p.color;
      ctx!.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx!.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return cleanup;
}
