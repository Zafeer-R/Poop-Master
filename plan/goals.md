# Next Deliverables

These are the recommended next goals after Phases 1-8.

## 1. Verify Native Notifications End To End

- Run the app on iOS/Android through Expo Go or a dev build.
- Select a profile and grant notification permission.
- Confirm `notification_tokens` receives a row for the selected user.
- Insert a manual `notification_events` row and invoke the Edge Function.
- Confirm `notification_events.status` changes to `sent`.
- Confirm the device receives the push notification.

## 2. Finish Phase 9 Test Coverage

- Add pure unit tests for point splitting and participant validation.
- Add pure unit tests for ad-hoc vote finalization.
- Add database/RPC tests for:
  - `submit_normal_chore`
  - `submit_ad_hoc_chore`
  - `vote_on_ad_hoc_chore`
  - `assign_litter_clean_duty`
  - `close_monthly_category`
  - `process_ad_hoc_vote_reminders`
- Add tests for duplicate vote prevention, self-vote prevention, participant-vote prevention, Pet/House category separation, and scheduled-duty idempotency.
- Add UI smoke tests if the project adopts a stable React Native testing approach.

## 3. Apply And Verify All Supabase Migrations

- Ensure the production/dev Supabase project has every migration in README order.
- Re-run `npm run verify:ledger`.
- Add new verification scripts for:
  - Ad-hoc voting RPC availability.
  - Scheduled duty RPC availability.
  - Monthly winners RPC availability.
  - Notification reminder RPC availability.
- Consider adding a single `verify:supabase` script that checks all required RPCs/tables.

## 4. Improve Dashboard Navigation And Completeness

- Add explicit navigation buttons or cards to Leaderboards, Stats, Scheduled Duty, Monthly Winners, and Profile Switch.
- Show pending vote counts and active nudge counts in category-specific places.
- Keep the main dashboard uncluttered; do not reintroduce standalone poke clutter.
- Confirm the bottom `+` tray behavior on small mobile screens.

## 5. Harden Security Before Real Household Use

- Replace MVP profile selection with Supabase Auth or a household-auth model.
- Tighten RLS so frontend users cannot directly insert sensitive scoring rows.
- Move all point-changing operations behind RPCs or Edge Functions.
- Protect Edge Function invocation with JWT or a custom secret header.
- Remove any local secrets from `.env` comments and avoid committing `error/` logs with sensitive data.

## 6. Add Admin Correction Flow

- Add `correction_audit_logs` if not added in the active schema.
- Add correction/cancel actions for mistaken chore logs.
- Reverse points using `correction_reversal` transactions instead of deleting rows.
- Limit corrections to admin users.

## 7. Product Polish

- Improve empty states and loading states.
- Add better mobile-first layout checks.
- Add clearer copy around Pet vs House separation.
- Add fun but restrained visual polish for winner cards and badges.
- Validate all screens on web and native.

## 8. Operationalize Scheduling

- Configure scheduled execution for daily Litter Clean assignment at 10:00 PM America/Chicago.
- Configure scheduled execution for notification sending.
- Configure scheduled execution for overdue vote reminders.
- Decide whether monthly closeout is manual or scheduled.
