import { Pressable, StyleSheet, View } from "react-native";

import { Text } from "@/src/components/Text";
import { saveSelectedUserId } from "@/src/lib/profileStorage";
import { seedUsers } from "@/src/lib/seedUsers";
import { colors } from "@/src/theme/colors";
import { radius } from "@/src/theme/radius";
import { spacing } from "@/src/theme/spacing";

type SeedUserListProps = {
  onSelect: () => void;
};

export function SeedUserList({ onSelect }: SeedUserListProps) {
  return (
    <View style={styles.list}>
      {seedUsers.map((user) => (
        <Pressable
          key={user.id}
          accessibilityRole="button"
          onPress={async () => {
            await saveSelectedUserId(user.id);
            onSelect();
          }}
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        >
          <View style={styles.avatar}>
            <Text variant="heading">{user.name.slice(0, 1)}</Text>
          </View>
          <View style={styles.copy}>
            <Text variant="heading">{user.name}</Text>
            <Text variant="caption">
              {user.isPetDutyMember ? "Pet + House Duty" : "House Duty"}
              {user.isAdmin ? " / Admin" : ""}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    backgroundColor: colors.sun,
    borderRadius: radius.md,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  card: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md
  },
  cardPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.99 }]
  },
  copy: {
    flex: 1
  },
  list: {
    gap: spacing.md
  }
});
