import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from "react-native";

import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type UserRow = {
  id: string;
  name: string;
  is_pet_duty_member: boolean;
};

type RotationRow = {
  current_index: number;
  chore_id: string;
};

type ScheduledDutyRow = {
  id: string;
  scheduled_for_date: string;
  scheduled_time: string;
  assigned_user_id: string | null;
  original_assigned_user_id: string | null;
  status: "pending" | "completed" | "waived" | "reassigned" | "missed";
  chores: { name: string } | { name: string }[] | null;
};

type WaiverRow = {
  id: string;
  scheduled_duty_id: string;
  user_id: string;
  points_deducted: number | string;
  reason: string | null;
  created_at: string;
};

type AssignResult = {
  assigned_user_name: string | null;
  original_assigned_user_name: string | null;
  waivers_applied: number;
  was_existing: boolean;
};

export default function ScheduledDutyScreen() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [rotation, setRotation] = useState<RotationRow | null>(null);
  const [duties, setDuties] = useState<ScheduledDutyRow[]>([]);
  const [waivers, setWaivers] = useState<WaiverRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadScheduledDuty = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    const [usersResult, rotationResult, dutiesResult, waiversResult] = await Promise.all([
      supabase
        .from("users")
        .select("id,name,is_pet_duty_member")
        .eq("is_active", true)
        .eq("is_pet_duty_member", true)
        .order("id"),
      supabase.from("duty_rotation_state").select("current_index,chore_id").eq("duty_type", "pet").maybeSingle(),
      supabase
        .from("scheduled_duties")
        .select("id,scheduled_for_date,scheduled_time,assigned_user_id,original_assigned_user_id,status,chores(name)")
        .order("scheduled_for_date", { ascending: false })
        .limit(14),
      supabase
        .from("duty_waivers")
        .select("id,scheduled_duty_id,user_id,points_deducted,reason,created_at")
        .order("created_at", { ascending: false })
        .limit(20)
    ]);

    if (usersResult.error || rotationResult.error || dutiesResult.error || waiversResult.error) {
      setLoadError(
        usersResult.error?.message ??
          rotationResult.error?.message ??
          dutiesResult.error?.message ??
          waiversResult.error?.message ??
          "Could not load scheduled duty."
      );
      setIsLoading(false);
      return;
    }

    setUsers(usersResult.data ?? []);
    setRotation(rotationResult.data ?? null);
    setDuties((dutiesResult.data ?? []) as ScheduledDutyRow[]);
    setWaivers((waiversResult.data ?? []) as WaiverRow[]);
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadScheduledDuty();
    }, [loadScheduledDuty])
  );

  const userById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const todayKey = toDateKey(new Date());
  const todayDuty = duties.find((duty) => duty.scheduled_for_date === todayKey);
  const nextQueueUser = rotation && users.length > 0 ? users[rotation.current_index % users.length] : null;
  const todayWaivers = todayDuty ? waivers.filter((waiver) => waiver.scheduled_duty_id === todayDuty.id) : [];

  async function assignToday() {
    setIsAssigning(true);

    const { data, error } = await supabase.rpc("assign_litter_clean_duty", {
      p_scheduled_for_date: todayKey
    });

    setIsAssigning(false);

    if (error) {
      Alert.alert("Assignment failed", error.message);
      return;
    }

    const result = (Array.isArray(data) ? data[0] : null) as AssignResult | null;
    Alert.alert(
      result?.was_existing ? "Assignment already exists" : "Litter Clean assigned",
      `${result?.assigned_user_name ?? "A Pet Duty member"} is assigned. Waivers applied: ${
        result?.waivers_applied ?? 0
      }.`
    );

    await loadScheduledDuty();
  }

  if (isLoading) {
    return (
      <ScreenShell
        eyebrow="Phase 6"
        title="Loading Litter Clean rotation"
        subtitle="Reading scheduled duties, Pet Duty queue, and waiver history."
      >
        <ActivityIndicator color={colors.text} />
      </ScreenShell>
    );
  }

  if (loadError) {
    return (
      <ScreenShell eyebrow="Phase 6" title="Could not load scheduled duty">
        <View style={styles.warningCard}>
          <Text>{loadError}</Text>
          <Text variant="caption">
            Apply `supabase/migrations/20260510181500_scheduled_litter_duty_rpc.sql` if the RPC is missing.
          </Text>
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      eyebrow="Phase 6"
      title="Litter Clean rotation"
      subtitle="Daily assignment and waivers are handled by Supabase using Pet Duty points only."
    >
      <View style={styles.heroCard}>
        <Text variant="eyebrow">Today / {todayKey}</Text>
        <Text variant="title">{todayDuty ? getUserName(userById, todayDuty.assigned_user_id) : "Not assigned yet"}</Text>
        <Text>
          {todayDuty
            ? `Status: ${todayDuty.status}. Original queue pick: ${getUserName(
                userById,
                todayDuty.original_assigned_user_id
              )}.`
            : "Create today's backend assignment to apply Pet-only waiver checks."}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={isAssigning}
          onPress={assignToday}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, isAssigning && styles.disabled]}
        >
          <Text style={styles.primaryButtonText}>
            {isAssigning ? "Assigning..." : todayDuty ? "Refresh Assignment" : "Assign Today"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text variant="heading">Pet Duty queue</Text>
        <Text variant="caption">
          Next pointer: {nextQueueUser?.name ?? "Unknown"}. Queue order is based on active Pet Duty members.
        </Text>
        <View style={styles.chipGrid}>
          {users.map((user, index) => (
            <View key={user.id} style={[styles.queueChip, user.id === nextQueueUser?.id && styles.queueChipActive]}>
              <Text style={[styles.queueChipText, user.id === nextQueueUser?.id && styles.queueChipTextActive]}>
                {index + 1}. {user.name}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text variant="heading">Today&apos;s waivers</Text>
        {todayWaivers.length === 0 ? (
          <Text>No Pet Duty waivers were applied for today.</Text>
        ) : (
          todayWaivers.map((waiver) => (
            <View key={waiver.id} style={styles.rowCard}>
              <Text>
                {getUserName(userById, waiver.user_id)} used {Number(waiver.points_deducted).toFixed(2)} Pet Duty
                points.
              </Text>
              <Text variant="caption">{waiver.reason ?? "Automatic waiver"}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text variant="heading">Recent scheduled duties</Text>
        {duties.length === 0 ? (
          <Text>No scheduled duties yet.</Text>
        ) : (
          duties.map((duty) => (
            <View key={duty.id} style={styles.rowCard}>
              <Text>
                {formatDate(duty.scheduled_for_date)} / {getChoreName(duty)} /{" "}
                {getUserName(userById, duty.assigned_user_id)}
              </Text>
              <Text variant="caption">
                Status: {duty.status}. Original: {getUserName(userById, duty.original_assigned_user_id)}.
              </Text>
            </View>
          ))
        )}
      </View>
    </ScreenShell>
  );
}

function getUserName(userById: Map<string, UserRow>, userId: string | null) {
  if (!userId) {
    return "Unassigned";
  }

  return userById.get(userId)?.name ?? "Unknown";
}

function getChoreName(duty: ScheduledDutyRow) {
  if (Array.isArray(duty.chores)) {
    return duty.chores[0]?.name ?? "Litter Clean";
  }

  return duty.chores?.name ?? "Litter Clean";
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(`${value}T00:00:00`));
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  disabled: {
    opacity: 0.45
  },
  heroCard: {
    backgroundColor: colors.sun,
    borderRadius: radius.xl,
    gap: spacing.md,
    padding: spacing.xl
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.99 }]
  },
  primaryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.text,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  primaryButtonText: {
    color: colors.background,
    fontSize: 16,
    fontWeight: "900"
  },
  queueChip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  queueChipActive: {
    backgroundColor: colors.mint,
    borderColor: colors.mintInk
  },
  queueChipText: {
    color: colors.text,
    fontWeight: "800"
  },
  queueChipTextActive: {
    color: colors.mintInk
  },
  rowCard: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md
  },
  warningCard: {
    backgroundColor: colors.rose,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.lg
  }
});
