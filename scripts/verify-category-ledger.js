const fs = require("fs");
const { createClient } = require("@supabase/supabase-js");

function loadEnv() {
  return Object.fromEntries(
    fs
      .readFileSync(".env", "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.trim().startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
      })
  );
}

async function main() {
  const env = loadEnv();
  const supabase = createClient(
    env.EXPO_PUBLIC_SUPABASE_URL,
    env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  );
  const now = new Date();
  const p_month = now.getMonth() + 1;
  const p_year = now.getFullYear();

  const [pet, house] = await Promise.all([
    supabase.rpc("get_category_monthly_leaderboard", {
      p_month,
      p_point_category: "pet",
      p_year
    }),
    supabase.rpc("get_category_monthly_leaderboard", {
      p_month,
      p_point_category: "house",
      p_year
    })
  ]);

  if (pet.error) {
    throw new Error(`Pet leaderboard failed: ${pet.error.message}`);
  }

  if (house.error) {
    throw new Error(`House leaderboard failed: ${house.error.message}`);
  }

  const petRows = pet.data ?? [];
  const houseRows = house.data ?? [];

  if (petRows.length !== 4) {
    throw new Error(`Expected 4 Pet Duty rows, got ${petRows.length}`);
  }

  if (houseRows.length !== 5) {
    throw new Error(`Expected 5 House Duty rows, got ${houseRows.length}`);
  }

  if (petRows.some((row) => row.point_category !== "pet")) {
    throw new Error("Pet leaderboard returned a non-pet row");
  }

  if (houseRows.some((row) => row.point_category !== "house")) {
    throw new Error("House leaderboard returned a non-house row");
  }

  console.log("Category ledger verified:");
  console.log(`pet rows=${petRows.length}`);
  console.log(`house rows=${houseRows.length}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
