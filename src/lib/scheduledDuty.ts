export type PetDutyMemberBalance = {
  userId: string;
  name: string;
  petPoints: number;
  housePoints?: number;
};

export type LitterCleanAssignmentSimulation = {
  assignedUserId: string;
  assignedUserName: string;
  originalAssignedUserId: string;
  originalAssignedUserName: string;
  nextRotationIndex: number;
  waivers: {
    userId: string;
    userName: string;
    pointsDeducted: number;
    petPointsAfterDeduction: number;
  }[];
};

const WAIVER_THRESHOLD = 10;
const LITTER_CLEAN_POINTS = 4;

export function simulateLitterCleanAssignment(
  members: PetDutyMemberBalance[],
  currentIndex: number
): LitterCleanAssignmentSimulation {
  if (members.length === 0) {
    throw new Error("Litter Clean rotation requires at least one Pet Duty member.");
  }

  if (currentIndex < 0 || !Number.isInteger(currentIndex)) {
    throw new Error("currentIndex must be a non-negative integer.");
  }

  const balances = new Map(members.map((member) => [member.userId, member.petPoints]));
  const startIndex = currentIndex % members.length;
  const originalAssignedMember = members[startIndex];
  const waivers: LitterCleanAssignmentSimulation["waivers"] = [];
  let assignedMember: PetDutyMemberBalance | null = null;

  for (let offset = 0; offset < members.length; offset += 1) {
    const candidate = members[(startIndex + offset) % members.length];
    const petBalance = balances.get(candidate.userId) ?? 0;

    if (petBalance >= WAIVER_THRESHOLD) {
      const petPointsAfterDeduction = petBalance - LITTER_CLEAN_POINTS;
      balances.set(candidate.userId, petPointsAfterDeduction);
      waivers.push({
        petPointsAfterDeduction,
        pointsDeducted: LITTER_CLEAN_POINTS,
        userId: candidate.userId,
        userName: candidate.name
      });
      continue;
    }

    assignedMember = candidate;
    break;
  }

  if (!assignedMember) {
    assignedMember = [...members].sort((left, right) => {
      const balanceDelta = (balances.get(left.userId) ?? 0) - (balances.get(right.userId) ?? 0);

      if (balanceDelta !== 0) {
        return balanceDelta;
      }

      return members.indexOf(left) - members.indexOf(right);
    })[0];
  }

  const assignedIndex = members.findIndex((member) => member.userId === assignedMember.userId);

  return {
    assignedUserId: assignedMember.userId,
    assignedUserName: assignedMember.name,
    nextRotationIndex: (assignedIndex + 1) % members.length,
    originalAssignedUserId: originalAssignedMember.userId,
    originalAssignedUserName: originalAssignedMember.name,
    waivers
  };
}
