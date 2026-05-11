import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import {
  type CategoryLeaderboardRow,
  type PointCategory,
  getCategoryMonthlyLeaderboard,
  toPoints
} from "@/src/lib/categoryLedger";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

export default function LeaderboardsScreen() {
  const [activeCategory, setActiveCategory] = useState<PointCategory>("pet");
  const [leaderboards, setLeaderboards] = useState<Record<PointCategory, CategoryLeaderboardRow[]>>({
    house: [],
    pet: []
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadLeaderboards() {
        setIsLoading(true);
        setErrorMessage(null);

        try {
          const [petRows, houseRows] = await Promise.all([
            getCategoryMonthlyLeaderboard("pet"),
            getCategoryMonthlyLeaderboard("house")
          ]);

          if (isActive) {
            setLeaderboards({ house: houseRows, pet: petRows });
            setIsLoading(false);
          }
        } catch (error) {
          if (isActive) {
            setErrorMessage(error instanceof Error ? error.message : "Could not load leaderboards.");
            setIsLoading(false);
          }
        }
      }

      void loadLeaderboards();

      return () => {
        isActive = false;
      };
    }, [])
  );

  const rows = leaderboards[activeCategory];

  return (
    <ScreenShell
      eyebrow="Leaderboards"
      title="Separate races. Separate crowns."
      subtitle="Poop Master uses Pet Duty points only. House Champion uses House Duty points only."
    >
      <View style={styles.segmentRow}>
        <CategoryTab
          label="Pet Duty"
          selected={activeCategory === "pet"}
          onPress={() => setActiveCategory("pet")}
        />
        <CategoryTab
          label="House Duty"
          selected={activeCategory === "house"}
          onPress={() => setActiveCategory("house")}
        />
      </View>

      {isLoading ? <ActivityIndicator color={colors.text} /> : null}
      {errorMessage ? <Text>{errorMessage}</Text> : null}

      {!isLoading && !errorMessage ? (
        <View style={styles.list}>
          {rows.map((row) => (
            <View key={row.user_id} style={styles.card}>
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>#{row.rank}</Text>
              </View>
              <View style={styles.cardBody}>
                <Text variant="heading">{row.user_name}</Text>
                <Text>
                  {toPoints(row.total_points).toFixed(2)} {activeCategory} points
                </Text>
                <Text variant="caption">
                  {row.chores_completed} chores / ad-hoc {toPoints(row.ad_hoc_points).toFixed(2)} /
                  waivers {toPoints(row.waiver_deductions).toFixed(2)} / penalties{" "}
                  {toPoints(row.vote_penalties).toFixed(2)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </ScreenShell>
  );
}

function CategoryTab({
  label,
  selected,
  onPress
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.tab, selected && styles.tabSelected]}
    >
      <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg
  },
  cardBody: {
    flex: 1,
    gap: spacing.xs
  },
  list: {
    gap: spacing.md
  },
  rankBadge: {
    alignItems: "center",
    backgroundColor: colors.sun,
    borderRadius: 999,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  rankText: {
    color: colors.sunInk,
    fontWeight: "900"
  },
  segmentRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  tab: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  tabSelected: {
    backgroundColor: colors.text,
    borderColor: colors.text
  },
  tabText: {
    color: colors.text,
    fontWeight: "900"
  },
  tabTextSelected: {
    color: colors.background
  }
});
