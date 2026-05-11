import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/src/components/Text";
import {
  type CategoryLeaderboardRow,
  getCategoryMonthlyLeaderboard,
  toPoints
} from "@/src/lib/categoryLedger";
import { registerPushTokenForUser } from "@/src/lib/notifications";
import { getSelectedUserId } from "@/src/lib/profileStorage";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type DutyType = "pet" | "house";
type DashboardTab = "pet" | "petLogs" | "house" | "houseLogs";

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
  points: number | string;
};

type ChoreLogRow = {
  id: string;
  duty_type: DutyType;
  submitted_by_user_id: string;
  final_points: number | string | null;
  completed_at: string | null;
  created_at: string;
  chores: { name: string } | { name: string }[] | null;
  chore_log_participants:
    | {
        user_id: string;
        points_awarded: number | string;
      }[]
    | null;
};

type CategorySummary = {
  selectedUserPoints: number;
  projectedWinnerName: string;
  projectedWinnerPoints: number;
};

const tabs: { id: DashboardTab; label: string }[] = [
  { id: "pet", label: "Pet Duty" },
  { id: "petLogs", label: "Pet Duty Logs" },
  { id: "house", label: "House Duty" },
  { id: "houseLogs", label: "House Duty Logs" }
];

export default function HomeScreen() {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>("pet");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [chores, setChores] = useState<ChoreRow[]>([]);
  const [leaderboards, setLeaderboards] = useState<Record<DutyType, CategoryLeaderboardRow[]>>({
    house: [],
    pet: []
  });
  const [logs, setLogs] = useState<ChoreLogRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ledgerWarning, setLedgerWarning] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<string | null>(null);
  const [isTrayOpen, setIsTrayOpen] = useState(false);
  const [isNudgingUserId, setIsNudgingUserId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      async function loadDashboard() {
        setIsLoading(true);
        setLoadError(null);
        setLedgerWarning(null);

        const storedUserId = await getSelectedUserId();

        if (!storedUserId) {
          router.replace("/profile-select");
          return;
        }

        const now = new Date();

        const [usersResult, choresResult, logsResult] = await Promise.all([
          supabase
            .from("users")
            .select("id,name,is_pet_duty_member,is_house_duty_member")
            .eq("is_active", true)
            .order("name"),
          supabase
            .from("chores")
            .select("id,duty_type,name,points")
            .eq("is_active", true)
            .eq("is_ad_hoc", false)
            .order("duty_type")
            .order("name"),
          supabase
            .from("chore_logs")
            .select(
              "id,duty_type,submitted_by_user_id,final_points,completed_at,created_at,chores(name),chore_log_participants(user_id,points_awarded)"
            )
            .eq("status", "completed")
            .order("completed_at", { ascending: false, nullsFirst: false })
            .limit(16)
        ]);

        if (!isActive) {
          return;
        }

        if (usersResult.error || choresResult.error || logsResult.error) {
          setLoadError(
            usersResult.error?.message ??
              choresResult.error?.message ??
              logsResult.error?.message ??
              "Could not load dashboard."
          );
          setIsLoading(false);
          return;
        }

        const loadedUsers = usersResult.data ?? [];
        const selectedUser = loadedUsers.find((user) => user.id === storedUserId);

        setSelectedUserId(storedUserId);
        setUsers(loadedUsers);
        setChores((choresResult.data ?? []) as ChoreRow[]);
        setLogs((logsResult.data ?? []) as ChoreLogRow[]);
        setActiveTab(selectedUser?.is_pet_duty_member ? "pet" : "house");

        void registerPushTokenForUser(storedUserId)
          .then((result) => {
            if (!isActive) {
              return;
            }

            setNotificationStatus(
              result.skipped ? result.reason ?? null : "Push notifications registered on this device."
            );
          })
          .catch((error) => {
            if (isActive) {
              setNotificationStatus(
                error instanceof Error ? `Push registration skipped: ${error.message}` : null
              );
            }
          });

        try {
          const [petLeaderboard, houseLeaderboard] = await Promise.all([
            getCategoryMonthlyLeaderboard("pet", now),
            getCategoryMonthlyLeaderboard("house", now)
          ]);

          if (!isActive) {
            return;
          }

          setLeaderboards({ house: houseLeaderboard, pet: petLeaderboard });
        } catch (error) {
          if (!isActive) {
            return;
          }

          setLeaderboards({ house: [], pet: [] });
          setLedgerWarning(
            error instanceof Error
              ? `Ledger RPC unavailable: ${error.message}`
              : "Ledger RPC unavailable. Apply the Phase 4 migration."
          );
        }

        setIsLoading(false);
      }

      void loadDashboard();

      return () => {
        isActive = false;
      };
    }, [])
  );

  const selectedUser = users.find((user) => user.id === selectedUserId);
  const activeCategory = activeTab === "pet" || activeTab === "petLogs" ? "pet" : "house";
  const isLogsTab = activeTab === "petLogs" || activeTab === "houseLogs";
  const userById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const summaries = useMemo(() => buildSummaries(leaderboards, selectedUserId), [
    leaderboards,
    selectedUserId,
  ]);
  const activeSummary = summaries[activeCategory];
  const activeChores = chores.filter((chore) => chore.duty_type === activeCategory);
  const activeMembers = users.filter((user) =>
    activeCategory === "pet" ? user.is_pet_duty_member : user.is_house_duty_member
  );
  const activeLogs = logs.filter((log) => log.duty_type === activeCategory);

  function openAddChore(category: DutyType) {
    setIsTrayOpen(false);
    router.push({
      pathname: "/add-chore",
      params: { dutyType: category }
    });
  }

  function openAddChoreForSelection(category: DutyType, choreId: string) {
    setIsTrayOpen(false);
    router.push({
      pathname: "/add-chore",
      params: { dutyType: category, choreId }
    });
  }

  function openVotes(category: DutyType) {
    setIsTrayOpen(false);
    router.push({
      pathname: "/votes",
      params: { dutyType: category }
    });
  }

  async function nudgeMember(toUserId: string) {
    if (!selectedUserId) {
      return;
    }

    const defaultChore = activeChores[0];

    if (!defaultChore) {
      Alert.alert("No chore available", "There is no active chore for this section yet.");
      return;
    }

    setIsNudgingUserId(toUserId);

    const { error } = await supabase.rpc("send_poke", {
      p_chore_id: defaultChore.id,
      p_from_user_id: selectedUserId,
      p_message: `Dashboard nudge for ${activeCategory === "pet" ? "Pet Duty" : "House Duty"}.`,
      p_to_user_id: toUserId
    });

    setIsNudgingUserId(null);

    if (error) {
      Alert.alert("Nudge failed", error.message);
      return;
    }

    Alert.alert("Nudge sent", `Nudged ${userById.get(toUserId)?.name ?? "that member"}.`);
  }

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.text} />
          <Text>Loading dashboard...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text variant="heading">Could not load dashboard</Text>
          <Text>{loadError}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.root}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <Text variant="eyebrow">Dashboard</Text>
            <Text variant="title">Hey {selectedUser?.name ?? "there"}.</Text>
            <Text style={styles.subtitle}>
              Pet Duty and House Duty stay separate. Winners, logs, and points are shown by category.
            </Text>
          </View>

          {ledgerWarning ? (
            <View style={styles.warningCard}>
              <Text variant="heading">Ledger setup needed</Text>
              <Text>{ledgerWarning}</Text>
              <Text variant="caption">
                Run `supabase/migrations/20260510174500_category_ledger_views.sql` in Supabase SQL
                Editor, then restart this screen.
              </Text>
            </View>
          ) : null}

          {notificationStatus ? (
            <View style={styles.infoCard}>
              <Text variant="caption">{notificationStatus}</Text>
            </View>
          ) : null}

          <ScrollView
            horizontal
            contentContainerStyle={styles.tabRow}
            showsHorizontalScrollIndicator={false}
          >
            {tabs.map((tab) => (
              <Pressable
                key={tab.id}
                accessibilityRole="button"
                onPress={() => {
                  setActiveTab(tab.id);
                  setIsTrayOpen(false);
                }}
                style={[styles.tab, activeTab === tab.id && styles.tabActive]}
              >
                <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {isLogsTab ? (
            <LogsTab logs={activeLogs} userById={userById} />
          ) : (
            <DutyTab
              category={activeCategory}
              chores={activeChores}
              members={activeMembers}
              nudgeMember={nudgeMember}
              selectedUserId={selectedUserId}
              summary={activeSummary}
              isNudgingUserId={isNudgingUserId}
            />
          )}
        </ScrollView>

        {isTrayOpen ? (
          <ActionTray
            category={activeCategory}
            chores={activeChores}
            onAddChore={(choreId) => openAddChoreForSelection(activeCategory, choreId)}
            onAddGeneral={() => openAddChore(activeCategory)}
            onClose={() => setIsTrayOpen(false)}
            onOpenVotes={() => openVotes(activeCategory)}
          />
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => setIsTrayOpen((current) => !current)}
          style={styles.fab}
        >
          <Text style={styles.fabText}>{isTrayOpen ? "x" : "+"}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function DutyTab({
  category,
  chores,
  members,
  nudgeMember,
  selectedUserId,
  summary,
  isNudgingUserId
}: {
  category: DutyType;
  chores: ChoreRow[];
  members: UserRow[];
  nudgeMember: (userId: string) => void;
  selectedUserId: string | null;
  summary: CategorySummary;
  isNudgingUserId: string | null;
}) {
  const title = category === "pet" ? "Poop Master watch" : "House Champion watch";

  return (
    <View style={styles.sectionStack}>
      <View style={styles.heroCard}>
        <Text variant="eyebrow">{category === "pet" ? "Pet Duty" : "House Duty"}</Text>
        <Text variant="title">{summary.selectedUserPoints.toFixed(2)} pts</Text>
        <Text>
          {title}: {summary.projectedWinnerName} with {summary.projectedWinnerPoints.toFixed(2)} pts.
        </Text>
      </View>

      <View style={styles.card}>
        <Text variant="heading">Quick chores</Text>
        <View style={styles.chipGrid}>
          {chores.slice(0, 6).map((chore) => (
            <View key={chore.id} style={styles.softChip}>
              <Text style={styles.softChipText}>
                {chore.name} / {formatPoints(chore.points)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text variant="heading">Nudge a member</Text>
        <Text variant="caption">Tap another member to send a lightweight section-specific nudge.</Text>
        <View style={styles.chipGrid}>
          {members
            .filter((member) => member.id !== selectedUserId)
            .map((member) => (
              <Pressable
                key={member.id}
                accessibilityRole="button"
                disabled={isNudgingUserId === member.id}
                onPress={() => nudgeMember(member.id)}
                style={styles.memberChip}
              >
                <Text style={styles.memberChipText}>
                  {isNudgingUserId === member.id ? "Nudging..." : member.name}
                </Text>
              </Pressable>
            ))}
        </View>
      </View>
    </View>
  );
}

function LogsTab({
  logs,
  userById
}: {
  logs: ChoreLogRow[];
  userById: Map<string, UserRow>;
}) {
  if (logs.length === 0) {
    return (
      <View style={styles.card}>
        <Text variant="heading">No logs yet</Text>
        <Text>Completed chores will appear here after the first submission.</Text>
      </View>
    );
  }

  return (
    <View style={styles.sectionStack}>
      {logs.map((log) => {
        const choreName = getChoreName(log);
        const participants = log.chore_log_participants ?? [];
        const participantText =
          participants.length > 0
            ? participants
                .map((participant) => {
                  const name = userById.get(participant.user_id)?.name ?? "Unknown";
                  return `${name} (${formatPoints(participant.points_awarded)})`;
                })
                .join(", ")
            : "No participants recorded";
        const submitterName = userById.get(log.submitted_by_user_id)?.name ?? "Unknown";

        return (
          <View key={log.id} style={styles.logCard}>
            <Text variant="heading">{choreName}</Text>
            <Text>{participantText}</Text>
            <Text variant="caption">
              Submitted by {submitterName} / {formatDate(log.completed_at ?? log.created_at)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function ActionTray({
  category,
  chores,
  onAddChore,
  onAddGeneral,
  onClose,
  onOpenVotes
}: {
  category: DutyType;
  chores: ChoreRow[];
  onAddChore: (choreId: string) => void;
  onAddGeneral: () => void;
  onClose: () => void;
  onOpenVotes: () => void;
}) {
  return (
    <View pointerEvents="box-none" style={styles.overlayRoot}>
      <View style={styles.tray}>
        <View style={styles.overlayHeader}>
          <Text style={styles.overlayTitle}>{category === "pet" ? "Pet duties" : "House duties"}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.overlayCloseButton}>
            <Text style={styles.overlayCloseText}>x</Text>
          </Pressable>
        </View>
        <View style={styles.overlayDutyList}>
          {chores.map((chore) => (
            <Pressable
              key={chore.id}
              accessibilityRole="button"
              onPress={() => onAddChore(chore.id)}
              style={styles.overlayDutyButton}
            >
              <Text style={styles.overlayDutyText}>{chore.name}</Text>
              <Text style={styles.overlayDutyMeta}>{formatPoints(chore.points)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.overlayActionRow}>
          <Pressable accessibilityRole="button" onPress={onAddGeneral} style={styles.overlayActionButton}>
            <Text style={styles.overlayActionText}>Add chore</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onOpenVotes} style={styles.overlayActionButton}>
            <Text style={styles.overlayActionText}>Pending votes</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function buildSummaries(
  leaderboards: Record<DutyType, CategoryLeaderboardRow[]>,
  selectedUserId: string | null
): Record<DutyType, CategorySummary> {
  return {
    house: buildSummary(leaderboards.house, selectedUserId),
    pet: buildSummary(leaderboards.pet, selectedUserId)
  };
}

function buildSummary(
  leaderboard: CategoryLeaderboardRow[],
  selectedUserId: string | null
): CategorySummary {
  const selectedRow = selectedUserId
    ? leaderboard.find((row) => row.user_id === selectedUserId)
    : null;
  const projectedWinner = leaderboard[0];

  return {
    projectedWinnerName: projectedWinner?.user_name ?? "No one yet",
    projectedWinnerPoints: toPoints(projectedWinner?.total_points),
    selectedUserPoints: toPoints(selectedRow?.total_points)
  };
}

function getChoreName(log: ChoreLogRow) {
  if (Array.isArray(log.chores)) {
    return log.chores[0]?.name ?? "Unknown chore";
  }

  return log.chores?.name ?? "Unknown chore";
}

function formatPoints(value: number | string | null) {
  return `${Number(value ?? 0).toFixed(2)} pts`;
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
  centered: {
    alignItems: "center",
    flex: 1,
    gap: spacing.md,
    justifyContent: "center",
    padding: spacing.xl
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  content: {
    gap: spacing.xl,
    padding: spacing.xl,
    paddingBottom: 150
  },
  fab: {
    alignItems: "center",
    backgroundColor: colors.text,
    borderRadius: 999,
    bottom: spacing.xl,
    height: 62,
    justifyContent: "center",
    position: "absolute",
    right: spacing.xl,
    shadowColor: colors.text,
    shadowOpacity: 0.22,
    shadowRadius: 16,
    width: 62
  },
  fabText: {
    color: colors.background,
    fontSize: 32,
    fontWeight: "900",
    lineHeight: 36
  },
  header: {
    gap: spacing.sm
  },
  heroCard: {
    backgroundColor: colors.sun,
    borderRadius: radius.xl,
    gap: spacing.sm,
    padding: spacing.xl
  },
  infoCard: {
    backgroundColor: colors.sky,
    borderRadius: radius.lg,
    padding: spacing.md
  },
  logCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg
  },
  memberChip: {
    backgroundColor: colors.mint,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  memberChipText: {
    color: colors.mintInk,
    fontWeight: "900"
  },
  overlayCloseButton: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.38)",
    borderColor: "rgba(255, 255, 255, 0.32)",
    borderRadius: 12,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30
  },
  overlayCloseText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 18
  },
  overlayActionButton: {
    backgroundColor: colors.text,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  overlayActionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  overlayActionText: {
    color: colors.background,
    fontSize: 14,
    fontWeight: "900"
  },
  overlayDutyButton: {
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    borderColor: "rgba(255, 255, 255, 0.32)",
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  overlayDutyList: {
    gap: spacing.sm
  },
  overlayDutyMeta: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16
  },
  overlayDutyText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900"
  },
  overlayHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between"
  },
  overlayRoot: {
    bottom: 96,
    position: "absolute",
    right: spacing.lg
  },
  overlayTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900"
  },
  root: {
    flex: 1
  },
  safeArea: {
    backgroundColor: colors.background,
    flex: 1
  },
  sectionStack: {
    gap: spacing.md
  },
  softChip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  softChipText: {
    color: colors.text,
    fontWeight: "800"
  },
  subtitle: {
    color: colors.muted,
    maxWidth: 700
  },
  warningCard: {
    backgroundColor: colors.rose,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.lg
  },
  tab: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md
  },
  tabActive: {
    backgroundColor: colors.text,
    borderColor: colors.text
  },
  tabRow: {
    gap: spacing.sm
  },
  tabText: {
    color: colors.text,
    fontWeight: "900"
  },
  tabTextActive: {
    color: colors.background
  },
  tray: {
    backgroundColor: "rgba(255, 248, 232, 0.78)",
    borderColor: "rgba(255, 255, 255, 0.45)",
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    minWidth: 220,
    padding: spacing.md,
    shadowColor: colors.text,
    shadowOpacity: 0.14,
    shadowRadius: 20
  }
});
