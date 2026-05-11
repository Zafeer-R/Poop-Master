# Project Summary For LLM Handoff

## Project

`PoopMaster` is an Expo React Native + Expo Web app backed by Supabase. It gamifies chores for 5 roommates and 2 cats.

The most important invariant is strict separation of Pet Duty points and House Duty points. These categories must never be combined for rankings, waivers, penalties, monthly winners, tie-breakers, or stats.

## Users And Chores

Seed users:
- Zafeer: Pet + House, admin.
- Arham: Pet + House.
- Lakshman: Pet + House.
- Adarsh: Pet + House.
- Jishnu: House only.

Pet chores:
- Poop Clean: 1 point.
- Pee Clean: 1 point.
- Litter Clean: 4 points, scheduled.
- Feeding the Cats: 2 points.
- Litter Trash Disposal: 5 points.
- Ad-Hoc Pet Work: 0 base points, requires voting.

House chores:
- Kitchen Clean-up: 6 points.
- Floor Mopping: 3 points.
- Brooming: 2 points.
- Grocery Stock-up: 2 points.
- Trash Disposal: 2 points.
- Dishwasher - Filling: 3 points.
- Dishwasher - Emptying: 3 points.
- Ad-Hoc House Work: 0 base points, requires voting.

## Implemented App Screens

- `app/profile-select.tsx`: simple MVP household profile selection.
- `app/home.tsx`: dashboard with four horizontal tabs: Pet Duty, Pet Duty Logs, House Duty, House Duty Logs.
- `app/add-chore.tsx`: normal chore and ad-hoc chore submission.
- `app/votes.tsx`: pending ad-hoc votes with eligibility filtering and 0-5 voting.
- `app/leaderboards.tsx`: separate Pet and House leaderboards.
- `app/stats.tsx`: selected-user stats separated by Pet and House.
- `app/scheduled-duty.tsx`: Litter Clean assignment, queue, and waiver history.
- `app/monthly-winners.tsx`: declares and displays monthly Poop Master and House Champion.

There is no standalone poke page. Nudges are sent from the dashboard section.

## Supabase Schema And Migrations

Run SQL files in this order:

1. `supabase/migrations/20260510170000_create_core_database_layer.sql`
2. `supabase/seed.sql`
3. `supabase/migrations/20260510173000_submit_normal_chore_rpc.sql`
4. `supabase/migrations/20260510174500_category_ledger_views.sql`
5. `supabase/migrations/20260510180000_ad_hoc_voting_rpcs.sql`
6. `supabase/migrations/20260510181500_scheduled_litter_duty_rpc.sql`
7. `supabase/migrations/20260510183000_monthly_winners_rpc.sql`
8. `supabase/migrations/20260510184500_notifications_and_poke_rpc.sql`
9. `supabase/migrations/20260510190000_vote_reminders_rpc.sql`

Important tables:
- `users`
- `chores`
- `chore_logs`
- `chore_log_participants`
- `ad_hoc_votes`
- `point_transactions`
- `scheduled_duties`
- `duty_rotation_state`
- `duty_waivers`
- `pokes`
- `vote_reminders`
- `monthly_category_scores`
- `monthly_winners`
- `notification_tokens`
- `notification_events`

Important source-of-truth rule:
- `point_transactions` is the scoring ledger.
- Every points row has `point_category = 'pet'` or `point_category = 'house'`.

## Backend RPCs

Implemented RPCs:
- `submit_normal_chore(p_chore_id, p_submitted_by_user_id, p_participant_user_ids, p_note)`.
- `get_category_monthly_leaderboard(p_point_category, p_month, p_year)`.
- `get_user_category_stats(p_user_id, p_point_category, p_month, p_year)`.
- `submit_ad_hoc_chore(p_chore_id, p_submitted_by_user_id, p_participant_user_ids, p_description, p_requested_points)`.
- `vote_on_ad_hoc_chore(p_chore_log_id, p_voter_user_id, p_vote_points)`.
- `assign_litter_clean_duty(p_scheduled_for_date)`.
- `close_monthly_category(p_point_category, p_month, p_year, p_reward_note)`.
- `get_monthly_winners(p_month, p_year)`.
- `send_poke(p_from_user_id, p_to_user_id, p_chore_id, p_message)`.
- `finalize_ad_hoc_chore_from_votes(p_chore_log_id, p_created_by_user_id)`.
- `process_ad_hoc_vote_reminders(p_chore_log_id)`.

## Business Logic Details

Normal chore submission:
- Submitter must be active and eligible for the chore category.
- Submitter must remain a participant.
- Participants must be active and eligible for the chore category.
- Points split evenly and are written as `chore_award` transactions in the chore category.

Ad-hoc chore submission:
- Description required.
- Requested points must be integer `0..5`.
- Creates `pending_vote` chore log.
- No points are awarded at submission time.
- Notification events are created for eligible voters.
- Eligible voters are category members excluding submitter and participants.

Ad-hoc voting:
- Voters submit 0-5.
- Submitter cannot vote.
- Participants cannot vote.
- Duplicate votes are blocked.
- Final points are `floor(average votes)`.
- Final points split across participants and written to category-specific `point_transactions`.

Scheduled Litter Clean:
- Uses Pet Duty only.
- One scheduled duty per date.
- Default date uses America/Chicago.
- Rotation pointer stored in `duty_rotation_state`.
- Waiver threshold is 10 monthly Pet points.
- Waiver deduction is 4 Pet points.
- Waiver deductions are negative `point_transactions` with `point_category = 'pet'`.
- House points are never used for waiver checks.

Monthly winners:
- Pet winner title: Poop Master.
- House winner title: House Champion.
- Pet tie-breaker: points, Pet chore count, Litter Clean count, shared win.
- House tie-breaker: points, House chore count, Kitchen Clean-up count, shared win.
- Monthly closeout snapshots `monthly_category_scores`.
- Monthly winners are stored in `monthly_winners`.
- Re-running a category/month closeout replaces derived winner rows for that category/month/year.

Notifications:
- App registers Expo push tokens only on native iOS/Android.
- Web skips push token registration for MVP.
- Backend inserts `notification_events`.
- Edge Function `supabase/functions/send-notifications/index.ts` sends pending events via Expo Push.
- Function marks events `sent` or `failed`.
- `send_poke` creates poke and notification event, enforcing 30-minute anti-spam.
- `process_ad_hoc_vote_reminders` sends up to two reminders, then applies a 1-point category-specific vote penalty.

## Supabase Edge Function

Function:
- `send-notifications`

Deploy:

```sh
npx supabase functions deploy send-notifications
```

Invoke with HTTP if CLI lacks `functions invoke`:

```powershell
Invoke-RestMethod -Method Post -Uri 'https://acrzfijnuhkncbywlrvr.functions.supabase.co/send-notifications' -Headers @{Authorization="Bearer <anon-jwt-key>"}
```

If deployed with `--no-verify-jwt`, omit the auth header for testing only.

Observed behavior:
- Function invocation returned `sent=0`, `failed=0`, `skipped=5` when there were no native push tokens.
- This is expected on web because web does not populate `notification_tokens`.

## Tests

Current test files:
- `src/lib/scheduledDuty.test.ts`
- `src/lib/monthlyWinnerRules.test.ts`

Current tests cover:
- Pet-only waiver checks.
- House points cannot waive Litter Clean.
- All-users-waived scheduled duty edge case.
- Monthly winner tie-breakers.
- Category-separated monthly closeout mock run.

Validation commands:

```sh
npm run typecheck
npm run lint
npm test -- --runInBand
npx expo export --platform web --clear
```

Known recent validation:
- Typecheck passed.
- Lint passed.
- Tests passed.
- Web export passed after fixing `expo-notifications` web bundling.

## Important Current Issues And Caveats

- Native notification token registration has not been fully verified on a real device.
- `notification_tokens` remains empty when using web only; this is expected.
- There are platform-specific notification files plus a web-safe dynamic import approach. Ensure web bundling does not import `expo-notifications` directly.
- The local Supabase CLI version did not expose `functions invoke`; use HTTP invocation.
- Supabase CLI may warn about Docker config access; hosted function deploy/list may still work if authenticated.
- `.env` previously included commented DB password-like values. Remove secrets and do not commit sensitive logs.
- `README.md` still has some older wording in the Current Scope section and should be refreshed before a public handoff.

## Files Most Relevant For Future Work

- `docs/PRODUCT_SPEC.md`: full product requirements.
- `plan/phases.md`: implementation status.
- `plan/goals.md`: next deliverables.
- `plan/summary.md`: this handoff summary.
- `app/home.tsx`: dashboard, tabs, nudges, push registration call.
- `app/add-chore.tsx`: normal/ad-hoc submission.
- `app/votes.tsx`: ad-hoc voting UI.
- `app/scheduled-duty.tsx`: scheduled duty UI.
- `app/monthly-winners.tsx`: monthly closeout UI.
- `src/lib/categoryLedger.ts`: leaderboard/stats RPC client.
- `src/lib/monthlyWinners.ts`: monthly winners RPC client.
- `src/lib/notifications.ts`: web-safe push token registration entry point.
- `supabase/migrations/`: all schema/RPC logic.
- `supabase/functions/send-notifications/index.ts`: push sending Edge Function.
