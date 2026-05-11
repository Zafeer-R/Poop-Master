import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from "react-native";

import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import {
  type MonthlyWinnerRow,
  closeMonthlyCategory,
  getMonthlyWinners
} from "@/src/lib/monthlyWinners";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type PointCategory = "pet" | "house";

export default function MonthlyWinnersScreen() {
  const [winners, setWinners] = useState<MonthlyWinnerRow[]>([]);
  const [rewardNote, setRewardNote] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [closingCategory, setClosingCategory] = useState<PointCategory | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadWinners = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const rows = await getMonthlyWinners();
      setWinners(rows);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not load monthly winners.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadWinners();
    }, [loadWinners])
  );

  const winnersByCategory = useMemo(
    () => ({
      house: winners.filter((winner) => winner.point_category === "house"),
      pet: winners.filter((winner) => winner.point_category === "pet")
    }),
    [winners]
  );

  async function declareWinner(pointCategory: PointCategory) {
    setClosingCategory(pointCategory);

    try {
      const rows = await closeMonthlyCategory(pointCategory, new Date(), rewardNote);
      Alert.alert(
        pointCategory === "pet" ? "Poop Master declared" : "House Champion declared",
        rows.length > 1
          ? `${rows.length} shared winners saved.`
          : `${rows[0]?.user_name ?? "Winner"} saved as ${rows[0]?.title ?? "winner"}.`
      );
      setRewardNote("");
      await loadWinners();
    } catch (error) {
      Alert.alert(
        "Closeout failed",
        error instanceof Error ? error.message : "Could not declare monthly winner."
      );
    } finally {
      setClosingCategory(null);
    }
  }

  return (
    <ScreenShell
      eyebrow="Phase 7"
      title="Monthly crowns"
      subtitle="Poop Master and House Champion are declared from separate category ledgers."
    >
      {isLoading ? <ActivityIndicator color={colors.text} /> : null}
      {errorMessage ? (
        <View style={styles.warningCard}>
          <Text>{errorMessage}</Text>
          <Text variant="caption">
            Apply `supabase/migrations/20260510183000_monthly_winners_rpc.sql` if the RPC is missing.
          </Text>
        </View>
      ) : null}

      <View style={styles.closeoutCard}>
        <Text variant="heading">Declare this month</Text>
        <Text variant="caption">
          Safe to rerun: the backend refreshes snapshots and replaces the saved winner rows for that
          category/month.
        </Text>
        <TextInput
          multiline
          onChangeText={setRewardNote}
          placeholder="Optional reward note"
          placeholderTextColor={colors.muted}
          style={styles.input}
          value={rewardNote}
        />
        <View style={styles.actionRow}>
          <ActionButton
            disabled={closingCategory != null}
            label={closingCategory === "pet" ? "Declaring..." : "Declare Poop Master"}
            onPress={() => declareWinner("pet")}
          />
          <ActionButton
            disabled={closingCategory != null}
            label={closingCategory === "house" ? "Declaring..." : "Declare House Champion"}
            onPress={() => declareWinner("house")}
          />
        </View>
      </View>

      {!isLoading && !errorMessage ? (
        <View style={styles.grid}>
          <WinnerCategoryCard
            emptyText="Poop Master has not been declared for this month yet."
            title="Poop Master"
            winners={winnersByCategory.pet}
          />
          <WinnerCategoryCard
            emptyText="House Champion has not been declared for this month yet."
            title="House Champion"
            winners={winnersByCategory.house}
          />
        </View>
      ) : null}
    </ScreenShell>
  );
}

function WinnerCategoryCard({
  emptyText,
  title,
  winners
}: {
  emptyText: string;
  title: string;
  winners: MonthlyWinnerRow[];
}) {
  return (
    <View style={styles.winnerCard}>
      <Text variant="eyebrow">{title}</Text>
      {winners.length === 0 ? (
        <Text>{emptyText}</Text>
      ) : (
        winners.map((winner) => (
          <View key={`${winner.point_category}-${winner.user_id}`} style={styles.winnerRow}>
            <Text variant="heading">{winner.user_name}</Text>
            <Text>
              {Number(winner.winning_points ?? 0).toFixed(2)} {winner.point_category} points
            </Text>
            <Text variant="caption">
              {winner.is_shared_win ? "Shared win" : "Solo win"} / {winner.month}/{winner.year}
            </Text>
            {winner.reward_note ? <Text variant="caption">Reward: {winner.reward_note}</Text> : null}
          </View>
        ))
      )}
    </View>
  );
}

function ActionButton({
  disabled,
  label,
  onPress
}: {
  disabled: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.actionButton, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text style={styles.actionButtonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actionButton: {
    alignItems: "center",
    backgroundColor: colors.text,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  actionButtonText: {
    color: colors.background,
    fontSize: 15,
    fontWeight: "900"
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  closeoutCard: {
    backgroundColor: colors.sun,
    borderRadius: radius.xl,
    gap: spacing.md,
    padding: spacing.xl
  },
  disabled: {
    opacity: 0.45
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 88,
    padding: spacing.md,
    textAlignVertical: "top"
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.99 }]
  },
  warningCard: {
    backgroundColor: colors.rose,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.lg
  },
  winnerCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexGrow: 1,
    gap: spacing.md,
    minWidth: 280,
    padding: spacing.lg
  },
  winnerRow: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  }
});
