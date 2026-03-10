import { Link } from "react-router-dom";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { API_BASE } from "../lib/api";
import { CompetitionModal } from "../components/CompetitionModal";

/* ------------------------------------------------------------------ */
/*  Animation variants                                                 */
/* ------------------------------------------------------------------ */
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 40 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } },
};
const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.6 } },
};
const stagger: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};
const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */
const HERO_CATEGORIES = [
  { icon: "👕", label: "T-Shirt Design", gradient: "linear-gradient(135deg,#667eea,#764ba2)" },
  { icon: "🏪", label: "Store Builder", gradient: "linear-gradient(135deg,#f093fb,#f5576c)" },
  { icon: "🎨", label: "Brand Kit", gradient: "linear-gradient(135deg,#4facfe,#00f2fe)" },
  { icon: "📊", label: "Analytics", gradient: "linear-gradient(135deg,#43e97b,#38f9d7)" },
  { icon: "🚀", label: "Launch", gradient: "linear-gradient(135deg,#fa709a,#fee140)" },
  { icon: "💳", label: "Payments", gradient: "linear-gradient(135deg,#a18cd1,#fbc2eb)" },
];

const FEATURES = [
  {
    icon: "🎨",
    title: "Canvas Design Studio",
    text: "Powerful drag-and-drop editor. Add text, images, clipart — see your design on a real t-shirt in real time.",
    color: "#7c3aed",
    bg: "linear-gradient(135deg,#ede9fe,#ddd6fe)",
  },
  {
    icon: "🌐",
    title: "Website Builder",
    text: "10 pro templates, 15 Google Fonts, custom colors, 4 menu & footer styles. Your store looks incredible on every device.",
    color: "#2563eb",
    bg: "linear-gradient(135deg,#dbeafe,#bfdbfe)",
  },
  {
    icon: "📦",
    title: "Zero-Risk Fulfilment",
    text: "We print, pack, and ship. No inventory, no upfront costs. You design, we handle the rest.",
    color: "#059669",
    bg: "linear-gradient(135deg,#d1fae5,#a7f3d0)",
  },
  {
    icon: "💰",
    title: "You Keep 85% Of Markup",
    text: "Set your own markup. Keep 85% of that markup after platform fees. Withdraw profits anytime over R100 straight to your bank.",
    color: "#d97706",
    bg: "linear-gradient(135deg,#fef3c7,#fde68a)",
  },
  {
    icon: "📊",
    title: "Real-Time Analytics",
    text: "Track views, orders, revenue, top products, and conversion funnels. Make data-driven decisions.",
    color: "#dc2626",
    bg: "linear-gradient(135deg,#fee2e2,#fecaca)",
  },
  {
    icon: "🇿🇦",
    title: "Made for South Africa",
    text: "ZAR pricing, OZOW instant payments, local KYC & shipping. Built by South Africans, for South Africans.",
    color: "#0891b2",
    bg: "linear-gradient(135deg,#cffafe,#a5f3fc)",
  },
];


const TESTIMONIALS = [
  { name: "Thabo M.", role: "Streetwear Brand", text: "I launched my merch store in one evening. Already made R2,400 in my first month!", avatar: "TM", color: "#7c3aed", stars: 5 },
  { name: "Naledi K.", role: "Content Creator", text: "The design tool is insanely easy. My followers love the quality of the prints.", avatar: "NK", color: "#2563eb", stars: 5 },
  { name: "Sipho D.", role: "Side Hustler", text: "No inventory risk, no shipping headaches — just pure profit. Zomieks is a game-changer.", avatar: "SD", color: "#059669", stars: 5 },
  { name: "Ayanda P.", role: "Fashion Designer", text: "Finally a platform built for SA creators. The templates are gorgeous and setup took 10 minutes.", avatar: "AP", color: "#d97706", stars: 5 },
  { name: "Lerato N.", role: "Artist", text: "I sell my artwork on t-shirts now. The quality is amazing and my customers love it!", avatar: "LN", color: "#dc2626", stars: 5 },
];

/* ------------------------------------------------------------------ */
/*  usePlatformStats — fetches live stats from public API              */
/* ------------------------------------------------------------------ */
function usePlatformStats() {
  const [stats, setStats] = useState({ creators: 0, productsSold: 0, profitEarned: 0 });
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/public/stats`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data && !cancelled) setStats(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return stats;
}

const SOCIAL_PROOF_ITEMS = [
  "Streetwear brands", "Content creators", "Artists", "Side hustlers",
  "Fashion designers", "Graphic designers", "Illustrators", "Entrepreneurs",
  "Sports teams", "Event organisers", "Schools", "Charities",
];



const PRICING = [
  {
    name: "Free Forever",
    price: "R0",
    period: "/month",
    desc: "Everything you need to design, sell, and earn — completely free",
    features: [
      "Unlimited product listings",
      "Website builder with all 10 templates",
      "Canvas design studio (Canva-quality)",
      "Full analytics dashboard",
      "OZOW instant payments",
      "SEO & meta tag controls",
      "15% platform fee on markup only",
    ],
    cta: "Start Selling Free",
    highlight: true,
  },
];





/* ================================================================== */
/*  LANDING PAGE                                                       */
/* ================================================================== */
/* ------------------------------------------------------------------ */
/*  HeroStat component                                                 */
/* ------------------------------------------------------------------ */
function HeroStat({ stat, delay }: { stat: { label: string; value: number; prefix: string; suffix: string }; delay: number }) {
  const [value, ref] = useCountUp(stat.value, 1500);
  const formatted = stat.value >= 10000 ? `${stat.prefix}${(value / 1000).toFixed(value >= stat.value ? 0 : 1)}k${stat.suffix}` : `${stat.prefix}${value.toLocaleString()}${stat.suffix}`;
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
      style={{ textAlign: "center" }}
    >
      <div style={{
        fontSize: "2.5rem", fontWeight: 800, color: "#0f172a", lineHeight: 1,
        background: "linear-gradient(135deg,#7c3aed,#ec4899)",
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
      }}>{formatted}</div>
      <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#94a3b8", marginTop: "0.35rem" }}>{stat.label}</div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  useCountUp hook                                                    */
/* ------------------------------------------------------------------ */
function useCountUp(target: number, duration = 1200, startOnView = true): [number, React.RefObject<HTMLDivElement>] {
  const [value, setValue] = useState(0);
  const ref = useRef<HTMLDivElement>(null!);
  const started = useRef(false);

  useEffect(() => {
    if (!startOnView || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const start = performance.now();
        const tick = (now: number) => {
          const elapsed = now - start;
          const progress = Math.min(elapsed / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          setValue(Math.round(eased * target));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    }, { threshold: 0.3 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [target, duration, startOnView]);

  return [value, ref];
}

/* ------------------------------------------------------------------ */
/*  EarnCounter — animated revenue for Step 4 illustration             */
/* ------------------------------------------------------------------ */
function EarnCounter() {
  const [val, ref] = useCountUp(12450, 2000);
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true }}
      transition={{ delay: 0.5 }}
      style={{
        fontSize: "2rem", fontWeight: 800, color: "#fff", lineHeight: 1,
        background: "linear-gradient(135deg,#22c55e,#4ade80)",
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
      }}
    >
      R{val.toLocaleString()}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  Feature card tilt hook                                             */
/* ------------------------------------------------------------------ */
function useTilt() {
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(600px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
  }, []);
  const onMouseLeave = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.transform = "perspective(600px) rotateY(0) rotateX(0) translateY(0)";
  }, []);
  return { onMouseMove, onMouseLeave };
}

export function LandingPage() {
  const { user } = useAuth();
  const platformStats = usePlatformStats();

  const heroStats = useMemo(() => [
    { label: "Creators", value: platformStats.creators, prefix: "", suffix: "+" },
    { label: "Products Sold", value: platformStats.productsSold, prefix: "", suffix: "+" },
    { label: "Profit Earned", value: platformStats.profitEarned, prefix: "R", suffix: "" },
  ], [platformStats]);

  /* Memoize style block to avoid re-creating on re-renders */
  const [showLuluEgg, setShowLuluEgg] = useState(false);
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const tilt = useTilt();

  /* Auto-rotate testimonials */
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveTestimonial((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const globalStyles = useMemo(() => `
    @keyframes gradientShift {
      0%, 100% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    @media (max-width: 900px) {
      section [style*="grid-template-columns: repeat(4"] {
        grid-template-columns: repeat(2, 1fr) !important;
      }
    }
    @media (max-width: 640px) {
      section [style*="grid-template-columns: repeat(4"] {
        grid-template-columns: 1fr !important;
      }
      footer > div > div:first-child {
        grid-template-columns: 1fr !important;
      }
    }
    @keyframes marquee {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }
    @keyframes luluHeartBeat {
      0%, 100% { transform: scale(1); }
      14% { transform: scale(1.3); }
      28% { transform: scale(1); }
      42% { transform: scale(1.2); }
      70% { transform: scale(1); }
    }
    @keyframes luluFloat {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-120px) rotate(25deg); opacity: 0; }
    }
    @keyframes luluFloat2 {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-100px) rotate(-20deg); opacity: 0; }
    }
    @keyframes luluFloat3 {
      0% { transform: translateY(0) rotate(0deg); opacity: 1; }
      100% { transform: translateY(-140px) rotate(15deg); opacity: 0; }
    }
    @keyframes luluSparkle {
      0%, 100% { opacity: 0; transform: scale(0); }
      50% { opacity: 1; transform: scale(1); }
    }
    @keyframes luluHeartHover {
      0%, 100% { color: #ef4444; text-shadow: 0 0 6px rgba(239,68,68,0.5); }
      50% { color: #f97316; text-shadow: 0 0 12px rgba(249,115,22,0.8); }
    }
    .lulu-heart {
      cursor: pointer;
      display: inline-block;
      transition: transform 0.15s;
      animation: luluHeartHover 2s ease-in-out infinite;
    }
    .lulu-heart:hover {
      transform: scale(1.4);
    }
    .lulu-heart:active {
      transform: scale(0.9);
    }
  `, []);

  return (
    <div style={{ backgroundColor: "#ffffff", minHeight: "100vh", fontFamily: "'Inter', system-ui, -apple-system, sans-serif", overflowX: "hidden" }}>

      {/* Competition popup modal */}
      <CompetitionModal />

      {/* ============================================================ */}
      {/*  NAVBAR                                                       */}
      {/* ============================================================ */}
      <nav style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
        backgroundColor: "rgba(255,255,255,0.85)", backdropFilter: "blur(20px) saturate(180%)",
        borderBottom: "1px solid rgba(0,0,0,0.06)",
      }}>
        <div style={{
          maxWidth: 1280, margin: "0 auto", padding: "0.75rem 2rem",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "2.5rem" }}>
            <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#c084fc)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 16 }}>Z</div>
              <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>Zomieks</span>
            </Link>
            <div style={{ display: "flex", gap: "1.75rem" }}>
              {[
                { label: "Features", href: "#features" },
                { label: "How It Works", href: "#how-it-works" },
                { label: "Pricing", href: "#pricing" },
              ].map((link) => (
                <a key={link.label} href={link.href} style={{ textDecoration: "none", color: "#475569", fontWeight: 500, fontSize: "0.9rem", transition: "color 0.2s" }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = "#0f172a")}
                  onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
                >{link.label}</a>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
            {user ? (
              <Link to="/dashboard" style={{
                padding: "0.6rem 1.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff",
                borderRadius: 10, textDecoration: "none", fontWeight: 600, fontSize: "0.9rem",
                boxShadow: "0 4px 14px rgba(124,58,237,0.4)", transition: "transform 0.2s, box-shadow 0.2s",
              }}>Dashboard</Link>
            ) : (
              <>
                <Link to="/login" style={{ textDecoration: "none", color: "#475569", fontWeight: 600, fontSize: "0.9rem", padding: "0.6rem 1rem" }}>Log in</Link>
                <Link to="/register" style={{
                  padding: "0.6rem 1.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff",
                  borderRadius: 10, textDecoration: "none", fontWeight: 600, fontSize: "0.9rem",
                  boxShadow: "0 4px 14px rgba(124,58,237,0.4)", transition: "transform 0.2s",
                }}>Sign up free</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* ============================================================ */}
      {/*  HERO                                                         */}
      {/* ============================================================ */}
      <section style={{
        position: "relative", minHeight: "100vh", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", textAlign: "center",
        padding: "8rem 1.5rem 4rem", overflow: "hidden",
        background: "radial-gradient(ellipse 80% 60% at 50% -20%, rgba(124,58,237,0.12) 0%, transparent 70%)",
      }}>
        {/* Animated mesh gradient background */}
        <div style={{
          position: "absolute", inset: 0, pointerEvents: "none",
          background: "radial-gradient(ellipse at 20% 50%, rgba(123, 44, 191, 0.06) 0%, transparent 50%), radial-gradient(ellipse at 80% 20%, rgba(99, 102, 241, 0.05) 0%, transparent 50%), radial-gradient(ellipse at 40% 80%, rgba(249, 112, 102, 0.04) 0%, transparent 50%)",
        }} />
        {/* Animated background orbs with floating animation */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, y: [0, -15, 0] }}
          transition={{ opacity: { duration: 1.5 }, y: { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
          style={{ position: "absolute", top: "10%", left: "8%", width: 300, height: 300, borderRadius: "50%", background: "radial-gradient(circle, rgba(124,58,237,0.1), transparent 70%)", filter: "blur(40px)", pointerEvents: "none" }}
        />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, y: [0, 12, 0] }}
          transition={{ opacity: { duration: 1.5, delay: 0.3 }, y: { duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1 } }}
          style={{ position: "absolute", bottom: "15%", right: "5%", width: 400, height: 400, borderRadius: "50%", background: "radial-gradient(circle, rgba(236,72,153,0.07), transparent 70%)", filter: "blur(50px)", pointerEvents: "none" }}
        />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, x: [0, 10, 0] }}
          transition={{ opacity: { duration: 1.5, delay: 0.6 }, x: { duration: 7, repeat: Infinity, ease: "easeInOut", delay: 2 } }}
          style={{ position: "absolute", top: "40%", right: "20%", width: 200, height: 200, borderRadius: "50%", background: "radial-gradient(circle, rgba(59,130,246,0.07), transparent 70%)", filter: "blur(30px)", pointerEvents: "none" }}
        />
        {/* Extra floating accent blob */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, y: [0, -10, 0], x: [0, 8, 0] }}
          transition={{ opacity: { duration: 2, delay: 0.8 }, y: { duration: 9, repeat: Infinity, ease: "easeInOut" }, x: { duration: 7, repeat: Infinity, ease: "easeInOut" } }}
          style={{ position: "absolute", top: "60%", left: "15%", width: 250, height: 250, borderRadius: "50%", background: "radial-gradient(circle, rgba(245, 158, 11, 0.05), transparent 70%)", filter: "blur(45px)", pointerEvents: "none" }}
        />

        <motion.div initial="hidden" animate="visible" variants={stagger} style={{ position: "relative", zIndex: 10, maxWidth: 900 }}>
          {/* Badge */}
          <motion.div variants={fadeUp} style={{
            display: "inline-flex", alignItems: "center", gap: "0.5rem",
            background: "linear-gradient(135deg,rgba(22,163,74,0.1),rgba(34,197,94,0.1))",
            border: "1px solid rgba(22,163,74,0.2)", borderRadius: 50, padding: "0.4rem 1.25rem",
            marginBottom: "2rem", fontSize: "0.85rem", fontWeight: 600, color: "#16a34a",
          }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#16a34a", animation: "pulse 2s infinite" }} />
            🎉 100% free to start — no credit card needed
          </motion.div>

          {/* Headline */}
          <motion.h1 variants={fadeUp} style={{
            fontSize: "clamp(2.75rem, 6vw, 5rem)", fontWeight: 800, lineHeight: 1.05,
            color: "#0f172a", marginBottom: "1.5rem", letterSpacing: "-0.03em",
          }}>
            What will you{" "}
            <span style={{
              background: "linear-gradient(135deg,#7c3aed,#ec4899,#f59e0b)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
              backgroundSize: "200% 200%",
              animation: "gradientShift 4s ease infinite",
            }}>create</span>{" "}
            today?
          </motion.h1>

          {/* Subheadline */}
          <motion.p variants={fadeUp} style={{
            fontSize: "clamp(1.1rem, 2vw, 1.35rem)", color: "#64748b",
            maxWidth: 620, margin: "0 auto 2.5rem", lineHeight: 1.6, fontWeight: 400,
          }}>
            Design custom t-shirts, launch a beautiful online store, and start earning —
            100% free to start. No subscriptions. We only take a 15% fee when you make a sale.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div variants={fadeUp} style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "3rem" }}>
            <Link to="/register" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)",
              color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
              fontSize: "1.1rem", boxShadow: "0 8px 30px rgba(124,58,237,0.35)",
              transition: "transform 0.2s, box-shadow 0.2s",
            }}>
              Start designing — it's free
              <span style={{ fontSize: "1.2rem" }}>→</span>
            </Link>
            <a href="#how-it-works" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2rem", background: "rgba(15,23,42,0.04)",
              color: "#0f172a", borderRadius: 14, textDecoration: "none", fontWeight: 600,
              fontSize: "1.05rem", border: "1px solid rgba(15,23,42,0.1)",
              transition: "background 0.2s",
            }}>
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: "50%", background: "#0f172a", color: "#fff", fontSize: "0.7rem" }}>▶</span>
              See how it works
            </a>
          </motion.div>

          {/* Category pills */}
          <motion.div variants={fadeUp} style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            {HERO_CATEGORIES.map((cat, i) => (
              <motion.div
                key={cat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 + i * 0.08 }}
                whileHover={{ scale: 1.05, y: -3 }}
                style={{
                  display: "flex", alignItems: "center", gap: "0.5rem",
                  padding: "0.5rem 1.25rem", background: "#fff",
                  borderRadius: 50, boxShadow: "0 4px 15px rgba(0,0,0,0.06)",
                  border: "1px solid rgba(0,0,0,0.04)", cursor: "pointer",
                  fontSize: "0.85rem", fontWeight: 600, color: "#334155",
                  transition: "box-shadow 0.2s",
                }}
              >
                <span style={{
                  width: 28, height: 28, borderRadius: "50%", background: cat.gradient,
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.85rem",
                }}>{cat.icon}</span>
                {cat.label}
              </motion.div>
            ))}
          </motion.div>
        </motion.div>

        {/* Hero visual — floating cards */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 1.0 }}
          style={{ position: "relative", zIndex: 5, marginTop: "4rem", width: "100%", maxWidth: 1000 }}
        >
          <div style={{ display: "flex", justifyContent: "center", gap: "1.5rem", perspective: 1000, flexWrap: "wrap" }}>
            {[
              { title: "Your Design", emoji: "🎨", bg: "linear-gradient(135deg,#ede9fe,#f5f3ff)", rotate: -6 },
              { title: "Your Store", emoji: "🏪", bg: "linear-gradient(135deg,#dbeafe,#eff6ff)", rotate: 0 },
              { title: "Your Profit", emoji: "💰", bg: "linear-gradient(135deg,#d1fae5,#ecfdf5)", rotate: 6 },
            ].map((card, i) => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 60, rotateY: 20 }}
                animate={{ opacity: 1, y: 0, rotateY: 0 }}
                transition={{ delay: 1.2 + i * 0.15, duration: 0.7 }}
                whileHover={{ scale: 1.05, rotateZ: 0, y: -10 }}
                style={{
                  width: 220, padding: "2rem 1.5rem", borderRadius: 24,
                  background: card.bg, border: "1px solid rgba(0,0,0,0.04)",
                  boxShadow: "0 20px 50px rgba(0,0,0,0.06)",
                  textAlign: "center", transform: `rotate(${card.rotate}deg)`,
                  cursor: "pointer", transition: "box-shadow 0.3s",
                }}
              >
                <div style={{ fontSize: "3rem", marginBottom: "0.75rem" }}>{card.emoji}</div>
                <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "#0f172a" }}>{card.title}</div>
                <div style={{ color: "#64748b", fontSize: "0.85rem", marginTop: "0.5rem" }}>
                  {i === 0 ? "Canvas editor" : i === 1 ? "10 pro templates" : "85% of markup"}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ============================================================ */}
      {/*  HERO STATS BAR                                               */}
      {/* ============================================================ */}
      <section style={{ padding: "3rem 1.5rem", background: "#fff", borderBottom: "1px solid rgba(0,0,0,0.04)" }}>
        <div style={{ maxWidth: 900, margin: "0 auto", display: "flex", justifyContent: "center", gap: "4rem", flexWrap: "wrap" }}>
          {heroStats.map((stat, i) => (
            <HeroStat key={stat.label} stat={stat} delay={i * 0.15} />
          ))}
        </div>
      </section>

      {/* ============================================================ */}
      {/*  SOCIAL PROOF MARQUEE                                         */}
      {/* ============================================================ */}
      <section style={{ padding: "2rem 0", background: "#f8fafc", overflow: "hidden", borderBottom: "1px solid rgba(0,0,0,0.04)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.5rem", justifyContent: "center" }}>
          <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em" }}>Trusted by</span>
        </div>
        <div style={{ display: "flex", animation: "marquee 30s linear infinite", width: "max-content" }}>
          {[...SOCIAL_PROOF_ITEMS, ...SOCIAL_PROOF_ITEMS].map((item, i) => (
            <div key={i} style={{
              padding: "0.5rem 1.5rem", margin: "0 0.5rem",
              background: "#fff", borderRadius: 50,
              border: "1px solid rgba(0,0,0,0.06)",
              fontSize: "0.85rem", fontWeight: 600, color: "#475569",
              whiteSpace: "nowrap" as const,
              boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
            }}>
              {item}
            </div>
          ))}
        </div>
      </section>



      {/* ============================================================ */}
      {/*  FEATURES — bento grid                                        */}
      {/* ============================================================ */}
      <section id="features" style={{ padding: "6rem 1.5rem", background: "#f8fafc" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} style={{ textAlign: "center", marginBottom: "4rem" }}>
            <motion.p variants={fadeUp} style={{ fontSize: "0.85rem", fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Features</motion.p>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, color: "#0f172a", marginBottom: "1rem", letterSpacing: "-0.02em" }}>
              Everything you need to succeed
            </motion.h2>
            <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", maxWidth: 550, margin: "0 auto", lineHeight: 1.6 }}>
              A complete toolkit to design, launch, and grow your print-on-demand brand.
            </motion.p>
          </motion.div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "1.5rem" }}>
            {FEATURES.map((feat, i) => (
              <motion.div
                key={feat.title}
                initial="hidden" whileInView="visible" viewport={{ once: true }}
                variants={scaleIn}
                transition={{ delay: i * 0.08 }}
                onMouseMove={tilt.onMouseMove}
                onMouseLeave={(e) => {
                  tilt.onMouseLeave(e);
                  e.currentTarget.style.border = "1px solid rgba(0,0,0,0.04)";
                  e.currentTarget.style.boxShadow = "0 4px 20px rgba(0,0,0,0.02)";
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.border = `1px solid ${feat.color}30`;
                  e.currentTarget.style.boxShadow = `0 20px 40px ${feat.color}12`;
                }}
                style={{
                  padding: "2rem", borderRadius: 20, background: "#fff",
                  border: "1px solid rgba(0,0,0,0.04)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.02)",
                  transition: "border 0.3s ease, box-shadow 0.3s ease, transform 0.15s ease",
                  cursor: "default", willChange: "transform",
                }}
              >
                <motion.div
                  initial={{ scale: 1 }}
                  whileInView={{ scale: [1, 1.2, 1] }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.3 + i * 0.1, duration: 0.5 }}
                  style={{
                    width: 56, height: 56, borderRadius: 16, background: feat.bg,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: "1.5rem", marginBottom: "1.25rem",
                  }}
                >{feat.icon}</motion.div>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#0f172a", marginBottom: "0.5rem" }}>{feat.title}</h3>
                <p style={{ color: "#64748b", lineHeight: 1.65, fontSize: "0.95rem", margin: 0 }}>{feat.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  HOW IT WORKS — 4 immersive step sections                      */}
      {/* ============================================================ */}
      <div id="how-it-works">

      {/* ---- STEP 1: DESIGN ---- */}
      <section style={{ padding: "6rem 1.5rem", background: "#fff", minHeight: "75vh", display: "flex", alignItems: "center" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
            <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
              <span style={{
                display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
                background: "linear-gradient(135deg, rgba(124,58,237,0.1), rgba(168,85,247,0.1))",
                color: "#7c3aed", letterSpacing: "0.1em", textTransform: "uppercase",
              }}>STEP 01</span>
            </motion.div>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
              Design
            </motion.h2>
            <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
              Use our powerful canvas editor to create stunning t-shirt designs in minutes. Drag, drop, and bring your vision to life.
            </motion.p>

            {/* Animated t-shirt canvas illustration */}
            <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
              <div style={{
                position: "relative", width: 420, height: 400, maxWidth: "100%",
              }}>
                {/* T-shirt silhouette */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: 0.2 }}
                  style={{
                    position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <svg viewBox="0 0 300 320" width="300" height="320" style={{ filter: "drop-shadow(0 20px 40px rgba(0,0,0,0.08))" }}>
                    <path d="M60,50 L100,30 L120,45 Q150,60 180,45 L200,30 L240,50 L270,90 L230,110 L220,80 L220,290 L80,290 L80,80 L70,110 L30,90 Z" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="2" />
                    {/* Design area on shirt */}
                    <rect x="110" y="100" width="80" height="80" rx="8" fill="none" stroke="#c4b5fd" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.6" />
                  </svg>
                </motion.div>

                {/* Floating design elements that land on the shirt */}
                {[
                  { emoji: "A", x: -40, y: 20, delay: 0.8, toX: 130, toY: 115, color: "#7c3aed", size: "1.8rem", fontWeight: 800 },
                  { emoji: "★", x: 350, y: 50, delay: 1.1, toX: 175, toY: 110, color: "#ec4899", size: "1.4rem", fontWeight: 400 },
                  { emoji: "●", x: 380, y: 250, delay: 1.4, toX: 195, toY: 155, color: "#f59e0b", size: "1rem", fontWeight: 400 },
                  { emoji: "▲", x: -30, y: 300, delay: 1.7, toX: 115, toY: 160, color: "#06b6d4", size: "1.1rem", fontWeight: 400 },
                ].map((el, i) => (
                  <motion.div
                    key={i}
                    initial={{ x: el.x, y: el.y, opacity: 0, scale: 1.5 }}
                    whileInView={{ x: el.toX, y: el.toY, opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.8, delay: el.delay, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      position: "absolute", fontSize: el.size, color: el.color,
                      fontWeight: el.fontWeight as number, pointerEvents: "none", zIndex: 2,
                    }}
                  >{el.emoji}</motion.div>
                ))}

                {/* Floating toolbar */}
                <motion.div
                  initial={{ opacity: 0, x: -60 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: 0.5 }}
                  style={{
                    position: "absolute", left: -20, top: "50%", transform: "translateY(-50%)",
                    background: "#fff", borderRadius: 16, padding: "0.75rem 0.5rem",
                    boxShadow: "0 8px 30px rgba(0,0,0,0.08)", border: "1px solid rgba(0,0,0,0.06)",
                    display: "flex", flexDirection: "column", gap: "0.5rem", zIndex: 3,
                  }}
                >
                  {["T", "□", "○", "✎"].map((tool, ti) => (
                    <motion.div
                      key={ti}
                      initial={{ opacity: 0, x: -10 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.7 + ti * 0.1 }}
                      style={{
                        width: 36, height: 36, borderRadius: 10,
                        background: ti === 0 ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "#f8fafc",
                        color: ti === 0 ? "#fff" : "#64748b",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: "0.85rem", fontWeight: 700, cursor: "default",
                      }}
                    >{tool}</motion.div>
                  ))}
                </motion.div>

                {/* Color palette */}
                <motion.div
                  initial={{ opacity: 0, x: 60 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: 0.6 }}
                  style={{
                    position: "absolute", right: -10, top: "35%",
                    display: "flex", flexDirection: "column", gap: "0.4rem", zIndex: 3,
                  }}
                >
                  {["#7c3aed", "#ec4899", "#f59e0b", "#06b6d4", "#0f172a"].map((c, ci) => (
                    <motion.div
                      key={ci}
                      initial={{ scale: 0 }}
                      whileInView={{ scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.8 + ci * 0.08, type: "spring", stiffness: 300 }}
                      style={{
                        width: 24, height: 24, borderRadius: "50%", background: c,
                        border: ci === 0 ? "3px solid #c4b5fd" : "2px solid #e2e8f0",
                        cursor: "default", boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                      }}
                    />
                  ))}
                </motion.div>
              </div>
            </motion.div>

            <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
              <Link to="/register" style={{
                display: "inline-flex", alignItems: "center", gap: "0.5rem",
                padding: "1rem 2.5rem", background: "linear-gradient(135deg,#7c3aed,#a855f7)",
                color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
                fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(124,58,237,0.35)",
                transition: "transform 0.2s, box-shadow 0.2s",
              }}>
                Start designing for free <span>→</span>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---- STEP 2: BUILD FREE WEBSITE ---- */}
      <section style={{ padding: "6rem 1.5rem", background: "#f8fafc", minHeight: "75vh", display: "flex", alignItems: "center" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
            <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
              <span style={{
                display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
                background: "linear-gradient(135deg, rgba(37,99,235,0.1), rgba(59,130,246,0.1))",
                color: "#2563eb", letterSpacing: "0.1em", textTransform: "uppercase",
              }}>STEP 02</span>
            </motion.div>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
              Build your free website
            </motion.h2>
            <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
              Pick a template, customize colors and fonts, add your products — your professional store is live in minutes.
            </motion.p>

            {/* Animated browser window building a website */}
            <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
              <div style={{
                width: 560, maxWidth: "100%", borderRadius: 20, overflow: "hidden",
                boxShadow: "0 25px 60px rgba(0,0,0,0.1)", border: "1px solid rgba(0,0,0,0.08)",
                background: "#fff",
              }}>
                {/* Browser chrome */}
                <div style={{ background: "#f1f5f9", padding: "0.75rem 1rem", display: "flex", alignItems: "center", gap: "0.5rem", borderBottom: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    {["#ef4444", "#f59e0b", "#22c55e"].map((c) => (
                      <div key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c }} />
                    ))}
                  </div>
                  <div style={{ flex: 1, background: "#fff", borderRadius: 6, padding: "0.3rem 0.75rem", fontSize: "0.7rem", color: "#94a3b8", border: "1px solid #e2e8f0" }}>
                    yourstore.zomieks.co.za
                  </div>
                </div>

                {/* Website sections building in */}
                <div style={{ padding: "1rem", minHeight: 300 }}>
                  {/* Header */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.4, duration: 0.5 }}
                    style={{
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: "0.5rem 0.75rem", marginBottom: "0.75rem",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                      <div style={{ width: 20, height: 20, borderRadius: 4, background: "linear-gradient(135deg,#7c3aed,#a855f7)" }} />
                      <div style={{ width: 60, height: 8, borderRadius: 4, background: "#e2e8f0" }} />
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      {[40, 35, 45].map((w, i) => (
                        <div key={i} style={{ width: w, height: 6, borderRadius: 3, background: "#f1f5f9" }} />
                      ))}
                    </div>
                  </motion.div>

                  {/* Hero banner */}
                  <motion.div
                    initial={{ opacity: 0, y: 20, scaleY: 0.8 }}
                    whileInView={{ opacity: 1, y: 0, scaleY: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.7, duration: 0.5 }}
                    style={{
                      height: 90, borderRadius: 12, marginBottom: "0.75rem",
                      background: "linear-gradient(135deg, #7c3aed 0%, #a855f7 50%, #ec4899 100%)",
                      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "0.4rem",
                    }}
                  >
                    <div style={{ width: 120, height: 10, borderRadius: 5, background: "rgba(255,255,255,0.5)" }} />
                    <div style={{ width: 80, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.3)" }} />
                  </motion.div>

                  {/* Product grid */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 1.0, duration: 0.5 }}
                    style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem", marginBottom: "0.75rem" }}
                  >
                    {[
                      { bg: "linear-gradient(135deg,#ddd6fe,#c4b5fd)" },
                      { bg: "linear-gradient(135deg,#fce7f3,#fbcfe8)" },
                      { bg: "linear-gradient(135deg,#d1fae5,#a7f3d0)" },
                    ].map((p, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.8 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ delay: 1.1 + i * 0.15 }}
                        style={{ borderRadius: 8, overflow: "hidden" }}
                      >
                        <div style={{ height: 60, background: p.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ fontSize: "1.5rem", opacity: 0.4 }}>👕</span>
                        </div>
                        <div style={{ padding: "0.35rem", background: "#fafbfc" }}>
                          <div style={{ width: "70%", height: 5, borderRadius: 2.5, background: "#e2e8f0", marginBottom: "0.2rem" }} />
                          <div style={{ width: "40%", height: 5, borderRadius: 2.5, background: "#c4b5fd" }} />
                        </div>
                      </motion.div>
                    ))}
                  </motion.div>

                  {/* Footer bar */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 1.5 }}
                    style={{ display: "flex", justifyContent: "center", gap: "0.75rem", padding: "0.5rem" }}
                  >
                    {[30, 40, 35].map((w, i) => (
                      <div key={i} style={{ width: w, height: 4, borderRadius: 2, background: "#e2e8f0" }} />
                    ))}
                  </motion.div>
                </div>

                {/* Color customization indicator */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1.7 }}
                  style={{
                    display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.6rem 1rem",
                    borderTop: "1px solid #e2e8f0", background: "#fafbfc",
                  }}
                >
                  <span style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 600 }}>Theme:</span>
                  {["#7c3aed", "#2563eb", "#059669", "#dc2626", "#0f172a"].map((c, i) => (
                    <motion.div
                      key={i}
                      initial={{ scale: 0 }}
                      whileInView={{ scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 1.8 + i * 0.06, type: "spring", stiffness: 400 }}
                      style={{
                        width: 16, height: 16, borderRadius: "50%", background: c,
                        border: i === 0 ? "2px solid #c4b5fd" : "1px solid #e2e8f0",
                        cursor: "default",
                      }}
                    />
                  ))}
                </motion.div>
              </div>
            </motion.div>

            <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
              <Link to="/register" style={{
                display: "inline-flex", alignItems: "center", gap: "0.5rem",
                padding: "1rem 2.5rem", background: "linear-gradient(135deg,#2563eb,#3b82f6)",
                color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
                fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(37,99,235,0.35)",
                transition: "transform 0.2s, box-shadow 0.2s",
              }}>
                Build your store for free <span>→</span>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---- STEP 3: SELL ---- */}
      <section style={{ padding: "6rem 1.5rem", background: "#fff", minHeight: "75vh", display: "flex", alignItems: "center" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
            <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
              <span style={{
                display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
                background: "linear-gradient(135deg, rgba(5,150,105,0.1), rgba(16,185,129,0.1))",
                color: "#059669", letterSpacing: "0.1em", textTransform: "uppercase",
              }}>STEP 03</span>
            </motion.div>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
              Sell
            </motion.h2>
            <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
              Get your unique store link and share it everywhere — Instagram, TikTok, WhatsApp, Twitter. We handle printing, packing & delivery.
            </motion.p>

            {/* Phone with social sharing illustration */}
            <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
              <div style={{ position: "relative", width: 420, height: 400, maxWidth: "100%" }}>
                {/* Phone mockup */}
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: 0.3 }}
                  style={{
                    position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)",
                    width: 160, height: 280, borderRadius: 28, background: "#0f172a",
                    boxShadow: "0 25px 60px rgba(0,0,0,0.15)", border: "3px solid #334155",
                    overflow: "hidden", zIndex: 2,
                  }}
                >
                  {/* Phone screen */}
                  <div style={{ padding: "2rem 0.75rem 0.75rem", height: "100%", background: "#fff" }}>
                    {/* Notch */}
                    <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: 60, height: 18, background: "#0f172a", borderRadius: "0 0 12 12" }} />
                    {/* Store link */}
                    <motion.div
                      initial={{ opacity: 0 }}
                      whileInView={{ opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.7 }}
                      style={{
                        background: "#f1f5f9", borderRadius: 8, padding: "0.35rem 0.5rem",
                        fontSize: "0.55rem", color: "#7c3aed", fontWeight: 600, textAlign: "center",
                        marginBottom: "0.5rem", marginTop: "0.5rem",
                      }}
                    >
                      zomieks.co.za/your-store
                    </motion.div>
                    {/* Mini product cards */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.3rem" }}>
                      {[
                        { bg: "#ede9fe", color: "#7c3aed" },
                        { bg: "#fce7f3", color: "#ec4899" },
                      ].map((p, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, scale: 0.8 }}
                          whileInView={{ opacity: 1, scale: 1 }}
                          viewport={{ once: true }}
                          transition={{ delay: 0.9 + i * 0.15 }}
                          style={{
                            borderRadius: 6, overflow: "hidden", background: "#fafbfc",
                            border: "1px solid rgba(0,0,0,0.04)",
                          }}
                        >
                          <div style={{ height: 45, background: p.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <span style={{ fontSize: "1.2rem", opacity: 0.5 }}>👕</span>
                          </div>
                          <div style={{ padding: "0.25rem", fontSize: "0.45rem", color: p.color, fontWeight: 700 }}>R199</div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </motion.div>

                {/* Social media icons radiating outward */}
                {[
                  { label: "IG", bg: "linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)", x: -85, y: -60, delay: 0.8 },
                  { label: "TT", bg: "#000", x: 85, y: -50, delay: 1.0 },
                  { label: "WA", bg: "#25D366", x: -95, y: 60, delay: 1.2 },
                  { label: "X", bg: "#000", x: 95, y: 70, delay: 1.4 },
                ].map((social, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                    whileInView={{ opacity: 1, scale: 1, x: social.x, y: social.y }}
                    viewport={{ once: true }}
                    transition={{ delay: social.delay, duration: 0.6, type: "spring", stiffness: 200 }}
                    style={{
                      position: "absolute", left: "50%", top: "50%",
                      width: 48, height: 48, borderRadius: 14, background: social.bg,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "#fff", fontWeight: 800, fontSize: "0.75rem",
                      boxShadow: "0 8px 25px rgba(0,0,0,0.15)", zIndex: 1,
                      marginLeft: -24, marginTop: -24,
                    }}
                  >{social.label}</motion.div>
                ))}

                {/* Connecting dotted lines */}
                <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 0 }} viewBox="0 0 420 400">
                  {[
                    { x1: 210, y1: 170, x2: 125, y2: 130 },
                    { x1: 210, y1: 170, x2: 295, y2: 140 },
                    { x1: 210, y1: 230, x2: 115, y2: 260 },
                    { x1: 210, y1: 230, x2: 305, y2: 270 },
                  ].map((line, i) => (
                    <motion.line
                      key={i}
                      x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2}
                      stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="4 4"
                      initial={{ pathLength: 0, opacity: 0 }}
                      whileInView={{ pathLength: 1, opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.6 + i * 0.2, duration: 0.5 }}
                    />
                  ))}
                </svg>

                {/* Notification bubbles */}
                <motion.div
                  initial={{ opacity: 0, scale: 0, x: 70, y: -100 }}
                  whileInView={{ opacity: 1, scale: 1, x: 70, y: -100 }}
                  viewport={{ once: true }}
                  transition={{ delay: 1.8, type: "spring", stiffness: 300 }}
                  style={{
                    position: "absolute", left: "50%", top: "50%",
                    background: "#fff", borderRadius: 12, padding: "0.4rem 0.75rem",
                    boxShadow: "0 8px 25px rgba(0,0,0,0.1)", border: "1px solid rgba(0,0,0,0.06)",
                    fontSize: "0.7rem", fontWeight: 700, color: "#059669", whiteSpace: "nowrap" as const, zIndex: 3,
                  }}
                >
                  New order! +R150
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, scale: 0, x: -90, y: 110 }}
                  whileInView={{ opacity: 1, scale: 1, x: -90, y: 110 }}
                  viewport={{ once: true }}
                  transition={{ delay: 2.2, type: "spring", stiffness: 300 }}
                  style={{
                    position: "absolute", left: "50%", top: "50%",
                    background: "#fff", borderRadius: 12, padding: "0.4rem 0.75rem",
                    boxShadow: "0 8px 25px rgba(0,0,0,0.1)", border: "1px solid rgba(0,0,0,0.06)",
                    fontSize: "0.7rem", fontWeight: 700, color: "#7c3aed", whiteSpace: "nowrap" as const, zIndex: 3,
                  }}
                >
                  Order shipped!
                </motion.div>
              </div>
            </motion.div>

            <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
              <Link to="/register" style={{
                display: "inline-flex", alignItems: "center", gap: "0.5rem",
                padding: "1rem 2.5rem", background: "linear-gradient(135deg,#059669,#10b981)",
                color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
                fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(5,150,105,0.35)",
                transition: "transform 0.2s, box-shadow 0.2s",
              }}>
                Start selling today <span>→</span>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ---- STEP 4: EARN ---- */}
      <section style={{ padding: "6rem 1.5rem", background: "#f8fafc", minHeight: "75vh", display: "flex", alignItems: "center" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", width: "100%" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={stagger}>
            <motion.div variants={fadeUp} style={{ textAlign: "center", marginBottom: "1rem" }}>
              <span style={{
                display: "inline-block", padding: "0.4rem 1.25rem", borderRadius: 50, fontSize: "0.8rem", fontWeight: 700,
                background: "linear-gradient(135deg, rgba(217,119,6,0.1), rgba(245,158,11,0.1))",
                color: "#d97706", letterSpacing: "0.1em", textTransform: "uppercase",
              }}>STEP 04</span>
            </motion.div>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2.5rem, 5vw, 4rem)", fontWeight: 800, color: "#0f172a", textAlign: "center", letterSpacing: "-0.03em", marginBottom: "1rem" }}>
              Earn
            </motion.h2>
            <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem", textAlign: "center", maxWidth: 550, margin: "0 auto 3rem", lineHeight: 1.6 }}>
              Get paid for every sale. Track your revenue, orders, and profits in real-time. Withdraw to your bank anytime over R100.
            </motion.p>

            {/* Animated dashboard card */}
            <motion.div variants={fadeUp} style={{ display: "flex", justifyContent: "center", marginBottom: "3rem" }}>
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.3 }}
                style={{
                  width: 480, maxWidth: "100%", background: "#fff", borderRadius: 24,
                  boxShadow: "0 25px 60px rgba(0,0,0,0.08)", border: "1px solid rgba(0,0,0,0.06)",
                  overflow: "hidden",
                }}
              >
                {/* Dashboard header */}
                <div style={{
                  background: "linear-gradient(135deg,#0f172a,#1e293b)", padding: "1.25rem 1.5rem",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 600, marginBottom: "0.25rem" }}>Total Earnings</div>
                    <EarnCounter />
                  </div>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: 1.2 }}
                    style={{
                      background: "linear-gradient(135deg,#059669,#10b981)", color: "#fff",
                      padding: "0.5rem 1.25rem", borderRadius: 10, fontSize: "0.8rem", fontWeight: 700,
                      cursor: "default",
                    }}
                  >
                    Withdraw
                  </motion.div>
                </div>

                {/* Stats row */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", borderBottom: "1px solid #f1f5f9" }}>
                  {[
                    { label: "Orders", value: "24", icon: "📦", color: "#7c3aed" },
                    { label: "Products", value: "6", icon: "👕", color: "#2563eb" },
                    { label: "Conversion", value: "3.2%", icon: "📊", color: "#059669" },
                  ].map((stat, i) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 10 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.8 + i * 0.12 }}
                      style={{
                        padding: "1rem 1.25rem", textAlign: "center",
                        borderRight: i < 2 ? "1px solid #f1f5f9" : "none",
                      }}
                    >
                      <div style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 600, marginBottom: "0.25rem" }}>{stat.icon} {stat.label}</div>
                      <div style={{ fontSize: "1.25rem", fontWeight: 800, color: stat.color }}>{stat.value}</div>
                    </motion.div>
                  ))}
                </div>

                {/* Mini chart */}
                <div style={{ padding: "1.25rem 1.5rem" }}>
                  <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "#94a3b8", marginBottom: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>Revenue this month</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: "0.35rem", height: 80 }}>
                    {[25, 40, 30, 55, 45, 70, 60, 85, 75, 95, 80, 100].map((h, i) => (
                      <motion.div
                        key={i}
                        initial={{ height: 0, opacity: 0 }}
                        whileInView={{ height: `${h}%`, opacity: 1 }}
                        viewport={{ once: true }}
                        transition={{ delay: 1.0 + i * 0.06, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        style={{
                          flex: 1, borderRadius: 4,
                          background: i === 11 ? "linear-gradient(180deg,#7c3aed,#a855f7)" : "linear-gradient(180deg,#e2e8f0,#f1f5f9)",
                          minHeight: 4,
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Floating earnings indicators */}
                <motion.div
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 2.0 }}
                  style={{
                    display: "flex", justifyContent: "center", gap: "0.5rem", padding: "0 1.5rem 1.25rem",
                  }}
                >
                  {[
                    { text: "+R299", color: "#059669" },
                    { text: "+R149", color: "#059669" },
                    { text: "+R399", color: "#059669" },
                  ].map((earn, i) => (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 2.1 + i * 0.15 }}
                      style={{
                        background: "rgba(5,150,105,0.08)", color: earn.color,
                        padding: "0.25rem 0.75rem", borderRadius: 50, fontSize: "0.75rem",
                        fontWeight: 700,
                      }}
                    >{earn.text}</motion.span>
                  ))}
                </motion.div>
              </motion.div>
            </motion.div>

            <motion.div variants={fadeUp} style={{ textAlign: "center" }}>
              <Link to="/register" style={{
                display: "inline-flex", alignItems: "center", gap: "0.5rem",
                padding: "1rem 2.5rem", background: "linear-gradient(135deg,#d97706,#f59e0b)",
                color: "#fff", borderRadius: 14, textDecoration: "none", fontWeight: 700,
                fontSize: "1.05rem", boxShadow: "0 8px 30px rgba(217,119,6,0.35)",
                transition: "transform 0.2s, box-shadow 0.2s",
              }}>
                Start earning today <span>→</span>
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      </div>{/* end #how-it-works */}

      {/* ============================================================ */}
      {/*  TESTIMONIALS — auto-rotating carousel                        */}
      {/* ============================================================ */}
      <section style={{ padding: "6rem 1.5rem", background: "#fff" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} style={{ textAlign: "center", marginBottom: "4rem" }}>
            <motion.p variants={fadeUp} style={{ fontSize: "0.85rem", fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Testimonials</motion.p>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em" }}>
              Loved by creators across SA
            </motion.h2>
          </motion.div>

          {/* Featured testimonial - carousel */}
          <div style={{ maxWidth: 680, margin: "0 auto 3rem", position: "relative", minHeight: 260 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTestimonial}
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  padding: "2.5rem", borderRadius: 24,
                  background: "linear-gradient(135deg, #f8fafc, #faf5ff)",
                  border: "1px solid rgba(124,58,237,0.08)",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.04)",
                  textAlign: "center",
                }}
              >
                {/* Stars */}
                <div style={{ marginBottom: "1rem", display: "flex", justifyContent: "center", gap: "0.2rem" }}>
                  {Array.from({ length: TESTIMONIALS[activeTestimonial].stars }).map((_, si) => (
                    <motion.span
                      key={si}
                      initial={{ opacity: 0, scale: 0 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: si * 0.08, duration: 0.3 }}
                      style={{ color: "#fbbf24", fontSize: "1.25rem" }}
                    >★</motion.span>
                  ))}
                </div>
                <p style={{ color: "#334155", lineHeight: 1.8, fontSize: "1.15rem", marginBottom: "2rem", fontStyle: "italic", fontWeight: 500 }}>
                  "{TESTIMONIALS[activeTestimonial].text}"
                </p>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.75rem" }}>
                  <div style={{
                    width: 52, height: 52, borderRadius: "50%",
                    background: `linear-gradient(135deg, ${TESTIMONIALS[activeTestimonial].color}, ${TESTIMONIALS[activeTestimonial].color}80)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontWeight: 700, fontSize: "0.9rem",
                    boxShadow: `0 4px 16px ${TESTIMONIALS[activeTestimonial].color}30`,
                    border: "3px solid #fff",
                  }}>{TESTIMONIALS[activeTestimonial].avatar}</div>
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "1rem" }}>{TESTIMONIALS[activeTestimonial].name}</div>
                    <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>{TESTIMONIALS[activeTestimonial].role}</div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Carousel dots */}
            <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginTop: "1.5rem" }}>
              {TESTIMONIALS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveTestimonial(i)}
                  style={{
                    width: i === activeTestimonial ? 32 : 10,
                    height: 10,
                    borderRadius: 5,
                    border: "none",
                    background: i === activeTestimonial ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "#e2e8f0",
                    cursor: "pointer",
                    transition: "all 0.3s ease",
                    padding: 0,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Small testimonial cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.25rem" }}>
            {TESTIMONIALS.filter((_, i) => i !== activeTestimonial).slice(0, 3).map((t, i) => (
              <motion.div
                key={t.name}
                initial="hidden" whileInView="visible" viewport={{ once: true }}
                variants={fadeUp}
                transition={{ delay: i * 0.1 }}
                onClick={() => setActiveTestimonial(TESTIMONIALS.indexOf(t))}
                style={{
                  padding: "1.25rem 1.5rem", borderRadius: 16, background: "#fafbfc",
                  border: "1px solid rgba(0,0,0,0.05)", cursor: "pointer",
                  transition: "transform 0.3s, box-shadow 0.3s, border-color 0.3s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = "0 12px 30px rgba(0,0,0,0.06)"; e.currentTarget.style.borderColor = "rgba(124,58,237,0.15)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = ""; e.currentTarget.style.borderColor = "rgba(0,0,0,0.05)"; }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.75rem" }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%",
                    background: `linear-gradient(135deg, ${t.color}, ${t.color}80)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontWeight: 700, fontSize: "0.75rem",
                  }}>{t.avatar}</div>
                  <div>
                    <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "0.85rem" }}>{t.name}</div>
                    <div style={{ color: "#94a3b8", fontSize: "0.75rem" }}>{t.role}</div>
                  </div>
                  <div style={{ marginLeft: "auto", color: "#fbbf24", fontSize: "0.75rem" }}>★★★★★</div>
                </div>
                <p style={{ color: "#64748b", lineHeight: 1.5, fontSize: "0.85rem", margin: 0 }}>"{t.text}"</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  PRICING                                                      */}
      {/* ============================================================ */}
      <section id="pricing" style={{ padding: "6rem 1.5rem", background: "#f8fafc" }}>
        <div style={{ maxWidth: 950, margin: "0 auto" }}>
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={stagger} style={{ textAlign: "center", marginBottom: "4rem" }}>
            <motion.p variants={fadeUp} style={{ fontSize: "0.85rem", fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.75rem" }}>Pricing</motion.p>
            <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.02em", marginBottom: "1rem" }}>
              100% free to start. Zero monthly fees.
            </motion.h2>
            <motion.p variants={fadeUp} style={{ color: "#64748b", fontSize: "1.15rem" }}>No subscriptions, no hidden costs. You only pay a 15% platform fee when you make a sale.</motion.p>
          </motion.div>

          <div style={{ display: "grid", gridTemplateColumns: "minmax(min(100%, 380px), 520px)", gap: "2rem", justifyContent: "center" }}>
            {PRICING.map((plan, i) => (
              <motion.div
                key={plan.name}
                initial="hidden" whileInView="visible" viewport={{ once: true }}
                variants={scaleIn} transition={{ delay: i * 0.1 }}
                style={{
                  background: plan.highlight ? "linear-gradient(135deg,#0f172a 0%,#1e293b 100%)" : "#fff",
                  color: plan.highlight ? "#fff" : "#0f172a",
                  borderRadius: 24, padding: "2.5rem 2rem",
                  border: plan.highlight ? "1px solid rgba(124,58,237,0.3)" : "1px solid rgba(0,0,0,0.06)",
                  boxShadow: plan.highlight ? "0 20px 60px rgba(15,23,42,0.2)" : "0 4px 20px rgba(0,0,0,0.03)",
                  position: "relative", overflow: "hidden",
                }}
              >
                {plan.highlight && (
                  <div style={{
                    position: "absolute", top: 0, left: 0, right: 0, height: 4,
                    background: "linear-gradient(90deg,#7c3aed,#ec4899,#f59e0b)",
                  }} />
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                  <h3 style={{ fontSize: "1.35rem", fontWeight: 700, margin: 0 }}>{plan.name}</h3>
                  {plan.highlight && (
                    <span style={{
                      background: "linear-gradient(135deg,#7c3aed,#a855f7)", color: "#fff",
                      padding: "0.25rem 0.75rem", borderRadius: 50, fontSize: "0.75rem", fontWeight: 700,
                    }}>Popular</span>
                  )}
                </div>
                <p style={{ opacity: 0.7, marginBottom: "1.5rem", fontSize: "0.9rem" }}>{plan.desc}</p>
                <div style={{ display: "flex", alignItems: "baseline", gap: "0.15rem", marginBottom: "2rem" }}>
                  <span style={{ fontSize: "3.5rem", fontWeight: 800, lineHeight: 1 }}>{plan.price}</span>
                  <span style={{ opacity: 0.6, fontSize: "1rem" }}>{plan.period}</span>
                </div>
                <Link to="/register" style={{
                  display: "block", textAlign: "center", padding: "0.9rem",
                  background: plan.highlight ? "linear-gradient(135deg,#7c3aed,#a855f7)" : "#0f172a",
                  color: "#fff",
                  borderRadius: 12, fontWeight: 700, textDecoration: "none", marginBottom: "2rem",
                  fontSize: "0.95rem",
                  boxShadow: plan.highlight ? "0 8px 25px rgba(124,58,237,0.35)" : "none",
                  transition: "transform 0.2s",
                }}>
                  {plan.cta}
                </Link>
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                  {plan.features.map((f, fi) => (
                    <motion.li
                      key={f}
                      initial={{ opacity: 0, x: -12 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.3 + fi * 0.06, duration: 0.35 }}
                      style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.9rem" }}
                    >
                      <span style={{
                        width: 22, height: 22, borderRadius: "50%",
                        background: plan.highlight ? "linear-gradient(135deg,rgba(124,58,237,0.25),rgba(168,85,247,0.2))" : "rgba(124,58,237,0.08)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: "0.65rem", color: plan.highlight ? "#c084fc" : "#7c3aed", fontWeight: 700, flexShrink: 0,
                      }}>✓</span>
                      <span style={{ opacity: 0.85 }}>{f}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================ */}
      {/*  FINAL CTA                                                    */}
      {/* ============================================================ */}
      <section style={{ padding: "6rem 1.5rem", background: "#fff" }}>
        <motion.div
          initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeIn}
          style={{
            maxWidth: 900, margin: "0 auto", borderRadius: 32,
            background: "linear-gradient(135deg,#7c3aed 0%,#a855f7 30%,#ec4899 70%,#f59e0b 100%)",
            backgroundSize: "300% 300%",
            animation: "gradientShift 8s ease infinite",
            padding: "5rem 3rem", textAlign: "center", position: "relative", overflow: "hidden",
          }}
        >
          {/* Decorative circles */}
          <div style={{ position: "absolute", top: -60, right: -60, width: 200, height: 200, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.15)" }} />
          <div style={{ position: "absolute", bottom: -40, left: -40, width: 150, height: 150, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.1)" }} />
          <div style={{ position: "absolute", top: "50%", left: "50%", width: 300, height: 300, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.08)", transform: "translate(-50%, -50%)" }} />

          {/* Floating decorative elements */}
          <motion.div
            animate={{ y: [0, -12, 0], rotate: [0, 5, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            style={{ position: "absolute", top: "15%", left: "8%", fontSize: "2rem", opacity: 0.3, pointerEvents: "none" }}
          >👕</motion.div>
          <motion.div
            animate={{ y: [0, 10, 0], rotate: [0, -5, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
            style={{ position: "absolute", bottom: "20%", right: "10%", fontSize: "2rem", opacity: 0.3, pointerEvents: "none" }}
          >🎨</motion.div>

          <motion.h2 variants={fadeUp} style={{ fontSize: "clamp(2rem, 4vw, 2.75rem)", fontWeight: 800, color: "#fff", marginBottom: "1rem", letterSpacing: "-0.02em", position: "relative" }}>
            Ready to start your brand?
          </motion.h2>
          <motion.p variants={fadeUp} style={{ color: "rgba(255,255,255,0.9)", fontSize: "1.15rem", maxWidth: 500, margin: "0 auto 2.5rem", lineHeight: 1.6, position: "relative" }}>
            Join hundreds of South African creators already earning with Zomieks. It's 100% free to start — no credit card needed.
          </motion.p>
          <motion.div variants={fadeUp} style={{ position: "relative" }}>
            <motion.div
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.98 }}
              style={{ display: "inline-block" }}
            >
              <Link to="/register" style={{
                display: "inline-flex", alignItems: "center", gap: "0.5rem",
                padding: "1.1rem 3rem", background: "#fff", color: "#7c3aed",
                borderRadius: 14, textDecoration: "none", fontWeight: 700, fontSize: "1.1rem",
                boxShadow: "0 8px 30px rgba(0,0,0,0.2)", transition: "box-shadow 0.3s",
              }}>
                Get started for free <span style={{ transition: "transform 0.2s", display: "inline-block" }}>→</span>
              </Link>
            </motion.div>
          </motion.div>
          <motion.p variants={fadeUp} style={{ color: "rgba(255,255,255,0.65)", fontSize: "0.85rem", marginTop: "1.5rem", position: "relative" }}>
            No credit card required · Setup in under 5 minutes
          </motion.p>
        </motion.div>
      </section>

      {/* ============================================================ */}
      {/*  FOOTER                                                       */}
      {/* ============================================================ */}
      <footer style={{ background: "#0f172a", color: "#fff", padding: "4rem 2rem 2rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          {/* Top */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: "3rem", marginBottom: "3rem", flexWrap: "wrap" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: "linear-gradient(135deg,#7c3aed,#c084fc)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 16 }}>Z</div>
                <span style={{ fontSize: "1.25rem", fontWeight: 800 }}>Zomieks</span>
              </div>
              <p style={{ color: "#94a3b8", lineHeight: 1.7, maxWidth: 300, fontSize: "0.9rem" }}>
                The easiest way to design, launch, and sell custom apparel in South Africa.
              </p>
            </div>
            <div>
              <h4 style={{ fontWeight: 700, marginBottom: "1rem", fontSize: "0.85rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Product</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <a href="#features" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Features</a>
                <a href="#how-it-works" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>How It Works</a>
                <a href="#pricing" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Pricing</a>
              </div>
            </div>
            <div>
              <h4 style={{ fontWeight: 700, marginBottom: "1rem", fontSize: "0.85rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Company</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <Link to="/policies/terms" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Terms</Link>
                <Link to="/policies/privacy" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Privacy</Link>
                <Link to="/policies/refund" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Refund Policy</Link>
              </div>
            </div>
            <div>
              <h4 style={{ fontWeight: 700, marginBottom: "1rem", fontSize: "0.85rem", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Get Started</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <Link to="/register" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Sign Up</Link>
                <Link to="/login" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>Log In</Link>
                <a href="#how-it-works" style={{ color: "#cbd5e1", textDecoration: "none", fontSize: "0.9rem" }}>How It Works</a>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: "rgba(255,255,255,0.08)", marginBottom: "2rem" }} />

          {/* Bottom */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
            <p style={{ color: "#64748b", fontSize: "0.85rem", margin: 0 }}>
              &copy; {new Date().getFullYear()} Zomieks. All rights reserved. Built with{" "}<span className="lulu-heart" onClick={() => setShowLuluEgg(true)} title="psst… click me 🤫">♥</span>{" "}for South African creators.
            </p>
            <div style={{ display: "flex", gap: "1.5rem" }}>
              <span style={{ color: "#64748b", fontSize: "0.85rem" }}>🇿🇦 South Africa</span>
              <span style={{ color: "#64748b", fontSize: "0.85rem" }}>ZAR</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Global animations keyframes — memoized to avoid re-creating */}
      <style>{globalStyles}</style>

      {/* ============================================================ */}
      {/*  LULU EASTER EGG 💕⚖️                                        */}
      {/* ============================================================ */}
      <AnimatePresence>
        {showLuluEgg && (
          <motion.div
            key="lulu-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setShowLuluEgg(false)}
            style={{
              position: "fixed", inset: 0, zIndex: 9999,
              background: "rgba(15,10,30,0.75)",
              backdropFilter: "blur(8px)",
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: "1.5rem",
            }}
          >
            {/* Floating hearts in background */}
            {["💕","💜","🩷","💖","💗","❤️","🩵","💝"].map((h, i) => (
              <span key={i} style={{
                position: "fixed",
                left: `${10 + i * 11}%`,
                bottom: "10%",
                fontSize: `${1.2 + (i % 3) * 0.5}rem`,
                animation: `lulu${i % 3 === 0 ? "Float" : i % 3 === 1 ? "Float2" : "Float3"} ${2.4 + i * 0.35}s ease-out ${i * 0.2}s infinite`,
                pointerEvents: "none",
                userSelect: "none",
              }}>{h}</span>
            ))}

            <motion.div
              initial={{ scale: 0.6, opacity: 0, y: 40 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.7, opacity: 0, y: 20 }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "linear-gradient(135deg,#1e0a3c,#2d0f5e,#1a0a2e)",
                border: "1px solid rgba(196,132,252,0.35)",
                borderRadius: 24,
                padding: "2.5rem 2rem",
                maxWidth: 420,
                width: "100%",
                textAlign: "center",
                boxShadow: "0 0 60px rgba(124,58,237,0.4), 0 0 120px rgba(236,72,153,0.15), inset 0 1px 0 rgba(255,255,255,0.08)",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {/* Corner sparkles */}
              {[["3%","5%"],["92%","5%"],["3%","92%"],["92%","92%"]].map(([l,t], i) => (
                <span key={i} style={{
                  position: "absolute", left: l, top: t, fontSize: "0.9rem",
                  animation: `luluSparkle ${1.4 + i * 0.3}s ease-in-out ${i * 0.25}s infinite`,
                  pointerEvents: "none",
                }}>✨</span>
              ))}

              {/* Big animated heart */}
              <div style={{
                fontSize: "3.8rem",
                animation: "luluHeartBeat 1.4s ease-in-out infinite",
                marginBottom: "0.5rem",
                lineHeight: 1,
              }}>💜</div>

              {/* Title */}
              <h2 style={{
                fontSize: "1.6rem",
                fontWeight: 800,
                color: "#f5f0ff",
                margin: "0.5rem 0 0.25rem",
                letterSpacing: "-0.02em",
                background: "linear-gradient(135deg,#e9d5ff,#f9a8d4,#e9d5ff)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}>Hi Lulu! 🐾</h2>

              {/* Subtitle */}
              <p style={{
                color: "#c084fc",
                fontSize: "0.8rem",
                fontWeight: 600,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                margin: "0 0 1.25rem",
              }}>⚖️ Attorney at Cuteness ⚖️</p>

              {/* Message */}
              <div style={{
                background: "rgba(196,132,252,0.08)",
                border: "1px solid rgba(196,132,252,0.18)",
                borderRadius: 14,
                padding: "1rem 1.25rem",
                marginBottom: "1.25rem",
              }}>
                <p style={{ color: "#e9d5ff", fontSize: "0.95rem", lineHeight: 1.65, margin: 0 }}>
                  You found it! 🥺💕<br />
                  <span style={{ color: "#f9a8d4" }}>This little heart was coded</span><br />
                  with <em>you</em> in mind — the most brilliant,
                  adorable lawyer I know.{" "}
                  <span style={{ color: "#c084fc" }}>May your objections always be sustained</span>{" "}
                  and your coffee always be hot. ☕
                </p>
              </div>

              {/* Law joke */}
              <div style={{
                background: "rgba(249,168,212,0.07)",
                border: "1px solid rgba(249,168,212,0.18)",
                borderRadius: 12,
                padding: "0.75rem 1rem",
                marginBottom: "1.5rem",
              }}>
                <p style={{ color: "#f9a8d4", fontSize: "0.82rem", margin: 0, lineHeight: 1.5 }}>
                  💼 <em>"Counsel for the defence rests — in your arms."</em>
                </p>
              </div>

              {/* Hearts row */}
              <div style={{ fontSize: "1.4rem", marginBottom: "1.5rem", letterSpacing: "0.15em" }}>
                💜🩷💜🩷💜
              </div>

              {/* Close button */}
              <button
                onClick={() => setShowLuluEgg(false)}
                style={{
                  background: "linear-gradient(135deg,#7c3aed,#c084fc)",
                  color: "#fff",
                  border: "none",
                  borderRadius: 50,
                  padding: "0.65rem 2rem",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 20px rgba(124,58,237,0.45)",
                  transition: "transform 0.15s, box-shadow 0.15s",
                  letterSpacing: "0.02em",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "scale(1.06)";
                  e.currentTarget.style.boxShadow = "0 6px 28px rgba(124,58,237,0.65)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "scale(1)";
                  e.currentTarget.style.boxShadow = "0 4px 20px rgba(124,58,237,0.45)";
                }}
              >
                Close 💕
              </button>

              {/* Footer note */}
              <p style={{ color: "rgba(196,132,252,0.45)", fontSize: "0.7rem", marginTop: "1rem", marginBottom: 0 }}>
                made with love · from your favourite dev 🐾
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
