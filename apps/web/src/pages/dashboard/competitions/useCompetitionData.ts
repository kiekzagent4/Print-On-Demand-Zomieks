import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { API_BASE } from "../../../lib/api";
import { useAuth } from "../../../context/AuthContext";
import { useToast } from "../../../components/Toast";
import { buildHeaders, launchConfetti } from "./helpers";
import type {
  Competition,
  ActiveResponse,
  ProgressData,
  PreviousWinnersResponse,
  Entrant,
  LeaderboardEntry,
  RecentEntrant,
  Winner,
  DailyChallengeData,
} from "./types";

export function useCompetitionData() {
  const { user } = useAuth();
  const { addToast } = useToast();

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
  const [refreshingTasks, setRefreshingTasks] = useState(false);
  const [sharingStore, setSharingStore] = useState(false);
  const [sharingSocial, setSharingSocial] = useState(false);
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallengeData | null>(null);
  const [claimingDaily, setClaimingDaily] = useState(false);

  /* Confetti cleanup ref ------------------------------------------ */
  const confettiTriggered = useRef(false);
  const confettiCleanup = useRef<(() => void) | null>(null);

  /* Headers reactive to user -------------------------------------- */
  const headers = useMemo(() => buildHeaders(user), [user]);

  /* Fetch helpers ------------------------------------------------- */
  const fetchActive = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/competitions/active`, { headers });
      if (res.ok) {
        const data: ActiveResponse = await res.json();
        setCompetition(data.competition);
        setEntrantCount(data.entrantCount);
        setRecentEntrants(data.recentEntrants ?? []);
      } else if (res.status === 401) {
        addToast("Session expired. Please log in again.", "error");
      }
    } catch {
      addToast("Failed to load competition data. Please try again.", "error");
    }
  }, [headers, addToast]);

  const fetchProgress = useCallback(
    async (compId: string) => {
      try {
        const res = await fetch(`${API_BASE}/competitions/${compId}/my-progress`, { headers });
        if (res.ok) {
          const data: ProgressData = await res.json();
          setProgress(data);
        }
      } catch {
        addToast("Failed to load your progress.", "warning");
      }
    },
    [headers, addToast],
  );

  const fetchEntrants = useCallback(
    async (compId: string) => {
      try {
        const res = await fetch(`${API_BASE}/competitions/${compId}/entrants`, { headers });
        if (res.ok) {
          const data = await res.json();
          setEntrants(data.entrants ?? []);
        }
      } catch {
        /* Non-critical — silent */
      }
    },
    [headers],
  );

  const fetchLeaderboard = useCallback(
    async (compId: string) => {
      try {
        const res = await fetch(`${API_BASE}/competitions/${compId}/leaderboard`, { headers });
        if (res.ok) {
          const data = await res.json();
          setLeaderboard(data.leaderboard ?? []);
        }
      } catch {
        /* Non-critical — silent */
      }
    },
    [headers],
  );

  const fetchWinners = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/competitions/previous-winners`, { headers });
      if (res.ok) {
        const data: PreviousWinnersResponse = await res.json();
        setWinners(data.winners ?? []);
      }
    } catch {
      /* Non-critical — silent */
    }
  }, [headers]);

  /* Initial load (parallel) --------------------------------------- */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await Promise.all([fetchActive(), fetchWinners()]);
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [fetchActive, fetchWinners]);

  /* When competition loads, fetch supplementary data --------------- */
  useEffect(() => {
    if (!competition) return;
    fetchProgress(competition.id);
    fetchEntrants(competition.id);
    fetchLeaderboard(competition.id);
    // Fetch daily challenge
    fetch(`${API_BASE}/competitions/${competition.id}/daily-challenge`, { headers })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setDailyChallenge(data); })
      .catch(() => {});
  }, [competition, fetchProgress, fetchEntrants, fetchLeaderboard, headers]);

  /* Confetti on qualification (Feature 3) with cleanup ------------ */
  useEffect(() => {
    if (
      progress?.is_qualified &&
      !confettiTriggered.current &&
      competition &&
      !sessionStorage.getItem(`confetti-${competition.id}`)
    ) {
      confettiTriggered.current = true;
      sessionStorage.setItem(`confetti-${competition.id}`, "1");
      confettiCleanup.current = launchConfetti();
    }
    return () => {
      if (confettiCleanup.current) {
        confettiCleanup.current();
        confettiCleanup.current = null;
      }
    };
  }, [progress?.is_qualified, competition]);

  /* Actions ------------------------------------------------------- */
  async function handleEnter() {
    if (!competition) return;
    setEntering(true);
    try {
      const res = await fetch(`${API_BASE}/competitions/${competition.id}/enter`, {
        method: "POST",
        headers,
      });
      if (res.ok) {
        addToast("You've entered the competition!", "success");
        await fetchActive();
        await fetchProgress(competition.id);
        await fetchEntrants(competition.id);
      } else {
        const body = await res.json().catch(() => null);
        addToast(body?.message ?? "Failed to enter competition.", "error");
      }
    } catch {
      addToast("Network error. Please try again.", "error");
    } finally {
      setEntering(false);
    }
  }

  async function handleRefreshTasks() {
    if (!competition) return;
    setRefreshingTasks(true);
    try {
      const res = await fetch(`${API_BASE}/competitions/${competition.id}/tasks/refresh`, {
        method: "PUT",
        headers,
      });
      if (res.ok) {
        addToast("Progress refreshed!", "success");
      }
      await fetchProgress(competition.id);
    } catch {
      addToast("Failed to refresh tasks.", "error");
    } finally {
      setRefreshingTasks(false);
    }
  }

  async function handleShareStore() {
    if (!competition) return;
    setSharingStore(true);
    try {
      await fetch(`${API_BASE}/competitions/${competition.id}/tasks/share-store`, {
        method: "PUT",
        headers,
      });
      await fetchProgress(competition.id);
    } catch {
      addToast("Failed to record share.", "error");
    } finally {
      setSharingStore(false);
    }
  }

  async function handleSocialShare() {
    if (!competition) return;
    setSharingSocial(true);
    try {
      await fetch(`${API_BASE}/competitions/${competition.id}/tasks/social-share`, {
        method: "PUT",
        headers,
      });
      await fetchProgress(competition.id);
    } catch {
      addToast("Failed to record social share.", "error");
    } finally {
      setSharingSocial(false);
    }
  }

  async function handleClaimDaily() {
    if (!competition || claimingDaily) return;
    setClaimingDaily(true);
    try {
      const res = await fetch(`${API_BASE}/competitions/${competition.id}/daily-challenge/claim`, {
        method: "POST",
        headers,
      });
      if (res.ok) {
        const data = await res.json();
        setDailyChallenge((prev) => prev ? { ...prev, claimed: true, totalDailyClaims: data.totalDailyClaims } : prev);
        addToast("Daily entry claimed! +1 bonus entry", "success");
        fetchProgress(competition.id);
      } else {
        const err = await res.json().catch(() => ({}));
        addToast((err as { error?: string }).error || "Could not claim daily entry", "warning");
      }
    } catch {
      addToast("Failed to claim daily entry", "error");
    } finally {
      setClaimingDaily(false);
    }
  }

  return {
    user,
    competition,
    entrantCount,
    recentEntrants,
    progress,
    entrants,
    leaderboard,
    winners,
    loading,
    entering,
    refreshingTasks,
    sharingStore,
    sharingSocial,
    dailyChallenge,
    claimingDaily,
    handleEnter,
    handleRefreshTasks,
    handleShareStore,
    handleSocialShare,
    handleClaimDaily,
  };
}
