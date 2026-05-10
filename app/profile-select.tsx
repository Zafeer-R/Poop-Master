import { router } from "expo-router";

import { ScreenShell } from "@/src/components/ScreenShell";
import { SeedUserList } from "@/src/components/SeedUserList";

export default function ProfileSelectScreen() {
  return (
    <ScreenShell
      eyebrow="MVP login"
      title="Who is running the house today?"
      subtitle="Profile selection replaces full auth for the first MVP pass."
    >
      <SeedUserList onSelect={() => router.replace("/home")} />
    </ScreenShell>
  );
}
