import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from "react-native";

import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import { getSelectedUserId } from "@/src/lib/profileStorage";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type DutyType = "pet" | "house";

type UserRow = {
  id: string;
  name: string;
  is_pet_duty_member: boolean;
  is_house_duty_member: boolean;
};

type ChoreRow = {
  id: string;
  duty_type: DutyType;
  name: string;
  points: number;
  is_ad_hoc: boolean;
};

export default function AddChoreScreen() {
  const params = useLocalSearchParams<{ dutyType?: string; choreId?: string }>();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [chores, setChores] = useState<ChoreRow[]>([]);
  const [dutyType, setDutyType] = useState<DutyType>("pet");
  const [selectedChoreId, setSelectedChoreId] = useState<string | null>(null);
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [adHocDescription, setAdHocDescription] = useState("");
  const [requestedPoints, setRequestedPoints] = useState("1");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadFormData() {
      setIsLoading(true);
      setLoadError(null);

      const storedUserId = await getSelectedUserId();
      const [usersResult, choresResult] = await Promise.all([
        supabase
          .from("users")
          .select("id,name,is_pet_duty_member,is_house_duty_member")
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("chores")
          .select("id,duty_type,name,points,is_ad_hoc")
          .eq("is_active", true)
          .order("duty_type")
          .order("is_ad_hoc")
          .order("name")
      ]);

      if (!isMounted) {
        return;
      }

      if (usersResult.error || choresResult.error) {
        setLoadError(usersResult.error?.message ?? choresResult.error?.message ?? "Could not load form data.");
        setIsLoading(false);
        return;
      }

      const loadedUsers = usersResult.data ?? [];
      const loadedChores = (choresResult.data ?? []) as ChoreRow[];
      const initialDutyType = resolveInitialDutyType(storedUserId, loadedUsers, params.dutyType);
      const firstChore = getDefaultChore(loadedChores, initialDutyType);
      const requestedChore =
        params.choreId != null
          ? loadedChores.find(
              (chore) => chore.id === params.choreId && chore.duty_type === initialDutyType
            )
          : null;

      setSelectedUserId(storedUserId);
      setUsers(loadedUsers);
      setChores(loadedChores);
      setDutyType(initialDutyType);
      setSelectedChoreId(requestedChore?.id ?? firstChore?.id ?? null);
      setParticipantIds(storedUserId ? [storedUserId] : []);
      setIsLoading(false);
    }

    void loadFormData();

    return () => {
      isMounted = false;
    };
  }, [params.choreId, params.dutyType]);

  const selectedUser = users.find((user) => user.id === selectedUserId);

  const availableChores = useMemo(
    () => chores.filter((chore) => chore.duty_type === dutyType),
    [chores, dutyType]
  );

  const availableParticipants = useMemo(
    () =>
      users.filter((user) =>
        dutyType === "pet" ? user.is_pet_duty_member : user.is_house_duty_member
      ),
    [dutyType, users]
  );

  const selectedChore = availableChores.find((chore) => chore.id === selectedChoreId);
  const isAdHoc = selectedChore?.is_ad_hoc === true;
  const canSubmitDuty =
    selectedUser != null &&
    (dutyType === "pet" ? selectedUser.is_pet_duty_member : selectedUser.is_house_duty_member);
  const previewSplit =
    selectedChore && participantIds.length > 0 ? selectedChore.points / participantIds.length : 0;

  function changeDutyType(nextDutyType: DutyType) {
    const firstChore = getDefaultChore(chores, nextDutyType);

    setDutyType(nextDutyType);
    setSelectedChoreId(firstChore?.id ?? null);
    setParticipantIds(selectedUserId ? [selectedUserId] : []);
  }

  function toggleParticipant(userId: string) {
    if (userId === selectedUserId) {
      return;
    }

    setParticipantIds((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]
    );
  }

  async function submitChore() {
    if (!selectedUserId || !selectedChoreId) {
      Alert.alert("Missing info", "Choose a profile and chore before submitting.");
      return;
    }

    if (!canSubmitDuty) {
      Alert.alert("Not eligible", "The selected profile is not a member of this duty type.");
      return;
    }

    if (!participantIds.includes(selectedUserId)) {
      Alert.alert("Invalid participants", "The submitter must stay selected as a participant.");
      return;
    }

    if (isAdHoc) {
      const parsedRequestedPoints = Number(requestedPoints);

      if (!Number.isInteger(parsedRequestedPoints) || parsedRequestedPoints < 0 || parsedRequestedPoints > 5) {
        Alert.alert("Invalid points", "Requested ad-hoc points must be a whole number from 0 to 5.");
        return;
      }

      if (adHocDescription.trim().length === 0) {
        Alert.alert("Missing description", "Ad-hoc chores need a short description for voters.");
        return;
      }
    }

    setIsSubmitting(true);

    const { error } = isAdHoc
      ? await supabase.rpc("submit_ad_hoc_chore", {
          p_chore_id: selectedChoreId,
          p_description: adHocDescription.trim(),
          p_participant_user_ids: participantIds,
          p_requested_points: Number(requestedPoints),
          p_submitted_by_user_id: selectedUserId
        })
      : await supabase.rpc("submit_normal_chore", {
          p_chore_id: selectedChoreId,
          p_note: note.trim() || null,
          p_participant_user_ids: participantIds,
          p_submitted_by_user_id: selectedUserId
        });

    setIsSubmitting(false);

    if (error) {
      Alert.alert("Submission failed", error.message);
      return;
    }

    Alert.alert(
      isAdHoc ? "Sent to voting" : "Chore logged",
      isAdHoc
        ? "Eligible members can now vote on the requested points."
        : "Points were split and recorded by Supabase."
    );
    setNote("");
    setAdHocDescription("");
    setRequestedPoints("1");
  }

  if (isLoading) {
    return (
      <ScreenShell
        eyebrow="Phase 3"
        title="Loading chores"
        subtitle="Fetching household users and chore definitions from Supabase."
      >
        <ActivityIndicator color={colors.text} />
      </ScreenShell>
    );
  }

  if (loadError) {
    return (
      <ScreenShell eyebrow="Phase 3" title="Could not load Add Chore">
        <View style={styles.card}>
          <Text>{loadError}</Text>
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      eyebrow="Phase 3"
      title="Log a chore fast."
      subtitle="Normal chores award points immediately. Ad-hoc chores go to category-specific voting first."
    >
      <Section title="Duty type">
        <View style={styles.segmentRow}>
          <Chip label="Pet Duty" selected={dutyType === "pet"} onPress={() => changeDutyType("pet")} />
          <Chip
            label="House Duty"
            selected={dutyType === "house"}
            onPress={() => changeDutyType("house")}
          />
        </View>
        {!canSubmitDuty ? (
          <Text variant="caption">Selected profile cannot submit this duty type.</Text>
        ) : null}
      </Section>

      <Section title="Chore">
        <View style={styles.chipGrid}>
          {availableChores.map((chore) => (
            <Chip
              key={chore.id}
              label={
                chore.is_ad_hoc
                  ? `${chore.name} / vote`
                  : `${chore.name} / ${chore.points.toFixed(2)} pts`
              }
              selected={chore.id === selectedChoreId}
              onPress={() => setSelectedChoreId(chore.id)}
            />
          ))}
        </View>
      </Section>

      <Section title="Participants">
        <Text variant="caption">The selected profile is locked in and cannot be removed.</Text>
        <View style={styles.chipGrid}>
          {availableParticipants.map((user) => (
            <Chip
              key={user.id}
              label={user.id === selectedUserId ? `${user.name} / you` : user.name}
              selected={participantIds.includes(user.id)}
              disabled={user.id === selectedUserId}
              onPress={() => toggleParticipant(user.id)}
            />
          ))}
        </View>
      </Section>

      {isAdHoc ? (
        <Section title="Ad-hoc voting details">
          <TextInput
            multiline
            onChangeText={setAdHocDescription}
            placeholder="What did you do?"
            placeholderTextColor={colors.muted}
            style={styles.input}
            value={adHocDescription}
          />
          <TextInput
            keyboardType="number-pad"
            onChangeText={setRequestedPoints}
            placeholder="Requested points, 0-5"
            placeholderTextColor={colors.muted}
            style={styles.shortInput}
            value={requestedPoints}
          />
          <Text variant="caption">
            Voters in this duty category will approve a score from 0 to 5. Participants cannot vote.
          </Text>
        </Section>
      ) : (
        <Section title="Optional note">
          <TextInput
            multiline
            onChangeText={setNote}
            placeholder="Anything useful to remember?"
            placeholderTextColor={colors.muted}
            style={styles.input}
            value={note}
          />
        </Section>
      )}

      <View style={styles.summaryCard}>
        <Text variant="heading">Preview</Text>
        <Text>
          {selectedChore
            ? isAdHoc
              ? `${selectedChore.name}: voters will decide ${dutyType} points for ${participantIds.length} participant(s).`
              : `${selectedChore.name}: ${selectedChore.points.toFixed(2)} ${dutyType} points split across ${participantIds.length} participant(s).`
            : "Choose a chore to preview points."}
        </Text>
        {selectedChore && !isAdHoc ? (
          <Text variant="caption">
            Preview split: {previewSplit.toFixed(2)} points each. Backend RPC records the final ledger.
          </Text>
        ) : null}
        {selectedChore && isAdHoc ? (
          <Text variant="caption">
            Requested points: {requestedPoints || "0"}. Backend finalizes from the vote average.
          </Text>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={isSubmitting || !selectedChoreId || !canSubmitDuty}
        onPress={submitChore}
        style={({ pressed }) => [
          styles.submitButton,
          pressed && styles.pressed,
          (isSubmitting || !selectedChoreId || !canSubmitDuty) && styles.disabled
        ]}
      >
        <Text style={styles.submitText}>
          {isSubmitting ? "Submitting..." : isAdHoc ? "Submit for Vote" : "Log Chore"}
        </Text>
      </Pressable>
    </ScreenShell>
  );
}

function resolveInitialDutyType(
  userId: string | null,
  users: UserRow[],
  requestedDutyType?: string
): DutyType {
  const user = users.find((row) => row.id === userId);

  if (requestedDutyType === "pet" && user?.is_pet_duty_member) {
    return "pet";
  }

  if (requestedDutyType === "house" && user?.is_house_duty_member) {
    return "house";
  }

  if (user?.is_pet_duty_member) {
    return "pet";
  }

  return "house";
}

function getDefaultChore(chores: ChoreRow[], dutyType: DutyType) {
  return (
    chores.find((chore) => chore.duty_type === dutyType && !chore.is_ad_hoc) ??
    chores.find((chore) => chore.duty_type === dutyType)
  );
}

type SectionProps = {
  title: string;
  children: ReactNode;
};

function Section({ title, children }: SectionProps) {
  return (
    <View style={styles.card}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

type ChipProps = {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
};

function Chip({ label, selected, disabled = false, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        disabled && styles.chipLocked,
        pressed && styles.pressed
      ]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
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
  chip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  chipLocked: {
    opacity: 0.78
  },
  chipSelected: {
    backgroundColor: colors.text,
    borderColor: colors.text
  },
  chipText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800"
  },
  chipTextSelected: {
    color: colors.background
  },
  disabled: {
    opacity: 0.45
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    minHeight: 96,
    padding: spacing.md,
    textAlignVertical: "top"
  },
  shortInput: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    fontSize: 16,
    padding: spacing.md
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.99 }]
  },
  segmentRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  submitButton: {
    alignItems: "center",
    backgroundColor: colors.text,
    borderRadius: radius.lg,
    padding: spacing.lg
  },
  submitText: {
    color: colors.background,
    fontSize: 17,
    fontWeight: "900"
  },
  summaryCard: {
    backgroundColor: colors.mint,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.lg
  }
});
