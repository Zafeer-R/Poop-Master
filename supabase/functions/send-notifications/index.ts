import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

type NotificationEventRow = {
  id: string;
  user_id: string;
  event_type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
};

type NotificationTokenRow = {
  expo_push_token: string;
};

const expoPushUrl = "https://exp.host/--/api/v2/push/send";

Deno.serve(async () => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Missing Supabase Edge Function environment." }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });

  const { data: events, error: eventsError } = await supabase
    .from("notification_events")
    .select("id,user_id,event_type,title,body,data")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);

  if (eventsError) {
    return jsonResponse({ error: eventsError.message }, 500);
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const event of (events ?? []) as NotificationEventRow[]) {
    const { data: tokens, error: tokensError } = await supabase
      .from("notification_tokens")
      .select("expo_push_token")
      .eq("user_id", event.user_id)
      .eq("is_active", true);

    if (tokensError) {
      await markFailed(supabase, event.id, tokensError.message);
      failed += 1;
      continue;
    }

    const activeTokens = ((tokens ?? []) as NotificationTokenRow[]).map((token) => token.expo_push_token);

    if (activeTokens.length === 0) {
      await markFailed(supabase, event.id, "No active Expo push token for user.");
      skipped += 1;
      continue;
    }

    const messages = activeTokens.map((to) => ({
      body: event.body,
      data: {
        ...(event.data ?? {}),
        eventId: event.id,
        eventType: event.event_type
      },
      sound: "default",
      title: event.title,
      to
    }));

    try {
      const response = await fetch(expoPushUrl, {
        body: JSON.stringify(messages),
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        method: "POST"
      });

      if (!response.ok) {
        await markFailed(supabase, event.id, await response.text());
        failed += 1;
        continue;
      }

      await supabase
        .from("notification_events")
        .update({ sent_at: new Date().toISOString(), status: "sent" })
        .eq("id", event.id);
      sent += 1;
    } catch (error) {
      await markFailed(supabase, event.id, error instanceof Error ? error.message : "Unknown send error.");
      failed += 1;
    }
  }

  return jsonResponse({ failed, sent, skipped });
});

async function markFailed(
  supabase: ReturnType<typeof createClient>,
  eventId: string,
  errorMessage: string
) {
  await supabase
    .from("notification_events")
    .update({
      error_message: errorMessage.slice(0, 1000),
      status: "failed"
    })
    .eq("id", eventId);
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status
  });
}
