import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const selectedUserKey = "poop-master:selected-user-id";

async function getSecureStore() {
  return import("expo-secure-store");
}

export async function saveSelectedUserId(userId: string) {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(selectedUserKey, userId);
    return;
  }

  const SecureStore = await getSecureStore();
  await SecureStore.setItemAsync(selectedUserKey, userId);
}

export async function getSelectedUserId() {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(selectedUserKey);
  }

  const SecureStore = await getSecureStore();
  return SecureStore.getItemAsync(selectedUserKey);
}

export async function clearSelectedUserId() {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(selectedUserKey);
    return;
  }

  const SecureStore = await getSecureStore();
  await SecureStore.deleteItemAsync(selectedUserKey);
}
