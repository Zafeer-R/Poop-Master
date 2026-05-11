import { supabase } from "@/src/lib/supabase";

export type PointCategory = "pet" | "house";

export type CategoryLeaderboardRow = {
  user_id: string;
  user_name: string;
  point_category: PointCategory;
  month: number;
  year: number;
  total_points: number | string;
  chores_completed: number;
  ad_hoc_points: number | string;
  waiver_deductions: number | string;
  vote_penalties: number | string;
  rank: number;
};

export type UserCategoryStatsRow = {
  user_id: string;
  user_name: string;
  point_category: PointCategory;
  month: number;
  year: number;
  monthly_points: number | string;
  all_time_points: number | string;
  monthly_chores_completed: number;
  all_time_chores_completed: number;
  monthly_ad_hoc_points: number | string;
  all_time_ad_hoc_points: number | string;
  monthly_waiver_deductions: number | string;
  all_time_waiver_deductions: number | string;
  monthly_vote_penalties: number | string;
  all_time_vote_penalties: number | string;
};

export async function getCategoryMonthlyLeaderboard(
  pointCategory: PointCategory,
  date = new Date()
) {
  const { data, error } = await supabase.rpc("get_category_monthly_leaderboard", {
    p_month: date.getMonth() + 1,
    p_point_category: pointCategory,
    p_year: date.getFullYear()
  });

  if (error) {
    throw error;
  }

  return (data ?? []) as CategoryLeaderboardRow[];
}

export async function getUserCategoryStats(
  userId: string,
  pointCategory: PointCategory,
  date = new Date()
) {
  const { data, error } = await supabase.rpc("get_user_category_stats", {
    p_month: date.getMonth() + 1,
    p_point_category: pointCategory,
    p_user_id: userId,
    p_year: date.getFullYear()
  });

  if (error) {
    throw error;
  }

  return ((data ?? []) as UserCategoryStatsRow[])[0] ?? null;
}

export function toPoints(value: number | string | null | undefined) {
  return Number(value ?? 0);
}
