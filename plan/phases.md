# MVP Implementation Plan

## Phase 1: Expo App Setup

- Initialize Expo React Native app with Expo Router under `app/`.
- Add TypeScript, Expo web support, lint/test tooling, Supabase client, local profile storage, and env handling.
- Create base routes: profile select, home, add chore, votes, leaderboards, stats, scheduled duty, pokes, monthly winners.
- Establish light, playful design system: colors, typography, cards, badges, spacing, shared UI components.
- Likely files: `app/`, `package.json`, `app.json`, `tsconfig.json`, `.env.example`, `README.md`.

## Phase 2: Supabase Schema And Seed Data

- Add SQL migrations for all core tables: users, chores, chore logs, participants, votes, point transactions, scheduled duties, rotation state, waivers, pokes, reminders, monthly scores, winners, notifications, audit logs.
- Enforce `point_category in ('pet', 'house')` everywhere points are written.
- Seed 5 users, membership flags, admin user, all pet/house chores, and initial litter rotation state.
- Add basic RLS policies with frontend-safe reads/writes and protected scoring tables.
- Likely files: `supabase/migrations/*.sql`, `supabase/seed.sql`.

## Phase 3: Chore Submission Flow

- Build profile selection and persist selected user locally.
- Build normal chore submission for pet/house chores.
- Enforce participant rules in UI and backend: current user selected by default, cannot remove self, category membership validation.
- Implement backend RPC/Edge Function for normal chore submission that creates `chore_logs`, `chore_log_participants`, and categorized `point_transactions`.
- Split points precisely using numeric decimals.
- Keep frontend previews non-authoritative.

## Phase 4: Separate Pet/House Point Ledger

- Make `point_transactions` the scoring source of truth.
- Add reusable backend helpers/views/RPCs for monthly balances, all-time balances, category leaderboards, and per-user stats.
- Ensure every query filters by `point_category`.
- Do not create combined scoring logic.
- Add visible UI separation between Pet Duty and House Duty scores.

## Phase 5: Ad-Hoc Voting

- Add ad-hoc submission mode with description and requested integer points `0..5`.
- Create pending vote logs without awarding points.
- Determine eligible voters by duty category, excluding submitter and all participants.
- Build pending votes screen with vote submission.
- Backend finalizes only when all eligible voters vote for MVP.
- Final award = `floor(average votes)`, split across participants, written to `point_transactions` with matching category.
- Prevent duplicate/self/participant votes at DB and backend levels.

## Phase 6: Scheduled Pet Duty Waiver Logic

- Implement daily Litter Clean assignment as backend-only logic.
- Store one scheduled duty per chore/date with idempotency.
- Rotate through Pet Duty members using `duty_rotation_state`.
- Check only Pet Duty balance for waiver threshold.
- If user has at least 10 Pet Duty points, deduct 4 Pet Duty points using `waiver_deduction`, log `duty_waivers`, then check next person.
- Track checked users to prevent infinite loops.
- If all users qualify for waiver, apply safe deductions and assign lowest current Pet Duty balance after deductions.
- Notify final assignee.

## Phase 7: Leaderboards And Stats

- Build separate Pet Duty and House Duty leaderboards.
- Sort Pet only by pet transactions; sort House only by house transactions.
- Add user stats page with separate monthly/all-time stats, chores completed, ad-hoc points, waivers, penalties, and winner history.
- Add monthly winner logic with separate category records.
- Implement tie-breakers:
  - Pet: points, pet chore count, Litter Clean count, shared win.
  - House: points, house chore count, Kitchen Clean-up count, shared win.

## Phase 8: Notifications

- Register Expo push tokens per selected user/device.
- Add notification event creation and send Edge Function.
- Send notifications for scheduled duty, reassignment, ad-hoc vote request, vote reminders, vote penalty, vote completion, pokes, and monthly winners.
- Notification failures should update `notification_events` but never rollback chore/scoring logic.
- Implement poke feature and 30-minute anti-spam rule.
- Reuse poke/reminder infrastructure for overdue voting.

## Phase 9: Tests

- Add unit tests for pure business logic: point split, vote finalization, category filtering, waiver recursion, winner tie-breakers.
- Add database/RPC tests where feasible for duplicate votes, self-vote prevention, participant vote prevention, point transaction category enforcement, scheduled duty idempotency.
- Add UI smoke tests for profile select, chore submit, pending votes, and leaderboards if tooling supports it.
- Required high-priority tests: Pet/House separation, Pet waiver uses only Pet points, House points cannot waive Litter Clean, category-specific penalties, monthly winners by category.

## Key Files Expected To Change Later

- `app/` for Expo routes, screens, components, hooks, and Supabase client code.
- `supabase/migrations/` for schema, constraints, RLS, functions, and triggers.
- `supabase/functions/` for notifications, scheduled duty assignment, voting finalization, monthly closeout if implemented as Edge Functions.
- `supabase/seed.sql` for users, chores, and rotation seed data.
- `README.md` for setup, Supabase env vars, local run steps, and test commands.

## Unclear Requirements And Risks

- Product spec has a conflict on ignored vote penalty: main rules say 1-point penalty; open questions mention 2-point penalty. Implement 1 point unless corrected.
- Monthly reset conflicts slightly with immutable `point_transactions` as source of truth. Best approach: do not zero historical rows; calculate by month/year and store monthly snapshots/winners.
- MVP profile selection plus RLS is tricky because there is no real authenticated user. Use relaxed MVP policies, anonymous auth, or an Edge Function/RPC boundary.
- Scheduled 10 PM behavior depends on Supabase cron availability and timezone choice. Define whether 10 PM means America/Chicago.
- All-eligible-voters-required voting can deadlock without reminder timeout rules. The timeout duration is not specified.
- Group ad-hoc point splitting after `floor(average)` may create fractional awards; display and tie-breaker handling should be explicit.
- Notification support differs across native and web; Expo web push may need separate handling or be deferred.
- Admin corrections are specified but probably should be a later MVP-adjacent feature unless required for first release.
