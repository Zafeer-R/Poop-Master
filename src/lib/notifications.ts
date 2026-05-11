import Constants from "expo-constants";
import { Platform } from "react-native";

import { supabase } from "@/src/lib/supabase";

type ExpoNotificationsModule = typeof import("expo-notifications");

declare const require: (moduleName: string) => ExpoNotificationsModule;

let notificationHandlerConfigured = false;

export async function registerPushTokenForUser(userId: string) {
  if (Platform.OS === "web") {
    return { skipped: true, reason: "Push notification registration is native-only for this MVP." };
  }

  const Notifications = getNotificationsModule();
  configureNotificationHandler(Notifications);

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

function getNotificationsModule() {
  const moduleName = "expo-notifications";
  return require(moduleName);
}

function configureNotificationHandler(Notifications: ExpoNotificationsModule) {
  if (notificationHandlerConfigured) {
    return;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true
    })
  });
  notificationHandlerConfigured = true;
}

function getExpoProjectId() {
  return (
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId
  );
}
