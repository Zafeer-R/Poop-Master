import { simulateLitterCleanAssignment } from "@/src/lib/scheduledDuty";

describe("simulateLitterCleanAssignment", () => {
  it("waives only by Pet Duty points and ignores House Duty points", () => {
    const result = simulateLitterCleanAssignment(
      [
        { housePoints: 0, name: "Zafeer", petPoints: 12, userId: "zafeer" },
        { housePoints: 100, name: "Arham", petPoints: 9, userId: "arham" },
        { housePoints: 0, name: "Lakshman", petPoints: 2, userId: "lakshman" },
        { housePoints: 0, name: "Adarsh", petPoints: 3, userId: "adarsh" }
      ],
      0
    );

    expect(result.originalAssignedUserName).toBe("Zafeer");
    expect(result.assignedUserName).toBe("Arham");
    expect(result.nextRotationIndex).toBe(2);
    expect(result.waivers).toEqual([
      {
        petPointsAfterDeduction: 8,
        pointsDeducted: 4,
        userId: "zafeer",
        userName: "Zafeer"
      }
    ]);
  });

  it("handles the all-waived edge case by assigning the lowest Pet Duty balance after deductions", () => {
    const result = simulateLitterCleanAssignment(
      [
        { name: "Zafeer", petPoints: 12, userId: "zafeer" },
        { name: "Arham", petPoints: 14, userId: "arham" },
        { name: "Lakshman", petPoints: 10, userId: "lakshman" },
        { name: "Adarsh", petPoints: 16, userId: "adarsh" }
      ],
      0
    );

    expect(result.waivers).toHaveLength(4);
    expect(result.assignedUserName).toBe("Lakshman");
    expect(result.nextRotationIndex).toBe(3);
  });
});
