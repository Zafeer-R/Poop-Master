import { Text as NativeText, type TextProps as NativeTextProps, StyleSheet } from "react-native";

import { colors } from "@/src/theme/colors";

type TextVariant = "title" | "heading" | "body" | "caption" | "eyebrow";

type TextProps = NativeTextProps & {
  variant?: TextVariant;
};

export function Text({ variant = "body", style, ...props }: TextProps) {
  return <NativeText {...props} style={[styles.base, styles[variant], style]} />;
}

const styles = StyleSheet.create({
  base: {
    color: colors.text
  },
  body: {
    fontSize: 16,
    lineHeight: 24
  },
  caption: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19
  },
  eyebrow: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase"
  },
  heading: {
    fontSize: 24,
    fontWeight: "900",
    lineHeight: 30
  },
  title: {
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1,
    lineHeight: 39
  }
});
