import { type PointCategory } from "@/src/lib/categoryLedger";

export type MonthlyWinnerCandidate = {
  userId: string;
  userName: string;
  totalPoints: number;
  choresCompleted: number;
  litterCleanCompletions: number;
  kitchenCleanupCompletions: number;
};

export type MockMonthlyLedgerRow = {
  userId: string;
  userName: string;
  pointCategory: PointCategory;
  points: number;
  transactionType: "chore_award" | "waiver_deduction" | "vote_penalty";
  choreName?: string;
};

export type MonthlyCategoryCloseout = {
  pointCategory: PointCategory;
  title: "Poop Master" | "House Champion";
  scores: MonthlyWinnerCandidate[];
  winners: MonthlyWinnerCandidate[];
  isSharedWin: boolean;
};

export function selectMonthlyWinners(
  pointCategory: PointCategory,
  candidates: MonthlyWinnerCandidate[]
) {
  if (candidates.length === 0) {
    return [];
  }

  const topPoints = Math.max(...candidates.map((candidate) => candidate.totalPoints));
  const pointsWinners = candidates.filter((candidate) => candidate.totalPoints === topPoints);
  const topChores = Math.max(...pointsWinners.map((candidate) => candidate.choresCompleted));
  const choreWinners = pointsWinners.filter((candidate) => candidate.choresCompleted === topChores);
  const tiebreakerKey =
    pointCategory === "pet" ? "litterCleanCompletions" : "kitchenCleanupCompletions";
  const topTiebreaker = Math.max(...choreWinners.map((candidate) => candidate[tiebreakerKey]));

  return choreWinners.filter((candidate) => candidate[tiebreakerKey] === topTiebreaker);
}

export function simulateMonthlyCategoryCloseout(
  pointCategory: PointCategory,
  ledgerRows: readonly MockMonthlyLedgerRow[]
): MonthlyCategoryCloseout {
  const categoryRows = ledgerRows.filter((row) => row.pointCategory === pointCategory);
  const scoresByUser = new Map<string, MonthlyWinnerCandidate>();

  for (const row of categoryRows) {
    const current = scoresByUser.get(row.userId) ?? {
      choresCompleted: 0,
      kitchenCleanupCompletions: 0,
      litterCleanCompletions: 0,
      totalPoints: 0,
      userId: row.userId,
      userName: row.userName
    };

    current.totalPoints += row.points;

    if (row.transactionType === "chore_award") {
      current.choresCompleted += 1;

      if (row.choreName === "Litter Clean") {
        current.litterCleanCompletions += 1;
      }

      if (row.choreName === "Kitchen Clean-up") {
        current.kitchenCleanupCompletions += 1;
      }
    }

    scoresByUser.set(row.userId, current);
  }

  const scores = [...scoresByUser.values()];
  const winners = selectMonthlyWinners(pointCategory, scores);

  return {
    isSharedWin: winners.length > 1,
    pointCategory,
    scores,
    title: pointCategory === "pet" ? "Poop Master" : "House Champion",
    winners
  };
}
