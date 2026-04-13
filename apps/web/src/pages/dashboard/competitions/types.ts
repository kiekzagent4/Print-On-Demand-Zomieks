export type Competition = {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  prize_1st: number;
  prize_2nd: number;
  prize_3rd: number;
};

export type ActiveResponse = {
  competition: Competition | null;
  entrantCount: number;
  recentEntrants: RecentEntrant[];
};

export type RecentEntrant = {
  seller_id: string;
  name: string;
  entered_at: string;
};

export type ProgressData = {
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
  dailyClaims: number;
};

export type DailyChallengeData = {
  challenge: { type: string; label: string; description: string; icon: string };
  date: string;
  claimed: boolean;
  totalDailyClaims: number;
};

export type Entrant = {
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

export type LeaderboardEntry = {
  seller_id: string;
  name: string;
  total_referrals: number;
};

export type WinnerProduct = {
  id: string;
  title: string;
  thumbnail_url: string;
};

export type Winner = {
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

export type PreviousWinnersResponse = {
  winners: Winner[];
};

export type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
};
