import {
  selectMonthlyWinners,
  simulateMonthlyCategoryCloseout
} from "@/src/lib/monthlyWinnerRules";

describe("selectMonthlyWinners", () => {
  it("uses Litter Clean completions as the final Pet Duty tie-breaker", () => {
    const winners = selectMonthlyWinners("pet", [
      {
        choresCompleted: 4,
        kitchenCleanupCompletions: 0,
        litterCleanCompletions: 1,
        totalPoints: 20,
        userId: "zafeer",
        userName: "Zafeer"
      },
      {
        choresCompleted: 4,
        kitchenCleanupCompletions: 0,
        litterCleanCompletions: 2,
        totalPoints: 20,
        userId: "arham",
        userName: "Arham"
      }
    ]);

    expect(winners.map((winner) => winner.userName)).toEqual(["Arham"]);
  });

  it("uses Kitchen Clean-up completions as the final House Duty tie-breaker", () => {
    const winners = selectMonthlyWinners("house", [
      {
        choresCompleted: 5,
        kitchenCleanupCompletions: 3,
        litterCleanCompletions: 0,
        totalPoints: 30,
        userId: "jishnu",
        userName: "Jishnu"
      },
      {
        choresCompleted: 5,
        kitchenCleanupCompletions: 1,
        litterCleanCompletions: 0,
        totalPoints: 30,
        userId: "adarsh",
        userName: "Adarsh"
      }
    ]);

    expect(winners.map((winner) => winner.userName)).toEqual(["Jishnu"]);
  });

  it("keeps shared winners when category tie-breakers are still tied", () => {
    const winners = selectMonthlyWinners("pet", [
      {
        choresCompleted: 4,
        kitchenCleanupCompletions: 0,
        litterCleanCompletions: 2,
        totalPoints: 20,
        userId: "zafeer",
        userName: "Zafeer"
      },
      {
        choresCompleted: 4,
        kitchenCleanupCompletions: 0,
        litterCleanCompletions: 2,
        totalPoints: 20,
        userId: "arham",
        userName: "Arham"
      }
    ]);

    expect(winners.map((winner) => winner.userName)).toEqual(["Zafeer", "Arham"]);
  });

  it("mock-runs Phase 7 closeout without combining Pet and House points", () => {
    const ledgerRows = [
      {
        choreName: "Poop Clean",
        pointCategory: "pet",
        points: 6,
        transactionType: "chore_award",
        userId: "zafeer",
        userName: "Zafeer"
      },
      {
        choreName: "Litter Clean",
        pointCategory: "pet",
        points: 4,
        transactionType: "chore_award",
        userId: "zafeer",
        userName: "Zafeer"
      },
      {
        choreName: "Feeding the Cats",
        pointCategory: "pet",
        points: 8,
        transactionType: "chore_award",
        userId: "arham",
        userName: "Arham"
      },
      {
        choreName: "Kitchen Clean-up",
        pointCategory: "house",
        points: 100,
        transactionType: "chore_award",
        userId: "arham",
        userName: "Arham"
      },
      {
        choreName: "Kitchen Clean-up",
        pointCategory: "house",
        points: 12,
        transactionType: "chore_award",
        userId: "jishnu",
        userName: "Jishnu"
      },
      {
        choreName: "Trash Disposal",
        pointCategory: "house",
        points: 2,
        transactionType: "chore_award",
        userId: "zafeer",
        userName: "Zafeer"
      }
    ] as const;

    const petCloseout = simulateMonthlyCategoryCloseout("pet", ledgerRows);
    const houseCloseout = simulateMonthlyCategoryCloseout("house", ledgerRows);

    expect(petCloseout.title).toBe("Poop Master");
    expect(petCloseout.winners.map((winner) => winner.userName)).toEqual(["Zafeer"]);
    expect(petCloseout.winners[0].totalPoints).toBe(10);

    expect(houseCloseout.title).toBe("House Champion");
    expect(houseCloseout.winners.map((winner) => winner.userName)).toEqual(["Arham"]);
    expect(houseCloseout.winners[0].totalPoints).toBe(100);
  });
});
