import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { supabase } from "@/src/lib/supabase";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true
  })
});

export async function registerPushTokenForUser(userId: string) {
  const permission = await Notifications.getPermissionsAsync();
  const finalPermission =
    permission.status === "granted" ? permission : await Notifications.requestPermissionsAsync();

  if (finalPermission.status !== "granted") {
    return { skipped: true, reason: "Push notification permission was not granted." };
  }

  const projectId = getExpoProjectId();
  const tokenResult = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined
  );
  const token = tokenResult.data;

  const { error } = await supabase.from("notification_tokens").upsert(
    {
      expo_push_token: token,
      is_active: true,
      platform: Platform.OS,
      user_id: userId,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id,expo_push_token" }
  );

  if (error) {
    throw error;
  }

  return { skipped: false, token };
}

function getExpoProjectId() {
  return (
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId
  );
}
