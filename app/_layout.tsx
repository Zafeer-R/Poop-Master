import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { colors } from "@/src/theme/colors";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" backgroundColor={colors.background} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: {
            fontWeight: "800"
          },
          contentStyle: {
            backgroundColor: colors.background
          }
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="profile-select" options={{ title: "Pick Profile" }} />
        <Stack.Screen name="home" options={{ title: "Home" }} />
        <Stack.Screen name="add-chore" options={{ title: "Add Chore" }} />
        <Stack.Screen name="votes" options={{ title: "Pending Votes" }} />
        <Stack.Screen name="leaderboards" options={{ title: "Leaderboards" }} />
        <Stack.Screen name="stats" options={{ title: "Stats" }} />
        <Stack.Screen name="scheduled-duty" options={{ title: "Scheduled Duty" }} />
        <Stack.Screen name="pokes" options={{ title: "Pokes" }} />
        <Stack.Screen name="monthly-winners" options={{ title: "Monthly Winners" }} />
      </Stack>
    </SafeAreaProvider>
  );
}
