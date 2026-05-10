import { StyleSheet, View } from "react-native";

import { Text } from "@/src/components/Text";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type Tone = "mint" | "sun" | "sky" | "rose";

const toneStyles: Record<Tone, { backgroundColor: string; color: string }> = {
  mint: { backgroundColor: colors.mint, color: colors.mintInk },
  rose: { backgroundColor: colors.rose, color: colors.roseInk },
  sky: { backgroundColor: colors.sky, color: colors.skyInk },
  sun: { backgroundColor: colors.sun, color: colors.sunInk }
};

type StatCardProps = {
  label: string;
  value: string;
  helper: string;
  tone: Tone;
};

export function StatCard({ label, value, helper, tone }: StatCardProps) {
  const toneStyle = toneStyles[tone];

  return (
    <View style={[styles.card, { backgroundColor: toneStyle.backgroundColor }]}>
      <Text variant="caption" style={{ color: toneStyle.color }}>
        {label}
      </Text>
      <Text variant="heading" style={{ color: toneStyle.color }}>
        {value}
      </Text>
      <Text variant="caption" style={{ color: toneStyle.color }}>
        {helper}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    flexBasis: 180,
    flexGrow: 1,
    gap: spacing.xs,
    padding: spacing.lg
  }
});
