import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type Competition = {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  prize_1st: number;
  prize_2nd: number;
  prize_3rd: number;
};

type ActiveResponse = {
  competition: Competition | null;
  entrantCount: number;
  recentEntrants: RecentEntrant[];
};

type RecentEntrant = {
  seller_id: string;
  name: string;
  entered_at: string;
};

type ProgressData = {
  entered: boolean;
  task_signup: boolean;
  task_design: boolean;
  task_website: boolean;
  task_share_store: boolean;
  task_referrals: boolean;
  task_list_product: boolean;
  bonus_social_share: boolean;
  bonus_sale: boolean;
  bonus_kyc: boolean;
  total_referrals: number;
  is_qualified: boolean;
  totalEntries: number;
};

type Entrant = {
  seller_id: string;
  name: string;
  entered_at: string;
  is_qualified: boolean;
  task_signup: boolean;
  task_design: boolean;
  task_website: boolean;
  task_share_store: boolean;
  task_referrals: boolean;
  task_list_product: boolean;
};

type LeaderboardEntry = {
  seller_id: string;
  name: string;
  total_referrals: number;
};

type WinnerProduct = {
  id: string;
  title: string;
  thumbnail_url: string;
};

type Winner = {
  competition_id: string;
  competition_title: string;
  competition_end_date: string;
  place: number;
  seller_id: string;
  name: string;
  prize_amount: number;
  quote: string;
  store_slug: string;
  store_thumbnail: string;
  featuredProducts: WinnerProduct[];
};

type PreviousWinnersResponse = {
  winners: Winner[];
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function pastelColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 70%, 80%)`;
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* ------------------------------------------------------------------ */
/*  Confetti (Feature 3)                                               */
/* ------------------------------------------------------------------ */

function launchConfetti() {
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
  if (!ctx) return;

  const COLORS = ["#FFD700", "#7c3aed", "#10b981", "#3b82f6", "#ec4899"];
  type Particle = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    color: string;
    rotation: number;
    rotSpeed: number;
    opacity: number;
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

  function frame(now: number) {
    const elapsed = now - start;
    if (elapsed > DURATION) {
      document.body.removeChild(canvas);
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
}

/* ------------------------------------------------------------------ */
/*  Animated Counter Hook                                              */
/* ------------------------------------------------------------------ */

function useCountUp(target: number, duration = 1500): number {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target <= 0) return;
    const start = performance.now();
    let raf: number;
    function tick(now: number) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

export function CompetitionsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  /* State ---------------------------------------------------------- */
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [entrantCount, setEntrantCount] = useState(0);
  const [recentEntrants, setRecentEntrants] = useState<RecentEntrant[]>([]);
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [entrants, setEntrants] = useState<Entrant[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [loading, setLoading] = useState(true);
  const [entering, setEntering] = useState(false);
  const [showAllEntrants, setShowAllEntrants] = useState(false);
  const [refreshingTasks, setRefreshingTasks] = useState(false);
  const [sharingStore, setSharingStore] = useState(false);
  const [sharingSocial, setSharingSocial] = useState(false);

  /* Countdown ------------------------------------------------------- */
  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    totalMs: 0,
  });

  /* Confetti trigger ref ------------------------------------------- */
  const confettiTriggered = useRef(false);

  /* Fetch helpers -------------------------------------------------- */
  const headers = useMemo(() => getAuthHeaders(), []);

  const fetchActive = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/competitions/active`, { headers });
      if (res.ok) {
        const data: ActiveResponse = await res.json();
        setCompetition(data.competition);
        setEntrantCount(data.entrantCount);
        setRecentEntrants(data.recentEntrants ?? []);
      }
    } catch {
      /* silent */
    }
  }, [headers]);

  const fetchProgress = useCallback(
    async (compId: string) => {
      try {
        const res = await fetch(
          `${API_BASE}/competitions/${compId}/my-progress`,
          { headers },
        );
        if (res.ok) {
          const data: ProgressData = await res.json();
          setProgress(data);
        }
      } catch {
        /* silent */
      }
    },
    [headers],
  );

  const fetchEntrants = useCallback(
    async (compId: string) => {
      try {
        const res = await fetch(
          `${API_BASE}/competitions/${compId}/entrants`,
          { headers },
        );
        if (res.ok) {
          const data = await res.json();
          setEntrants(data.entrants ?? []);
        }
      } catch {
        /* silent */
      }
    },
    [headers],
  );

  const fetchLeaderboard = useCallback(
    async (compId: string) => {
      try {
        const res = await fetch(
          `${API_BASE}/competitions/${compId}/leaderboard`,
          { headers },
        );
        if (res.ok) {
          const data = await res.json();
          setLeaderboard(data.leaderboard ?? []);
        }
      } catch {
        /* silent */
      }
    },
    [headers],
  );

  const fetchWinners = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/competitions/previous-winners`, {
        headers,
      });
      if (res.ok) {
        const data: PreviousWinnersResponse = await res.json();
        setWinners(data.winners ?? []);
      }
    } catch {
      /* silent */
    }
  }, [headers]);

  /* Initial load --------------------------------------------------- */
  useEffect(() => {
    (async () => {
      setLoading(true);
      await fetchActive();
      await fetchWinners();
      setLoading(false);
    })();
  }, [fetchActive, fetchWinners]);

  /* When competition loads, fetch supplementary data ---------------- */
  useEffect(() => {
    if (!competition) return;
    fetchProgress(competition.id);
    fetchEntrants(competition.id);
    fetchLeaderboard(competition.id);
  }, [competition, fetchProgress, fetchEntrants, fetchLeaderboard]);

  /* Countdown timer ------------------------------------------------ */
  useEffect(() => {
    if (!competition) return;
    function calcTime() {
      const end = new Date(competition!.end_date).getTime();
      const diff = Math.max(0, end - Date.now());
      setTimeLeft({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
        totalMs: diff,
      });
    }
    calcTime();
    const id = setInterval(calcTime, 1000);
    return () => clearInterval(id);
  }, [competition]);

  /* Confetti on qualification (Feature 3) -------------------------- */
  useEffect(() => {
    if (
      progress?.is_qualified &&
      !confettiTriggered.current &&
      competition &&
      !sessionStorage.getItem(`confetti-${competition.id}`)
    ) {
      confettiTriggered.current = true;
      sessionStorage.setItem(`confetti-${competition.id}`, "1");
      launchConfetti();
    }
  }, [progress?.is_qualified, competition]);

  /* Actions -------------------------------------------------------- */
  async function handleEnter() {
    if (!competition) return;
    setEntering(true);
    try {
      const res = await fetch(
        `${API_BASE}/competitions/${competition.id}/enter`,
        { method: "POST", headers },
      );
      if (res.ok) {
        await fetchActive();
        await fetchProgress(competition.id);
        await fetchEntrants(competition.id);
      }
    } finally {
      setEntering(false);
    }
  }

  async function handleRefreshTasks() {
    if (!competition) return;
    setRefreshingTasks(true);
    try {
      await fetch(
        `${API_BASE}/competitions/${competition.id}/tasks/refresh`,
        { method: "PUT", headers },
      );
      await fetchProgress(competition.id);
    } finally {
      setRefreshingTasks(false);
    }
  }

  async function handleShareStore() {
    if (!competition) return;
    setSharingStore(true);
    try {
      await fetch(
        `${API_BASE}/competitions/${competition.id}/tasks/share-store`,
        { method: "PUT", headers },
      );
      await fetchProgress(competition.id);
    } finally {
      setSharingStore(false);
    }
  }

  async function handleSocialShare() {
    if (!competition) return;
    setSharingSocial(true);
    try {
      await fetch(
        `${API_BASE}/competitions/${competition.id}/tasks/social-share`,
        { method: "PUT", headers },
      );
      await fetchProgress(competition.id);
    } finally {
      setSharingSocial(false);
    }
  }

  /* Derived -------------------------------------------------------- */
  const isEnded = timeLeft.totalMs <= 0 && !!competition;
  const isLastHour = timeLeft.totalMs > 0 && timeLeft.totalMs < 3600000;
  const isLast24h =
    timeLeft.totalMs > 0 && timeLeft.totalMs < 86400000 && !isLastHour;

  const completedSteps = progress
    ? [
        progress.task_signup,
        progress.task_design,
        progress.task_website,
        progress.task_share_store,
        progress.task_referrals,
        progress.task_list_product,
      ].filter(Boolean).length
    : 0;

  const animatedCount = useCountUp(entrantCount);

  const displayEntrants = showAllEntrants ? entrants : entrants.slice(0, 20);

  /* Urgency color -------------------------------------------------- */
  const timerColor = isLastHour
    ? "#ef4444"
    : isLast24h
      ? "#f97316"
      : "#7c3aed";

  /* ================================================================ */
  /*  RENDER                                                           */
  /* ================================================================ */

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 400,
        }}
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          style={{
            width: 48,
            height: 48,
            border: "4px solid #e5e7eb",
            borderTopColor: "#7c3aed",
            borderRadius: "50%",
          }}
        />
      </div>
    );
  }

  /* ---- MODE 2: No active competition ----------------------------- */
  if (!competition) {
    return (
      <div style={{ minHeight: "100vh" }}>
        {/* Animated gradient background */}
        <div
          style={{
            background:
              "linear-gradient(135deg, #7c3aed, #3b82f6, #ec4899, #7c3aed)",
            backgroundSize: "400% 400%",
            animation: "gradientShift 8s ease infinite",
            padding: "120px 20px 80px",
            textAlign: "center",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <style>{`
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
          `}</style>

          {/* Sparkle particles */}
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                width: 12,
                height: 12,
                background: "#FFD700",
                borderRadius: "50%",
                top: `${15 + i * 12}%`,
                left: `${10 + i * 15}%`,
                animation: `sparkle ${2 + i * 0.4}s ease infinite ${i * 0.3}s`,
                boxShadow: "0 0 10px #FFD700",
              }}
            />
          ))}

          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", bounce: 0.5 }}
            style={{ fontSize: 80, marginBottom: 20 }}
          >
            <span
              style={{
                display: "inline-block",
                animation: "floatUp 3s ease-in-out infinite",
              }}
            >
              🏆
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            style={{
              fontSize: 48,
              fontWeight: 800,
              color: "#fff",
              margin: "0 0 16px",
              animation: "pulseGlow 3s ease infinite",
            }}
          >
            Coming Soon
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            style={{
              fontSize: 22,
              color: "rgba(255,255,255,0.9)",
              margin: "0 0 12px",
              fontWeight: 500,
            }}
          >
            Get ready for the next exciting competition!
          </motion.p>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            style={{
              fontSize: 18,
              color: "rgba(255,255,255,0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            Stay tuned for amazing prizes!
            <span
              style={{
                display: "inline-block",
                animation: "sparkle 2s ease infinite",
              }}
            >
              ✨
            </span>
          </motion.p>
        </div>

        {/* Previous Winners */}
        {winners.length > 0 && (
          <WinnerSpotlight winners={winners} navigate={navigate} />
        )}
      </div>
    );
  }

  /* ---- MODE 1: Active Competition -------------------------------- */
  return (
    <div style={{ minHeight: "100vh", paddingBottom: 60 }}>
      <style>{`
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
        @keyframes gradientShift {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>

      {/* ============================================================ */}
      {/*  (A) HERO SECTION                                            */}
      {/* ============================================================ */}
      <div
        className="page-header"
        style={{
          background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)",
          padding: "48px 24px 40px",
          textAlign: "center",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle particle dots */}
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              width: 4,
              height: 4,
              borderRadius: "50%",
              background: "rgba(255,215,0,0.3)",
              top: `${Math.random() * 100}%`,
              left: `${Math.random() * 100}%`,
              animation: `pulseRed ${2 + i * 0.5}s ease infinite`,
            }}
          />
        ))}

        <motion.h1
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            fontSize: 42,
            fontWeight: 900,
            margin: "0 0 8px",
            background: "linear-gradient(90deg, #c084fc, #FFD700, #c084fc)",
            backgroundSize: "200% auto",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            animation: "shimmer 4s linear infinite",
          }}
        >
          {competition.title}
        </motion.h1>

        {competition.description && (
          <p
            style={{
              color: "rgba(255,255,255,0.7)",
              fontSize: 16,
              margin: "0 0 32px",
            }}
          >
            {competition.description}
          </p>
        )}

        {/* Prize Tier Cards */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 20,
            flexWrap: "wrap",
            marginBottom: 32,
          }}
        >
          {[
            {
              place: "1st",
              label: "Gold",
              amount: competition.prize_1st,
              gradient: "linear-gradient(135deg, #FFD700, #FFA500)",
              border: "#FFD700",
              shadow: "0 0 30px rgba(255,215,0,0.4)",
              emoji: "🥇",
            },
            {
              place: "2nd",
              label: "Silver",
              amount: competition.prize_2nd,
              gradient: "linear-gradient(135deg, #C0C0C0, #A0A0A0)",
              border: "#C0C0C0",
              shadow: "0 0 20px rgba(192,192,192,0.3)",
              emoji: "🥈",
            },
            {
              place: "3rd",
              label: "Bronze",
              amount: competition.prize_3rd,
              gradient: "linear-gradient(135deg, #CD7F32, #B8860B)",
              border: "#CD7F32",
              shadow: "0 0 20px rgba(205,127,50,0.3)",
              emoji: "🥉",
            },
          ].map((tier) => (
            <motion.div
              key={tier.place}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              style={{
                background: "rgba(255,255,255,0.08)",
                backdropFilter: "blur(10px)",
                border: `2px solid ${tier.border}`,
                borderRadius: 16,
                padding: "24px 32px",
                minWidth: 160,
                boxShadow: tier.shadow,
                position: "relative",
                overflow: "hidden",
              }}
            >
              {/* Shimmer overlay */}
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)",
                  backgroundSize: "200% 100%",
                  animation: "shimmer 3s linear infinite",
                }}
              />
              <div style={{ fontSize: 32 }}>{tier.emoji}</div>
              <div
                style={{
                  fontSize: 14,
                  color: "rgba(255,255,255,0.6)",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: 1,
                  marginTop: 4,
                }}
              >
                {tier.label} — {tier.place}
              </div>
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  background: tier.gradient,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  marginTop: 4,
                }}
              >
                R{tier.amount?.toLocaleString()}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Enter Button */}
        {progress && !progress.entered && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleEnter}
            disabled={entering}
            style={{
              background: "linear-gradient(135deg, #10b981, #059669)",
              color: "#fff",
              border: "none",
              borderRadius: 12,
              padding: "16px 48px",
              fontSize: 20,
              fontWeight: 700,
              cursor: entering ? "wait" : "pointer",
              animation: "pulseGreen 2s ease infinite",
              opacity: entering ? 0.7 : 1,
            }}
          >
            {entering ? "Entering..." : "Enter Competition 🚀"}
          </motion.button>
        )}

        {progress?.entered && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: "rgba(16,185,129,0.2)",
              border: "1px solid #10b981",
              borderRadius: 8,
              padding: "10px 24px",
              color: "#10b981",
              fontWeight: 600,
            }}
          >
            ✅ You're in! — {progress.totalEntries} entr
            {progress.totalEntries === 1 ? "y" : "ies"}
          </div>
        )}
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 20px" }}>
        {/* ============================================================ */}
        {/*  (B) COUNTDOWN TIMER + (J) Countdown Pulse (Feature 4)      */}
        {/* ============================================================ */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          style={{
            background: isEnded
              ? "linear-gradient(135deg, #dc2626, #991b1b)"
              : isLastHour
                ? "linear-gradient(135deg, #7f1d1d, #dc2626)"
                : isLast24h
                  ? "linear-gradient(135deg, #78350f, #f97316)"
                  : "linear-gradient(135deg, #1e1b4b, #312e81)",
            borderRadius: 16,
            padding: "32px 24px",
            margin: "24px 0",
            textAlign: "center",
            animation: isLastHour
              ? "pulseRed 0.5s ease infinite"
              : isLast24h
                ? "pulseOrange 2s ease infinite"
                : undefined,
          }}
        >
          {isLastHour && !isEnded && (
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ repeat: Infinity, duration: 0.6 }}
              style={{
                background: "rgba(255,0,0,0.3)",
                border: "1px solid #ef4444",
                borderRadius: 8,
                padding: "8px 16px",
                display: "inline-block",
                marginBottom: 16,
                color: "#fca5a5",
                fontWeight: 700,
                fontSize: 16,
              }}
            >
              ⏰ FINAL HOUR! Don't miss out!
            </motion.div>
          )}

          {isLast24h && (
            <div
              style={{
                color: "#fed7aa",
                fontWeight: 600,
                marginBottom: 12,
                fontSize: 15,
              }}
            >
              ⏳ Less than 24 hours remaining!
            </div>
          )}

          {isEnded ? (
            <div
              style={{
                fontSize: 36,
                fontWeight: 800,
                color: "#fff",
              }}
            >
              ⏰ Time's Up!
            </div>
          ) : (
            <>
              <div
                style={{
                  color: "rgba(255,255,255,0.6)",
                  fontSize: 13,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: 2,
                  marginBottom: 16,
                }}
              >
                Competition Ends In
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                {(
                  [
                    ["days", timeLeft.days],
                    ["hours", timeLeft.hours],
                    ["minutes", timeLeft.minutes],
                    ["seconds", timeLeft.seconds],
                  ] as const
                ).map(([label, value], idx) => (
                  <div key={label} style={{ textAlign: "center" }}>
                    {idx > 0 && (
                      <span
                        style={{
                          color: timerColor,
                          fontSize: 36,
                          fontWeight: 700,
                          position: "relative",
                          top: -18,
                          marginRight: 4,
                        }}
                      >
                        :
                      </span>
                    )}
                    <div
                      style={{
                        display: "inline-block",
                        background: "rgba(0,0,0,0.4)",
                        borderRadius: 12,
                        padding: "12px 18px",
                        minWidth: 80,
                        border: `2px solid ${timerColor}40`,
                        animation: isLastHour
                          ? "pulseRed 0.5s ease infinite"
                          : undefined,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 40,
                          fontWeight: 800,
                          color: timerColor === "#7c3aed" ? "#fff" : timerColor,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {String(value).padStart(2, "0")}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "rgba(255,255,255,0.5)",
                          textTransform: "uppercase",
                          letterSpacing: 1,
                          marginTop: 4,
                        }}
                      >
                        {label}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </motion.div>

        {/* ============================================================ */}
        {/*  (C) LIVE PROGRESS TRACKER (Feature 1)                      */}
        {/* ============================================================ */}
        {progress?.entered && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            style={{
              background: "#fff",
              borderRadius: 16,
              padding: 32,
              margin: "24px 0",
              boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 24,
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
                Your Progress
              </h2>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={handleRefreshTasks}
                  disabled={refreshingTasks}
                  style={{
                    background: "#f3f4f6",
                    border: "1px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "8px 16px",
                    fontSize: 13,
                    cursor: refreshingTasks ? "wait" : "pointer",
                    fontWeight: 500,
                  }}
                >
                  {refreshingTasks ? "Refreshing..." : "🔄 Refresh Progress"}
                </button>
              </div>
            </div>

            {/* Progress bar */}
            <div
              style={{
                background: "#e5e7eb",
                borderRadius: 100,
                height: 10,
                marginBottom: 32,
                overflow: "hidden",
              }}
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{
                  width: `${(completedSteps / 6) * 100}%`,
                }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                style={{
                  height: "100%",
                  background:
                    completedSteps === 6
                      ? "linear-gradient(90deg, #10b981, #059669)"
                      : "linear-gradient(90deg, #7c3aed, #c084fc)",
                  borderRadius: 100,
                }}
              />
            </div>

            {/* Stepper */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                position: "relative",
                flexWrap: "wrap",
                gap: "16px 0",
              }}
            >
              {/* Connecting line */}
              <div
                style={{
                  position: "absolute",
                  top: 20,
                  left: "8%",
                  right: "8%",
                  height: 3,
                  background: "#e5e7eb",
                  zIndex: 0,
                  display: "var(--step-line, block)",
                }}
              />

              {(
                [
                  {
                    done: progress.task_signup,
                    label: "Sign Up",
                    icon: "✅",
                    link: null as string | null,
                    action: null as string | null,
                  },
                  {
                    done: progress.task_design,
                    label: "Create a Design",
                    icon: "🎨",
                    link: "/dashboard/products/design",
                    action: null,
                  },
                  {
                    done: progress.task_website,
                    label: "Build Website",
                    icon: "🌐",
                    link: "/dashboard/storefront",
                    action: null,
                  },
                  {
                    done: progress.task_share_store,
                    label: "Share Your Store",
                    icon: "📤",
                    link: null,
                    action: "share-store",
                  },
                  {
                    done: progress.task_referrals,
                    label: "Refer 3 People",
                    icon: "👥",
                    link: null,
                    action: null,
                  },
                  {
                    done: progress.task_list_product,
                    label: "List a Product",
                    icon: "📦",
                    link: "/dashboard/products",
                    action: null,
                  },
                ]
              ).map((step, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    flex: "1 1 16%",
                    minWidth: 90,
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  <motion.div
                    whileHover={{ scale: 1.1 }}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: step.done ? 20 : 16,
                      fontWeight: 700,
                      background: step.done
                        ? "linear-gradient(135deg, #10b981, #059669)"
                        : "#f3f4f6",
                      color: step.done ? "#fff" : "#9ca3af",
                      border: step.done
                        ? "3px solid #059669"
                        : "3px solid #e5e7eb",
                      cursor:
                        step.link || step.action === "share-store"
                          ? "pointer"
                          : "default",
                      marginBottom: 8,
                    }}
                    onClick={() => {
                      if (step.link) navigate(step.link);
                      if (
                        step.action === "share-store" &&
                        !step.done
                      )
                        handleShareStore();
                    }}
                  >
                    {step.done ? "✓" : step.icon}
                  </motion.div>

                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: step.done ? "#059669" : "#6b7280",
                      textAlign: "center",
                      lineHeight: 1.3,
                    }}
                  >
                    {step.label}
                  </span>

                  {step.link && !step.done && (
                    <button
                      onClick={() => navigate(step.link!)}
                      style={{
                        marginTop: 4,
                        background: "none",
                        border: "none",
                        color: "#7c3aed",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                        textDecoration: "underline",
                        padding: 0,
                      }}
                    >
                      Go →
                    </button>
                  )}

                  {step.action === "share-store" && !step.done && (
                    <button
                      onClick={handleShareStore}
                      disabled={sharingStore}
                      style={{
                        marginTop: 4,
                        background: "#7c3aed",
                        border: "none",
                        color: "#fff",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: sharingStore ? "wait" : "pointer",
                        padding: "4px 10px",
                        borderRadius: 6,
                      }}
                    >
                      {sharingStore ? "..." : "Share Now"}
                    </button>
                  )}
                </div>
              ))}
            </div>

            {progress.is_qualified && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{
                  marginTop: 24,
                  background: "linear-gradient(135deg, #ecfdf5, #d1fae5)",
                  border: "2px solid #10b981",
                  borderRadius: 12,
                  padding: "16px 24px",
                  textAlign: "center",
                }}
              >
                <span style={{ fontSize: 24 }}>🎉</span>
                <span
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: "#059669",
                    marginLeft: 8,
                  }}
                >
                  You're Fully Qualified! All tasks complete!
                </span>
              </motion.div>
            )}
          </motion.div>
        )}

        {/* ============================================================ */}
        {/*  (D) SOCIAL PROOF COUNTER (Feature 5)                       */}
        {/* ============================================================ */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          style={{
            background: "linear-gradient(135deg, #fef3c7, #fde68a)",
            borderRadius: 16,
            padding: "24px 24px 16px",
            margin: "24px 0",
            textAlign: "center",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              fontSize: 32,
              fontWeight: 800,
              color: "#92400e",
            }}
          >
            🔥 {animatedCount} sellers have entered!
          </div>

          {/* Marquee ticker */}
          {recentEntrants.length > 0 && (
            <div
              style={{
                marginTop: 16,
                overflow: "hidden",
                height: 28,
                position: "relative",
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: 32,
                  whiteSpace: "nowrap",
                  animation: `marquee ${Math.max(10, recentEntrants.length * 3)}s linear infinite`,
                }}
              >
                {[...recentEntrants, ...recentEntrants].map((e, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: 14,
                      color: "#78350f",
                      fontWeight: 500,
                    }}
                  >
                    {e.name} just joined! 🎉
                  </span>
                ))}
              </div>
            </div>
          )}
        </motion.div>

        {/* ============================================================ */}
        {/*  (E) REFERRAL LEADERBOARD (Feature 2)                       */}
        {/* ============================================================ */}
        {leaderboard.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.55 }}
            style={{
              background: "#fff",
              borderRadius: 16,
              padding: 32,
              margin: "24px 0",
              boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
            }}
          >
            <h2
              style={{
                margin: "0 0 20px",
                fontSize: 22,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              🏆 Referral Leaderboard 🏆
            </h2>

            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 14,
                }}
              >
                <thead>
                  <tr
                    style={{
                      borderBottom: "2px solid #e5e7eb",
                      textAlign: "left",
                    }}
                  >
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>
                      Rank
                    </th>
                    <th style={{ padding: "10px 12px", fontWeight: 600 }}>
                      Seller
                    </th>
                    <th
                      style={{
                        padding: "10px 12px",
                        fontWeight: 600,
                        textAlign: "right",
                      }}
                    >
                      Referrals
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.slice(0, 10).map((entry, idx) => {
                    const isMe = entry.seller_id === user?.id;
                    const rankEmoji =
                      idx === 0
                        ? "🥇"
                        : idx === 1
                          ? "🥈"
                          : idx === 2
                            ? "🥉"
                            : null;
                    return (
                      <tr
                        key={entry.seller_id}
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          background: isMe
                            ? "linear-gradient(90deg, #ede9fe, #f5f3ff)"
                            : undefined,
                          fontWeight: isMe ? 700 : 400,
                        }}
                      >
                        <td style={{ padding: "10px 12px" }}>
                          {rankEmoji ?? idx + 1}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          {entry.name}
                          {isMe && (
                            <span
                              style={{
                                marginLeft: 8,
                                background: "#7c3aed",
                                color: "#fff",
                                padding: "2px 8px",
                                borderRadius: 4,
                                fontSize: 11,
                                fontWeight: 600,
                              }}
                            >
                              YOU
                            </span>
                          )}
                        </td>
                        <td
                          style={{
                            padding: "10px 12px",
                            textAlign: "right",
                            fontWeight: 700,
                            color: "#7c3aed",
                          }}
                        >
                          {entry.total_referrals}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p
              style={{
                margin: "16px 0 0",
                fontSize: 13,
                color: "#6b7280",
                fontStyle: "italic",
              }}
            >
              Each referral beyond 3 = +1 bonus entry!
            </p>
          </motion.div>
        )}

        {/* ============================================================ */}
        {/*  (F) BONUS ENTRY TASKS (Feature 7)                          */}
        {/* ============================================================ */}
        {progress?.entered && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            style={{ margin: "24px 0" }}
          >
            <h2
              style={{
                margin: "0 0 16px",
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              🎁 Bonus Entries
            </h2>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: 16,
              }}
            >
              {/* Social Share */}
              <motion.div
                whileHover={{ y: -4 }}
                style={{
                  background: "#fff",
                  borderRadius: 16,
                  padding: 24,
                  boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
                  border: progress.bonus_social_share
                    ? "2px solid #10b981"
                    : "2px solid #e5e7eb",
                }}
              >
                <div style={{ fontSize: 32, marginBottom: 8 }}>📱</div>
                <h3
                  style={{
                    margin: "0 0 4px",
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  Share on Social Media
                </h3>
                <div
                  style={{
                    color: "#7c3aed",
                    fontWeight: 700,
                    fontSize: 14,
                    marginBottom: 12,
                  }}
                >
                  +1 bonus entry
                </div>
                {progress.bonus_social_share ? (
                  <div
                    style={{
                      color: "#10b981",
                      fontWeight: 600,
                      fontSize: 14,
                    }}
                  >
                    ✅ Completed!
                  </div>
                ) : (
                  <button
                    onClick={handleSocialShare}
                    disabled={sharingSocial}
                    style={{
                      background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                      color: "#fff",
                      border: "none",
                      borderRadius: 8,
                      padding: "8px 20px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: sharingSocial ? "wait" : "pointer",
                      opacity: sharingSocial ? 0.7 : 1,
                    }}
                  >
                    {sharingSocial ? "Sharing..." : "I Shared! 🎉"}
                  </button>
                )}
              </motion.div>

              {/* Make a Sale */}
              <motion.div
                whileHover={{ y: -4 }}
                style={{
                  background: "#fff",
                  borderRadius: 16,
                  padding: 24,
                  boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
                  border: progress.bonus_sale
                    ? "2px solid #10b981"
                    : "2px solid #e5e7eb",
                }}
              >
                <div style={{ fontSize: 32, marginBottom: 8 }}>💰</div>
                <h3
                  style={{
                    margin: "0 0 4px",
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  Make a Sale
                </h3>
                <div
                  style={{
                    color: "#7c3aed",
                    fontWeight: 700,
                    fontSize: 14,
                    marginBottom: 12,
                  }}
                >
                  +2 bonus entries
                </div>
                <div
                  style={{
                    color: progress.bonus_sale ? "#10b981" : "#9ca3af",
                    fontWeight: 600,
                    fontSize: 14,
                  }}
                >
                  {progress.bonus_sale
                    ? "✅ Completed!"
                    : "Auto-detected when you make a sale"}
                </div>
              </motion.div>

              {/* Complete KYC */}
              <motion.div
                whileHover={{ y: -4 }}
                style={{
                  background: "#fff",
                  borderRadius: 16,
                  padding: 24,
                  boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
                  border: progress.bonus_kyc
                    ? "2px solid #10b981"
                    : "2px solid #e5e7eb",
                }}
              >
                <div style={{ fontSize: 32, marginBottom: 8 }}>🛡️</div>
                <h3
                  style={{
                    margin: "0 0 4px",
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  Complete KYC
                </h3>
                <div
                  style={{
                    color: "#7c3aed",
                    fontWeight: 700,
                    fontSize: 14,
                    marginBottom: 12,
                  }}
                >
                  +1 bonus entry
                </div>
                {progress.bonus_kyc ? (
                  <div
                    style={{
                      color: "#10b981",
                      fontWeight: 600,
                      fontSize: 14,
                    }}
                  >
                    ✅ Completed!
                  </div>
                ) : (
                  <button
                    onClick={() => navigate("/dashboard/kyc")}
                    style={{
                      background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                      color: "#fff",
                      border: "none",
                      borderRadius: 8,
                      padding: "8px 20px",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Complete KYC →
                  </button>
                )}
              </motion.div>
            </div>
          </motion.div>
        )}

        {/* ============================================================ */}
        {/*  (G) ENTRANTS LIST WITH ANIMATED CARDS (Feature 9)          */}
        {/* ============================================================ */}
        {entrants.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
            style={{ margin: "24px 0" }}
          >
            <h2
              style={{
                margin: "0 0 16px",
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              Who's Competing?
            </h2>

            <motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.05 } },
              }}
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fill, minmax(200px, 1fr))",
                gap: 16,
              }}
            >
              <AnimatePresence>
                {displayEntrants.map((e) => (
                  <motion.div
                    key={e.seller_id}
                    variants={{
                      hidden: { opacity: 0, scale: 0.8 },
                      visible: { opacity: 1, scale: 1 },
                    }}
                    layout
                    style={{
                      background: "#fff",
                      borderRadius: 14,
                      padding: 20,
                      boxShadow: "0 2px 12px rgba(0,0,0,0.05)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      textAlign: "center",
                      border: e.is_qualified
                        ? "2px solid #10b981"
                        : "1px solid #f3f4f6",
                    }}
                  >
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: "50%",
                        background: pastelColor(e.name),
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 18,
                        fontWeight: 700,
                        color: "#374151",
                        marginBottom: 10,
                      }}
                    >
                      {initials(e.name)}
                    </div>

                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        color: "#111827",
                        marginBottom: 4,
                      }}
                    >
                      {e.name}
                    </div>

                    <div
                      style={{
                        fontSize: 12,
                        color: "#9ca3af",
                        marginBottom: 8,
                      }}
                    >
                      Joined {formatDate(e.entered_at)}
                    </div>

                    {e.is_qualified && (
                      <span
                        style={{
                          background: "linear-gradient(135deg, #10b981, #059669)",
                          color: "#fff",
                          padding: "3px 10px",
                          borderRadius: 20,
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        ✅ Qualified
                      </span>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>

            {entrants.length > 20 && !showAllEntrants && (
              <div style={{ textAlign: "center", marginTop: 20 }}>
                <button
                  onClick={() => setShowAllEntrants(true)}
                  style={{
                    background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                    color: "#fff",
                    border: "none",
                    borderRadius: 10,
                    padding: "10px 28px",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Show All ({entrants.length} entrants)
                </button>
              </div>
            )}
          </motion.div>
        )}

        {/* ============================================================ */}
        {/*  (H) WINNER SPOTLIGHT (Feature 6 — ENHANCED)                */}
        {/* ============================================================ */}
        {winners.length > 0 && (
          <WinnerSpotlight winners={winners} navigate={navigate} />
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Winner Spotlight Sub-Component                                     */
/* ================================================================== */

function WinnerSpotlight({
  winners,
  navigate,
}: {
  winners: Winner[];
  navigate: ReturnType<typeof useNavigate>;
}) {
  /* Group winners by competition */
  const grouped = useMemo(() => {
    const map = new Map<
      string,
      { title: string; date: string; winners: Winner[] }
    >();
    for (const w of winners) {
      const key = w.competition_id;
      if (!map.has(key)) {
        map.set(key, {
          title: w.competition_title,
          date: w.competition_end_date,
          winners: [],
        });
      }
      map.get(key)!.winners.push(w);
    }
    /* Sort winners within each group by place */
    for (const group of map.values()) {
      group.winners.sort((a, b) => a.place - b.place);
    }
    return Array.from(map.values());
  }, [winners]);

  const borderColors: Record<number, string> = {
    1: "#FFD700",
    2: "#C0C0C0",
    3: "#CD7F32",
  };

  const placeLabels: Record<number, string> = {
    1: "🥇 1st Place",
    2: "🥈 2nd Place",
    3: "🥉 3rd Place",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.7 }}
      style={{
        margin: "40px 0",
        padding: "0 20px",
        maxWidth: 1100,
        marginLeft: "auto",
        marginRight: "auto",
      }}
    >
      <h2
        style={{
          fontSize: 28,
          fontWeight: 800,
          textAlign: "center",
          margin: "0 0 32px",
          background: "linear-gradient(90deg, #7c3aed, #FFD700)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >
        🏆 Previous Winners 🏆
      </h2>

      {grouped.map((group, gIdx) => (
        <div key={gIdx} style={{ marginBottom: 48 }}>
          <div
            style={{
              textAlign: "center",
              marginBottom: 20,
            }}
          >
            <h3
              style={{
                margin: "0 0 4px",
                fontSize: 20,
                fontWeight: 700,
                color: "#1f2937",
              }}
            >
              {group.title}
            </h3>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                color: "#6b7280",
              }}
            >
              Ended {formatDate(group.date)}
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(280px, 1fr))",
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
                  boxShadow:
                    w.place === 1
                      ? "0 8px 32px rgba(255,215,0,0.2)"
                      : "0 4px 16px rgba(0,0,0,0.06)",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color:
                      borderColors[w.place] ??
                      "#6b7280",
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

                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    color: "#111827",
                    marginBottom: 4,
                  }}
                >
                  {w.name}
                </div>

                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    background:
                      "linear-gradient(90deg, #FFD700, #f59e0b)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    marginBottom: 8,
                  }}
                >
                  R{w.prize_amount?.toLocaleString()}
                </div>

                {w.quote && (
                  <p
                    style={{
                      margin: "0 0 16px",
                      fontSize: 13,
                      color: "#6b7280",
                      fontStyle: "italic",
                    }}
                  >
                    "{w.quote}"
                  </p>
                )}

                {/* 1st place enhanced spotlight: store + products */}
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
                          background:
                            "linear-gradient(135deg, #FFD700, #f59e0b)",
                          color: "#78350f",
                          border: "none",
                          borderRadius: 10,
                          padding: "10px 24px",
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Visit Store →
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
