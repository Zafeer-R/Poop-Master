export async function registerPushTokenForUser(_userId: string) {
  return { skipped: true, reason: "Push notification registration is native-only for this MVP." };
}
