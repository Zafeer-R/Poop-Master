# MVP Phase Status

This file tracks the implemented state of the MVP phases from `docs/PRODUCT_SPEC.md`.

## Phase 1: Expo App Setup - Complete

- Expo Router app shell is in place under `app/`.
- TypeScript, Expo web, linting, Jest, Supabase client, environment handling, and profile storage are configured.
- Base routes exist for profile selection, home, add chore, votes, leaderboards, stats, scheduled duty, and monthly winners.
- The standalone `pokes` page was intentionally removed because nudges live inside the dashboard flow.
- Web blank-screen issues were fixed by using `Slot`, dynamic/native-only notification loading, and dependency pinning.
- Main files: `app/_layout.tsx`, `app/profile-select.tsx`, `src/lib/supabase.ts`, `src/lib/profileStorage.ts`, `package.json`, `app.json`.

## Phase 2: Supabase Schema And Seed Data - Complete

- Core schema migration creates users, chores, chore logs, participants, votes, point transactions, scheduled duties, rotation state, waivers, pokes, monthly scores/winners, notification tokens/events, and RLS policies.
- `point_transactions.point_category` is required and constrained to `pet` or `house`.
- Pet waiver deductions are constrained to Pet Duty only.
- Seed data creates the 5 household users, all Pet/House chores, ad-hoc chores, and the initial Litter Clean rotation state.
- Later migration added `vote_reminders`, which was present in the spec but not in the initial table request.
- Main files: `supabase/migrations/20260510170000_create_core_database_layer.sql`, `supabase/seed.sql`, `supabase/migrations/20260510190000_vote_reminders_rpc.sql`.

## Phase 3: Chore Submission Flow - Complete

- Profile selection persists the selected household user locally.
- Add Chore screen loads active users/chores from Supabase.
- Current user is selected by default and cannot be removed from participants.
- UI filters participants by Pet Duty or House Duty membership.
- Normal chore submission uses backend RPC `submit_normal_chore`.
- Backend creates `chore_logs`, `chore_log_participants`, and category-specific `point_transactions`.
- Add Chore also supports ad-hoc submissions, but voting/finalization belongs to Phase 5.
- Main files: `app/add-chore.tsx`, `supabase/migrations/20260510173000_submit_normal_chore_rpc.sql`.

## Phase 4: Separate Pet/House Point Ledger - Complete

- `point_transactions` is the source of truth for scoring.
- Category leaderboard and stats RPCs filter by `point_category`.
- Home dashboard, leaderboards, and stats display Pet Duty and House Duty separately.
- No combined score is used for rankings, winners, waivers, penalties, or stats.
- Dashboard gracefully warns if ledger RPC migration is missing instead of hanging.
- Main files: `src/lib/categoryLedger.ts`, `app/home.tsx`, `app/leaderboards.tsx`, `app/stats.tsx`, `supabase/migrations/20260510174500_category_ledger_views.sql`.

## Phase 5: Ad-Hoc Voting - Complete

- Add Chore supports ad-hoc Pet and House submissions with description and requested integer points `0..5`.
- Backend RPC `submit_ad_hoc_chore` creates pending chore logs without awarding points.
- Eligible voters are category members excluding submitter and all participants.
- Pending Votes screen shows votable and non-votable pending submissions.
- Backend RPC `vote_on_ad_hoc_chore` records votes and finalizes when all eligible voters have voted.
- Final award is `floor(average votes)`, split across participants, and written to category-specific `point_transactions`.
- Database triggers prevent duplicate, self, participant, and wrong-category votes.
- Main files: `app/votes.tsx`, `app/add-chore.tsx`, `supabase/migrations/20260510180000_ad_hoc_voting_rpcs.sql`.

## Phase 6: Scheduled Pet Duty Waiver Logic - Complete

- Backend RPC `assign_litter_clean_duty` idempotently creates one Litter Clean duty per date.
- Logic uses Pet Duty points only and does not read House Duty points for waiver checks.
- Rotation uses `duty_rotation_state` and active Pet Duty members.
- Waiver threshold is 10 monthly Pet Duty points.
- Waiver deduction is 4 Pet Duty points, stored as a negative `waiver_deduction`.
- Waiver events are logged in `duty_waivers`.
- If all users qualify for waiver, the assignee is the lowest current Pet balance after deductions.
- Scheduled Duty screen can assign/refresh today, show assignee, original queue pick, queue pointer, waivers, and recent duties.
- Unit tests cover the mock assignment and all-waived edge case.
- Main files: `app/scheduled-duty.tsx`, `src/lib/scheduledDuty.ts`, `src/lib/scheduledDuty.test.ts`, `supabase/migrations/20260510181500_scheduled_litter_duty_rpc.sql`.

## Phase 7: Leaderboards And Stats - Complete

- Separate Pet and House leaderboard screen is implemented.
- Separate user stats screen is implemented.
- Monthly closeout RPC `close_monthly_category` snapshots monthly scores and declares winners by category.
- Poop Master uses Pet Duty points only.
- House Champion uses House Duty points only.
- Tie-breakers are implemented:
  - Pet: points, Pet chore count, Litter Clean count, shared win if still tied.
  - House: points, House chore count, Kitchen Clean-up count, shared win if still tied.
- Monthly Winners screen can declare/redeclare monthly winners and show saved category winners.
- Unit tests cover tie-breakers and category-separated monthly closeout mock runs.
- Main files: `app/monthly-winners.tsx`, `src/lib/monthlyWinners.ts`, `src/lib/monthlyWinnerRules.ts`, `src/lib/monthlyWinnerRules.test.ts`, `supabase/migrations/20260510183000_monthly_winners_rpc.sql`.

## Phase 8: Notifications - Mostly Complete

- `notification_events` and `notification_tokens` tables exist.
- Backend logic now creates notification events for ad-hoc vote requests, vote completion, vote reminders, vote penalties, pokes, scheduled duty assignment/waivers, and monthly winners.
- Expo push token registration was added for native iOS/Android.
- Web intentionally skips push token registration for MVP.
- Supabase Edge Function `send-notifications` sends pending events through Expo Push and marks events `sent` or `failed`.
- `send_poke` RPC enforces the 30-minute anti-spam rule and creates poke notification events.
- `process_ad_hoc_vote_reminders` sends up to two reminder events, applies a 1-point category-specific penalty after ignored reminders, and finalizes from received votes.
- Current limitation: native push token registration still needs real-device verification through Expo Go/dev build. Web cannot populate `notification_tokens`.
- Current limitation: function invocation uses HTTP/PowerShell because local Supabase CLI version does not expose `functions invoke`.
- Main files: `src/lib/notifications.ts`, `supabase/functions/send-notifications/index.ts`, `supabase/migrations/20260510184500_notifications_and_poke_rpc.sql`, `supabase/migrations/20260510190000_vote_reminders_rpc.sql`.

## Phase 9: Tests - In Progress

- Jest is configured and running.
- Current tests cover:
  - Scheduled Litter Clean waiver assignment mock run.
  - All-users-waived scheduled duty edge case.
  - Monthly winner tie-breakers.
  - Category-separated monthly closeout mock run.
- Validation commands have passed repeatedly:
  - `npm run typecheck`
  - `npm run lint`
  - `npm test -- --runInBand`
  - `npx expo export --platform web --clear`
- Remaining test gaps:
  - Database/RPC integration tests.
  - Normal chore point split tests.
  - Ad-hoc vote finalization tests.
  - Duplicate vote/self-vote/participant-vote tests against the database.
  - Notification Edge Function tests.
  - UI smoke tests.

## Known Product Risks And Decisions

- Ignored vote penalty conflict: spec has both 1-point and 2-point language. The implementation uses 1 point.
- Monthly reset: implemented as monthly snapshots/winner records without deleting or zeroing historical `point_transactions`.
- MVP profile selection has relaxed RLS because there is no real authenticated household user yet.
- Scheduled duty timezone defaults to `America/Chicago` in the RPC.
- Notification tokens are native-only for MVP; web push is deferred.
- Monthly winner closeout deletes/replaces derived winner rows for the same category/month/year when rerun. Point transactions remain the source of truth.
