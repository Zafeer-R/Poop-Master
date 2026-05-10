import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const selectedUserKey = "poop-master:selected-user-id";

export async function saveSelectedUserId(userId: string) {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(selectedUserKey, userId);
    return;
  }

  await SecureStore.setItemAsync(selectedUserKey, userId);
}

export async function getSelectedUserId() {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(selectedUserKey);
  }

  return SecureStore.getItemAsync(selectedUserKey);
}

export async function clearSelectedUserId() {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(selectedUserKey);
    return;
  }

  await SecureStore.deleteItemAsync(selectedUserKey);
}
