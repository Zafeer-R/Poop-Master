import { type PropsWithChildren } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/src/components/Text";
import { colors } from "@/src/theme/colors";
import { spacing } from "@/src/theme/spacing";

type ScreenShellProps = PropsWithChildren<{
  eyebrow: string;
  title: string;
  subtitle?: string;
}>;

export function ScreenShell({ eyebrow, title, subtitle, children }: ScreenShellProps) {
  return (
    <SafeAreaView edges={["bottom"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text variant="eyebrow">{eyebrow}</Text>
          <Text variant="title">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>

        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    padding: spacing.xl,
    paddingBottom: spacing.xxl
  },
  header: {
    gap: spacing.sm
  },
  safeArea: {
    backgroundColor: colors.background,
    flex: 1
  },
  subtitle: {
    color: colors.muted,
    maxWidth: 680
  }
});
