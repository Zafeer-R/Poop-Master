import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import {
  type UserCategoryStatsRow,
  getUserCategoryStats,
  toPoints
} from "@/src/lib/categoryLedger";
import { getSelectedUserId } from "@/src/lib/profileStorage";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

export default function StatsScreen() {
  const [petStats, setPetStats] = useState<UserCategoryStatsRow | null>(null);
  const [houseStats, setHouseStats] = useState<UserCategoryStatsRow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadStats() {
        setIsLoading(true);
        setErrorMessage(null);

        const selectedUserId = await getSelectedUserId();

        if (!selectedUserId) {
          router.replace("/profile-select");
          return;
        }

        try {
          const [pet, house] = await Promise.all([
            getUserCategoryStats(selectedUserId, "pet"),
            getUserCategoryStats(selectedUserId, "house")
          ]);

          if (isActive) {
            setPetStats(pet);
            setHouseStats(house);
            setIsLoading(false);
          }
        } catch (error) {
          if (isActive) {
            setErrorMessage(error instanceof Error ? error.message : "Could not load stats.");
            setIsLoading(false);
          }
        }
      }

      void loadStats();

      return () => {
        isActive = false;
      };
    }, [])
  );

  return (
    <ScreenShell
      eyebrow="Stats"
      title="Your work, split cleanly."
      subtitle="Pet Duty and House Duty stats are loaded separately from category-specific ledger RPCs."
    >
      {isLoading ? <ActivityIndicator color={colors.text} /> : null}
      {errorMessage ? <Text>{errorMessage}</Text> : null}

      {!isLoading && !errorMessage ? (
        <View style={styles.grid}>
          <StatsCard title="Pet Duty" stats={petStats} emptyText="This profile is not in Pet Duty." />
          <StatsCard title="House Duty" stats={houseStats} emptyText="No House Duty stats available." />
        </View>
      ) : null}
    </ScreenShell>
  );
}

function StatsCard({
  title,
  stats,
  emptyText
}: {
  title: string;
  stats: UserCategoryStatsRow | null;
  emptyText: string;
}) {
  if (!stats) {
    return (
      <View style={styles.card}>
        <Text variant="heading">{title}</Text>
        <Text>{emptyText}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text variant="heading">{title}</Text>
      <Metric label="Monthly points" value={toPoints(stats.monthly_points).toFixed(2)} />
      <Metric label="All-time points" value={toPoints(stats.all_time_points).toFixed(2)} />
      <Metric label="Monthly chores" value={String(stats.monthly_chores_completed)} />
      <Metric label="All-time chores" value={String(stats.all_time_chores_completed)} />
      <Metric label="Monthly ad-hoc points" value={toPoints(stats.monthly_ad_hoc_points).toFixed(2)} />
      <Metric label="Waiver deductions" value={toPoints(stats.monthly_waiver_deductions).toFixed(2)} />
      <Metric label="Vote penalties" value={toPoints(stats.monthly_vote_penalties).toFixed(2)} />
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text variant="caption">{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexGrow: 1,
    gap: spacing.md,
    minWidth: 260,
    padding: spacing.lg
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md
  },
  metric: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    gap: spacing.xs,
    padding: spacing.md
  },
  metricValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900"
  }
});
