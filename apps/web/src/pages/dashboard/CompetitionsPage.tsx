import { useNavigate } from "react-router-dom";
import { SkeletonDashboard } from "../../components/Skeleton";
import {
  ComingSoon,
  HeroSection,
  CountdownTimer,
  ProgressTracker,
  SocialProofCounter,
  ReferralLeaderboard,
  BonusEntryTasks,
  EntrantsGrid,
  WinnerSpotlight,
  SellerStatsCard,
  useCompetitionData,
  useCountdown,
  SHARED_KEYFRAMES,
} from "./competitions";
import { DailyChallenge } from "./competitions/DailyChallenge";

/* ================================================================== */
/*  Main Component                                                     */
/* ================================================================== */

export function CompetitionsPage() {
  const navigate = useNavigate();

  const {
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
    handleEnter,
    handleRefreshTasks,
    handleShareStore,
    handleSocialShare,
    dailyChallenge,
    claimingDaily,
    handleClaimDaily,
  } = useCompetitionData();

  const timeLeft = useCountdown(competition?.end_date ?? null);

  /* ================================================================ */
  /*  RENDER                                                           */
  /* ================================================================ */

  if (loading) return <SkeletonDashboard />;

  if (!competition) {
    return <ComingSoon winners={winners} navigate={navigate} />;
  }

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 80 }}>
      <style>{SHARED_KEYFRAMES}</style>

      <HeroSection
        competition={competition}
        progress={progress}
        entering={entering}
        onEnter={handleEnter}
      />

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 20px" }}>
        <CountdownTimer timeLeft={timeLeft} />

        <SellerStatsCard entrantCount={entrantCount} progress={progress} />

        {progress?.entered && (
          <ProgressTracker
            progress={progress}
            refreshingTasks={refreshingTasks}
            sharingStore={sharingStore}
            onRefreshTasks={handleRefreshTasks}
            onShareStore={handleShareStore}
            navigate={navigate}
          />
        )}

        {progress?.entered && dailyChallenge && (
          <DailyChallenge
            challenge={dailyChallenge.challenge}
            claimed={dailyChallenge.claimed}
            totalDailyClaims={dailyChallenge.totalDailyClaims}
            claiming={claimingDaily}
            onClaim={handleClaimDaily}
          />
        )}

        <SocialProofCounter entrantCount={entrantCount} recentEntrants={recentEntrants} />

        <ReferralLeaderboard leaderboard={leaderboard} userId={user?.id} />

        {progress?.entered && (
          <BonusEntryTasks
            progress={progress}
            sharingSocial={sharingSocial}
            onSocialShare={handleSocialShare}
            navigate={navigate}
          />
        )}

        <EntrantsGrid entrants={entrants} />

        {winners.length > 0 && <WinnerSpotlight winners={winners} navigate={navigate} />}
      </div>
    </div>
  );
}
