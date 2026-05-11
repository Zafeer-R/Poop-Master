import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from "react-native";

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

type PendingVoteRow = {
  id: string;
  duty_type: DutyType;
  submitted_by_user_id: string;
  description: string | null;
  requested_points: number | string | null;
  created_at: string;
  chores: { name: string } | { name: string }[] | null;
  chore_log_participants: { user_id: string }[] | null;
  ad_hoc_votes: { voter_user_id: string; vote_points: number }[] | null;
};

export default function VotesScreen() {
  const params = useLocalSearchParams<{ dutyType?: string }>();
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [votes, setVotes] = useState<PendingVoteRow[]>([]);
  const [activeCategory, setActiveCategory] = useState<DutyType>(
    params.dutyType === "house" ? "house" : "pet"
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submittingLogId, setSubmittingLogId] = useState<string | null>(null);

  const loadVotes = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    const storedUserId = await getSelectedUserId();

    if (!storedUserId) {
      router.replace("/profile-select");
      return;
    }

    const [usersResult, votesResult] = await Promise.all([
      supabase
        .from("users")
        .select("id,name,is_pet_duty_member,is_house_duty_member")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("chore_logs")
        .select(
          "id,duty_type,submitted_by_user_id,description,requested_points,created_at,chores(name),chore_log_participants(user_id),ad_hoc_votes(voter_user_id,vote_points)"
        )
        .eq("status", "pending_vote")
        .order("created_at", { ascending: false })
    ]);

    if (usersResult.error || votesResult.error) {
      setLoadError(usersResult.error?.message ?? votesResult.error?.message ?? "Could not load votes.");
      setIsLoading(false);
      return;
    }

    setSelectedUserId(storedUserId);
    setUsers(usersResult.data ?? []);
    setVotes((votesResult.data ?? []) as PendingVoteRow[]);
    setIsLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadVotes();
    }, [loadVotes])
  );

  const userById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const selectedUser = selectedUserId ? userById.get(selectedUserId) : null;
  const visibleVotes = votes.filter((vote) => vote.duty_type === activeCategory);
  const eligibleVotes = visibleVotes.filter((vote) => isEligibleToVote(vote, selectedUser));
  const ineligibleVotes = visibleVotes.filter((vote) => !isEligibleToVote(vote, selectedUser));

  async function submitVote(choreLogId: string, votePoints: number) {
    if (!selectedUserId) {
      return;
    }

    setSubmittingLogId(choreLogId);

    const { data, error } = await supabase.rpc("vote_on_ad_hoc_chore", {
      p_chore_log_id: choreLogId,
      p_vote_points: votePoints,
      p_voter_user_id: selectedUserId
    });

    setSubmittingLogId(null);

    if (error) {
      Alert.alert("Vote failed", error.message);
      return;
    }

    const result = Array.isArray(data) ? data[0] : null;
    Alert.alert(
      result?.finalized ? "Vote finalized" : "Vote recorded",
      result?.finalized
        ? `Final points: ${Number(result.final_points ?? 0).toFixed(2)}`
        : `Waiting on ${Math.max(0, Number(result?.votes_required ?? 0) - Number(result?.votes_received ?? 0))} more vote(s).`
    );

    await loadVotes();
  }

  if (isLoading) {
    return (
      <ScreenShell
        eyebrow="Phase 5"
        title="Loading pending votes"
        subtitle="Fetching category-specific ad-hoc submissions."
      >
        <ActivityIndicator color={colors.text} />
      </ScreenShell>
    );
  }

  if (loadError) {
    return (
      <ScreenShell eyebrow="Phase 5" title="Could not load votes">
        <View style={styles.card}>
          <Text>{loadError}</Text>
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      eyebrow="Phase 5"
      title="Ad-hoc voting"
      subtitle="Vote scores stay inside their Pet Duty or House Duty ledger."
    >
      <View style={styles.segmentRow}>
        <Chip label="Pet Duty" selected={activeCategory === "pet"} onPress={() => setActiveCategory("pet")} />
        <Chip
          label="House Duty"
          selected={activeCategory === "house"}
          onPress={() => setActiveCategory("house")}
        />
      </View>

      {eligibleVotes.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text variant="heading">No votes for you right now</Text>
          <Text>
            Pending {activeCategory === "pet" ? "Pet Duty" : "House Duty"} votes where you are eligible
            will appear here.
          </Text>
        </View>
      ) : (
        eligibleVotes.map((vote) => (
          <VoteCard
            key={vote.id}
            currentUserId={selectedUserId}
            isSubmitting={submittingLogId === vote.id}
            onVote={(points) => submitVote(vote.id, points)}
            userById={userById}
            vote={vote}
          />
        ))
      )}

      {ineligibleVotes.length > 0 ? (
        <View style={styles.card}>
          <Text variant="heading">Visible, but not votable by you</Text>
          <Text variant="caption">
            These are submissions you created, participated in, already voted on, or are outside your membership.
          </Text>
          {ineligibleVotes.map((vote) => (
            <Text key={vote.id}>
              {getChoreName(vote)} / {userById.get(vote.submitted_by_user_id)?.name ?? "Unknown"} /{" "}
              {getVoteCount(vote)} vote(s)
            </Text>
          ))}
        </View>
      ) : null}
    </ScreenShell>
  );
}

function VoteCard({
  currentUserId,
  isSubmitting,
  onVote,
  userById,
  vote
}: {
  currentUserId: string | null;
  isSubmitting: boolean;
  onVote: (points: number) => void;
  userById: Map<string, UserRow>;
  vote: PendingVoteRow;
}) {
  const participantNames = (vote.chore_log_participants ?? [])
    .map((participant) => userById.get(participant.user_id)?.name ?? "Unknown")
    .join(", ");
  const submitterName = userById.get(vote.submitted_by_user_id)?.name ?? "Unknown";
  const existingVote = (vote.ad_hoc_votes ?? []).find((row) => row.voter_user_id === currentUserId);

  return (
    <View style={styles.voteCard}>
      <View style={styles.voteHeader}>
        <Text variant="heading">{getChoreName(vote)}</Text>
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryBadgeText}>{vote.duty_type}</Text>
        </View>
      </View>

      <Text>{vote.description ?? "No description provided."}</Text>
      <Text variant="caption">
        Submitted by {submitterName} / Participants: {participantNames || "None"} / Requested{" "}
        {Number(vote.requested_points ?? 0).toFixed(0)} pts
      </Text>
      <Text variant="caption">
        Current votes: {getVoteCount(vote)} / Created {formatDate(vote.created_at)}
      </Text>

      {existingVote ? (
        <Text>You already voted {existingVote.vote_points} point(s).</Text>
      ) : (
        <View style={styles.voteButtonRow}>
          {[0, 1, 2, 3, 4, 5].map((points) => (
            <Pressable
              key={points}
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => onVote(points)}
              style={({ pressed }) => [
                styles.voteButton,
                pressed && styles.pressed,
                isSubmitting && styles.disabled
              ]}
            >
              <Text style={styles.voteButtonText}>{points}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function isEligibleToVote(vote: PendingVoteRow, user: UserRow | null | undefined) {
  if (!user) {
    return false;
  }

  if (vote.duty_type === "pet" && !user.is_pet_duty_member) {
    return false;
  }

  if (vote.duty_type === "house" && !user.is_house_duty_member) {
    return false;
  }

  if (vote.submitted_by_user_id === user.id) {
    return false;
  }

  if ((vote.chore_log_participants ?? []).some((participant) => participant.user_id === user.id)) {
    return false;
  }

  return !(vote.ad_hoc_votes ?? []).some((row) => row.voter_user_id === user.id);
}

function getChoreName(vote: PendingVoteRow) {
  if (Array.isArray(vote.chores)) {
    return vote.chores[0]?.name ?? "Ad-hoc chore";
  }

  return vote.chores?.name ?? "Ad-hoc chore";
}

function getVoteCount(vote: PendingVoteRow) {
  return vote.ad_hoc_votes?.length ?? 0;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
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
  categoryBadge: {
    backgroundColor: colors.mint,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs
  },
  categoryBadgeText: {
    color: colors.mintInk,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  chip: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  chipSelected: {
    backgroundColor: colors.text,
    borderColor: colors.text
  },
  chipText: {
    color: colors.text,
    fontWeight: "900"
  },
  chipTextSelected: {
    color: colors.background
  },
  disabled: {
    opacity: 0.45
  },
  emptyCard: {
    backgroundColor: colors.sky,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.lg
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
  voteButton: {
    alignItems: "center",
    backgroundColor: colors.text,
    borderRadius: 16,
    height: 46,
    justifyContent: "center",
    width: 46
  },
  voteButtonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  voteButtonText: {
    color: colors.background,
    fontSize: 17,
    fontWeight: "900"
  },
  voteCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.xl,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg
  },
  voteHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "space-between"
  }
});
