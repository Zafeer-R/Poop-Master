import { Link } from "expo-router";
import { StyleSheet, View } from "react-native";

import { StatCard } from "@/src/components/StatCard";
import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import { colors } from "@/src/theme/colors";
import { spacing } from "@/src/theme/spacing";

const quickLinks = [
  { href: "/add-chore", label: "Add Pet Duty" },
  { href: "/add-chore", label: "Add House Duty" },
  { href: "/pokes", label: "Poke Someone" },
  { href: "/leaderboards", label: "View Leaderboards" }
] as const;

export default function HomeScreen() {
  return (
    <ScreenShell
      eyebrow="Dashboard shell"
      title="Pet points and house points stay separate."
      subtitle="Future phases will wire these cards to Supabase source-of-truth queries."
    >
      <View style={styles.grid}>
        <StatCard label="Pet Duty" value="0.00" tone="mint" helper="Poop Master race" />
        <StatCard label="House Duty" value="0.00" tone="sun" helper="House Champion race" />
        <StatCard label="Pending Votes" value="0" tone="sky" helper="Pet and house queues" />
        <StatCard label="Active Pokes" value="0" tone="rose" helper="Nudges waiting" />
      </View>

      <View style={styles.linkGrid}>
        {quickLinks.map((link) => (
          <Link key={link.label} href={link.href} style={styles.link}>
            {link.label}
          </Link>
        ))}
      </View>

      <Text variant="caption">
        No combined score is shown here. Any future overall activity metric must be display-only.
      </Text>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md
  },
  link: {
    backgroundColor: colors.text,
    borderRadius: 999,
    color: colors.background,
    fontSize: 15,
    fontWeight: "800",
    overflow: "hidden",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    textAlign: "center"
  },
  linkGrid: {
    gap: spacing.sm
  }
});
