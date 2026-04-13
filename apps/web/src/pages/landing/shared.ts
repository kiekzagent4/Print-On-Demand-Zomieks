import { type Variants } from "framer-motion";
import { useState, useEffect, useCallback, useRef } from "react";
import { API_BASE } from "../../lib/api";

/* ------------------------------------------------------------------ */
/*  Animation variants                                                 */
/* ------------------------------------------------------------------ */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 40 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } },
};
export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.6 } },
};
export const stagger: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */
export const HERO_CATEGORIES = [
  { icon: "👕", label: "T-Shirt Design", gradient: "linear-gradient(135deg,#667eea,#764ba2)" },
  { icon: "🏪", label: "Store Builder", gradient: "linear-gradient(135deg,#f093fb,#f5576c)" },
  { icon: "🎨", label: "Brand Kit", gradient: "linear-gradient(135deg,#4facfe,#00f2fe)" },
  { icon: "📊", label: "Analytics", gradient: "linear-gradient(135deg,#43e97b,#38f9d7)" },
  { icon: "🚀", label: "Launch", gradient: "linear-gradient(135deg,#fa709a,#fee140)" },
  { icon: "💳", label: "Payments", gradient: "linear-gradient(135deg,#a18cd1,#fbc2eb)" },
];

export const FEATURES = [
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

export const TESTIMONIALS = [
  { name: "Thabo M.", role: "Streetwear Brand", text: "I launched my merch store in one evening. Already made R2,400 in my first month!", avatar: "TM", color: "#7c3aed", stars: 5 },
  { name: "Naledi K.", role: "Content Creator", text: "The design tool is insanely easy. My followers love the quality of the prints.", avatar: "NK", color: "#2563eb", stars: 5 },
  { name: "Sipho D.", role: "Side Hustler", text: "No inventory risk, no shipping headaches — just pure profit. Zomieks is a game-changer.", avatar: "SD", color: "#059669", stars: 5 },
  { name: "Ayanda P.", role: "Fashion Designer", text: "Finally a platform built for SA creators. The templates are gorgeous and setup took 10 minutes.", avatar: "AP", color: "#d97706", stars: 5 },
  { name: "Lerato N.", role: "Artist", text: "I sell my artwork on t-shirts now. The quality is amazing and my customers love it!", avatar: "LN", color: "#dc2626", stars: 5 },
];

export const SOCIAL_PROOF_ITEMS = [
  "Streetwear brands", "Content creators", "Artists", "Side hustlers",
  "Fashion designers", "Graphic designers", "Illustrators", "Entrepreneurs",
  "Sports teams", "Event organisers", "Schools", "Charities",
];

/* ------------------------------------------------------------------ */
/*  Hero proof: 3-step explainer + worked profit example               */
/* ------------------------------------------------------------------ */
export const HERO_STEPS = [
  {
    n: "1",
    title: "Create your design",
    body: "Drag-and-drop editor. No design skills needed.",
    accent: "#7c3aed",
  },
  {
    n: "2",
    title: "Publish your store",
    body: "Pick a template, set your price, share the link.",
    accent: "#ec4899",
  },
  {
    n: "3",
    title: "We fulfill every order",
    body: "We print, pack and ship to your customer in SA.",
    accent: "#16a34a",
  },
] as const;

/**
 * Worked profit example. Using an unbranded round price so the hero is honest
 * about the maths — sale price minus our base cost minus 15% platform fee on
 * the markup = your take per shirt.
 */
export const HERO_PROFIT_EXAMPLE = {
  salePrice: 350,
  baseCost: 150,
  // Markup = 200; platform fee = 15% of markup = 30; seller take = 170.
  platformFee: 30,
  yourTake: 170,
} as const;

export const PRICING = [
  {
    name: "Free Forever",
    price: "R0",
    period: "/month",
    desc: "Everything you need to start designing and selling",
    features: [
      "Up to 5 product listings",
      "Website builder with all 10 templates",
      "Canvas design studio (Canva-quality)",
      "Full analytics dashboard",
      "SEO & meta tag controls",
      "15% platform fee on markup only",
    ],
    cta: "Start Selling Free",
    highlight: false,
  },
  {
    name: "Pro",
    price: "R299",
    period: "/month",
    desc: "Scale your brand with more products & instant payments",
    features: [
      "Up to 200 product listings",
      "OZOW instant payments",
      "Priority support",
      "All Free features included",
      "10% platform fee on markup only",
      "Billed yearly at R2,990 (save 17%)",
    ],
    cta: "Upgrade to Pro",
    highlight: true,
  },
];

export const FAQ_ITEMS = [
  {
    q: "Is Zomieks really free to use?",
    a: "Yes! Our Free plan costs R0/month with no hidden fees. You can design products, build your store, and start selling immediately. We only earn when you earn — a 15% platform fee on your markup, not your base price.",
  },
  {
    q: "How do I get paid?",
    a: "You earn 85% of the markup you set on each product. Withdraw your profits anytime once your balance reaches R100 — straight to your South African bank account via EFT.",
  },
  {
    q: "What's the print quality like?",
    a: "We use premium DTF (Direct-to-Film) printing — vibrant, wash-resistant, and soft to the touch. Your designs are printed at 300 DPI on high-quality cotton t-shirts.",
  },
  {
    q: "How long does shipping take?",
    a: "Orders are printed and shipped within 2-3 business days. Delivery takes 5-7 business days within South Africa. Every order includes tracking so your customers can follow their package.",
  },
  {
    q: "Can I use my own domain?",
    a: "Pro subscribers can connect a custom domain (like mystore.com) to their Zomieks storefront. Free SSL certificate included. On the Free plan, your store lives at zomieks.com/store/yourname.",
  },
  {
    q: "What payment methods can buyers use?",
    a: "Buyers pay via Ozow — South Africa's leading instant EFT payment gateway. It supports all major SA banks with instant confirmation. No credit card needed.",
  },
];

export const FEATURED_CREATORS = [
  {
    name: "Thabo Designs",
    tagline: "Bold streetwear for the culture",
    avatar: "TD",
    color: "#7c3aed",
    earnings: "R12,400+",
    productCount: 18,
    slug: "thabo-designs",
    products: ["Street Vibes Tee", "Ubuntu Spirit", "Jozi Nights"],
  },
  {
    name: "Naledi Creations",
    tagline: "Art meets fashion, one tee at a time",
    avatar: "NC",
    color: "#2563eb",
    earnings: "R8,200+",
    productCount: 12,
    slug: "naledi-creations",
    products: ["Sunset Dreams", "Abstract Flow", "Cape Colors"],
  },
  {
    name: "Sipho Studio",
    tagline: "Minimalist designs, maximum impact",
    avatar: "SS",
    color: "#059669",
    earnings: "R15,800+",
    productCount: 24,
    slug: "sipho-studio",
    products: ["Clean Lines", "Type Only", "Geo Pattern"],
  },
];

/* ------------------------------------------------------------------ */
/*  Hooks                                                              */
/* ------------------------------------------------------------------ */
export function usePlatformStats() {
  const [stats, setStats] = useState({ creators: 0, productsSold: 0, profitEarned: 0 });
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/public/stats`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data && !cancelled) setStats(data); })
      .catch((err) => { console.error("[landing] stats fetch failed:", err); });
    return () => { cancelled = true; };
  }, []);
  return stats;
}

export function useCountUp(target: number, duration = 1200, startOnView = true): [number, React.RefObject<HTMLDivElement>] {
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

export function useTilt() {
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
