export type SeedUser = {
  id: string;
  name: string;
  isPetDutyMember: boolean;
  isHouseDutyMember: boolean;
  isAdmin: boolean;
};

export const seedUsers: SeedUser[] = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    name: "Zafeer",
    isPetDutyMember: true,
    isHouseDutyMember: true,
    isAdmin: true
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    name: "Arham",
    isPetDutyMember: true,
    isHouseDutyMember: true,
    isAdmin: false
  },
  {
    id: "00000000-0000-0000-0000-000000000003",
    name: "Lakshman",
    isPetDutyMember: true,
    isHouseDutyMember: true,
    isAdmin: false
  },
  {
    id: "00000000-0000-0000-0000-000000000004",
    name: "Adarsh",
    isPetDutyMember: true,
    isHouseDutyMember: true,
    isAdmin: false
  },
  {
    id: "00000000-0000-0000-0000-000000000005",
    name: "Jishnu",
    isPetDutyMember: false,
    isHouseDutyMember: true,
    isAdmin: false
  }
];
