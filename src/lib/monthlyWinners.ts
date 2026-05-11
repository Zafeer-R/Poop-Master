import { supabase } from "@/src/lib/supabase";

export type MonthlyWinnerRow = {
  user_id: string;
  user_name: string;
  point_category: "pet" | "house";
  title: string;
  month: number;
  year: number;
  winning_points: number | string;
  is_shared_win: boolean;
  reward_note?: string | null;
  created_at?: string;
};

export async function getMonthlyWinners(date = new Date()) {
  const { data, error } = await supabase.rpc("get_monthly_winners", {
    p_month: date.getMonth() + 1,
    p_year: date.getFullYear()
  });

  if (error) {
    throw error;
  }

  return (data ?? []) as MonthlyWinnerRow[];
}

export async function closeMonthlyCategory(
  pointCategory: "pet" | "house",
  date = new Date(),
  rewardNote?: string
) {
  const { data, error } = await supabase.rpc("close_monthly_category", {
    p_month: date.getMonth() + 1,
    p_point_category: pointCategory,
    p_reward_note: rewardNote?.trim() || null,
    p_year: date.getFullYear()
  });

  if (error) {
    throw error;
  }

  return (data ?? []) as MonthlyWinnerRow[];
}
