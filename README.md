# POOP-MASTER

Gamified house management app for 5 roommates and 2 cats.

## Current Scope

Phase 1 sets up the Expo React Native app shell only. Chore submission, voting, scheduled duty logic, notifications, and scoring flows are intentionally left for later phases.

## Requirements

- Node.js
- npm
- Expo-compatible iOS, Android, or web runtime
- Supabase project with the migrations in `supabase/migrations`

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy environment variables:

   ```sh
   cp .env.example .env
   ```

3. Fill in:

   ```sh
   EXPO_PUBLIC_SUPABASE_URL=
   EXPO_PUBLIC_SUPABASE_ANON_KEY=
   ```

4. Start the app:

   ```sh
   npm run start
   ```

## Supabase SQL Order

If you are using the Supabase Dashboard SQL Editor instead of the CLI, run SQL files in this order:

1. `supabase/migrations/20260510170000_create_core_database_layer.sql`
2. `supabase/seed.sql`
3. `supabase/migrations/20260510173000_submit_normal_chore_rpc.sql`
4. `supabase/migrations/20260510174500_category_ledger_views.sql`
5. `supabase/migrations/20260510180000_ad_hoc_voting_rpcs.sql`
6. `supabase/migrations/20260510181500_scheduled_litter_duty_rpc.sql`
7. `supabase/migrations/20260510183000_monthly_winners_rpc.sql`
8. `supabase/migrations/20260510184500_notifications_and_poke_rpc.sql`
9. `supabase/migrations/20260510190000_vote_reminders_rpc.sql`

## Notifications

Phase 8 registers Expo push tokens on native iOS/Android after profile selection. Web skips push
registration for the MVP.

Notification-producing backend logic writes rows to `notification_events`. To send pending events,
deploy the Supabase Edge Function:

```sh
npx supabase functions deploy send-notifications
```

Then invoke it manually or from a scheduled job:

```sh
npx supabase functions invoke send-notifications
```

The function uses Supabase Edge Function secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`,
which Supabase provides in the hosted runtime. Do not expose the service role key in the Expo app.

For overdue ad-hoc votes, run the reminder RPC manually or from a scheduled job:

```sql
select * from public.process_ad_hoc_vote_reminders();
```

It sends up to two reminder events. After two ignored reminders, it applies a 1-point penalty in
the same point category as the ad-hoc chore and finalizes from the votes already received.

## Supabase CLI

The Supabase CLI is installed as a dev dependency. Check it with:

```sh
npx supabase --version
```

For linked-project workflows later, use `npx supabase login`, `npx supabase link --project-ref <project-ref>`, then manage migrations from `supabase/migrations`.

## Scripts

- `npm run start` starts Expo.
- `npm run ios` starts Expo for iOS.
- `npm run android` starts Expo for Android.
- `npm run web` starts Expo for web.
- `npm run typecheck` runs TypeScript without emitting files.
- `npm run lint` runs ESLint.
- `npm run test` runs Jest.

## Scoring Rule

Pet Duty and House Duty points are separate systems. Do not combine them for rankings, waivers, penalties, monthly winners, or any scoring logic.
