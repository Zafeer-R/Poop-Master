import { StyleSheet, View } from "react-native";

import { ScreenShell } from "@/src/components/ScreenShell";
import { Text } from "@/src/components/Text";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type PlaceholderScreenProps = {
  eyebrow: string;
  title: string;
  body: string;
};

export function PlaceholderScreen({ eyebrow, title, body }: PlaceholderScreenProps) {
  return (
    <ScreenShell eyebrow={eyebrow} title={title}>
      <View style={styles.card}>
        <Text variant="heading">Scaffold only</Text>
        <Text>{body}</Text>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.xl
  }
});
