# Codex Prompt: Build a Gamified House Management App

Build a clean, fun, light-themed house management app for 5 roommates and 2 pets. The goal of the app is to make house chores feel like a game by awarding points, tracking monthly stats, and crowning monthly winners.

The most important scoring rule is that **Pet Duty points and House Duty points must be completely separate point systems**. They must never be combined for waivers, rankings, monthly winner logic, penalties, or point calculations.

The app must support:
- iOS app
- Android app
- Web app

Preferred stack:
- Frontend/mobile: Expo React Native with Expo Router
- Web support: Expo web from the same codebase
- Backend/database: Supabase
- Auth: Supabase Auth eventually, but MVP can start with simple household profile selection
- Notifications: Expo Push Notifications triggered through Supabase Edge Functions
- Database helpers: Use Supabase MCP if available during development
- Styling: clean, funky, playful, light-themed UI
- No generic AI-looking UI, no over-designed dashboard clutter, no “AI slop”

---

# Important MCP Guidance

Use Supabase MCP as a development-time assistant only.

MCP can be used to:
- Inspect the Supabase project
- Understand existing tables
- Generate or validate SQL migrations
- Review RLS policies
- Generate TypeScript types
- Help debug database issues
- Verify schema consistency

Do not make MCP a runtime dependency for the mobile/web app.

The app itself should communicate with Supabase using:
- Supabase client SDK
- Supabase Edge Functions
- Supabase Postgres
- Supabase Realtime where useful

Security rules:
- Never expose Supabase service role keys in the frontend.
- Keep all admin operations inside Edge Functions or secure backend functions.
- Commit all schema changes as SQL migration files.
- MCP-generated changes must still be reviewed before applying.
- Add comments in migration files explaining important tables, triggers, and policies.

---

# Core Users

There are 5 house members:

1. Zafeer
2. Arham
3. Lakshman
4. Adarsh
5. Jishnu

There are 2 pets/cats.

Pet Duty members:
- Zafeer
- Arham
- Lakshman
- Adarsh

House Duty members:
- Zafeer
- Arham
- Lakshman
- Adarsh
- Jishnu

Admin role:
- At least one user should be marked as admin.
- Admin can later review disputes, correct mistaken logs, and add reward notes.
- All corrections must preserve history through audit/point transaction records. Do not hard-delete completed logs.

---

# Main App Goal

Users complete chores, earn points, and compete monthly.

The app must maintain two independent point systems:

1. Pet Duty Points
2. House Duty Points

Do not combine Pet Duty points and House Duty points for:
- Monthly rankings
- Winner calculation
- Scheduled duty waivers
- Banked point checks
- Penalties
- Stats calculations
- Tie-breakers

The app may optionally show a display-only “overall activity” value later, but this must not be used for rankings, waivers, penalties, or winner logic.

At the end of every month:

1. Calculate each user’s monthly Pet Duty points.
2. Calculate each user’s monthly House Duty points separately.
3. Declare the highest Pet Duty scorer as the monthly “Poop Master.”
4. Declare the highest House Duty scorer as the monthly “House Master.”
5. Save monthly winners separately by category.
6. Reset monthly Pet Duty points and House Duty points for the new month.
7. Preserve all historical chore logs, point transactions, votes, waivers, penalties, and winner history.

The reward is decided outside the app for now, but the app should support an optional reward note later, such as:
- Monetary reward
- Reduced work for some time
- Custom reward

---

# Main Sections

The app has two main chore sections:

1. Pet Duty
2. House Duty

---

# Separate Point Systems

This is a critical business rule.

Pet Duty and House Duty must have separate point ledgers.

Examples:

- If Zafeer earns 10 Pet Duty points and 15 House Duty points:
  - Pet Duty score = 10
  - House Duty score = 15
  - These should not become 25 for ranking purposes.

- If Litter Clean waiver requires 10 banked points:
  - Only Pet Duty points count.
  - House Duty points cannot be used to waive Pet Duty work.

- If there is a House Duty penalty:
  - Deduct from House Duty points only.
  - Do not affect Pet Duty points.

Required point categories:

1. `pet`
2. `house`

Every point transaction must include a `point_category`.

Valid examples:

- Pet Duty chore completed → create `pet` point transaction.
- House Duty chore completed → create `house` point transaction.
- Pet Duty waiver deduction → create negative `pet` point transaction.
- Pet Duty voting penalty → create negative `pet` point transaction.
- House Duty voting penalty → create negative `house` point transaction.
- House Duty chore completed → create `house` point transaction.

Invalid examples:

- Using House Duty points to waive Litter Clean.
- Combining pet and house points to decide Poop Master.
- Combining pet and house points to calculate monthly rank.
- Storing one generic monthly score without category.

---

# 1. Pet Duty

Pet Duty chores:

| Chore | Points |
|---|---:|
| Poop Clean | 1 |
| Pee Clean | 1 |
| Litter Clean | 4 |
| Feeding the Cats | 2 |
| Litter Trash Disposal | 5 |
| Ad-Hoc Pet Work | User chooses 0–5, requires voting validation |

## Pet Duty Ad-Hoc Rule

When a user selects “Ad-Hoc Pet Work”:

1. User must enter a short description of what they did.
2. User must request points between 0 and 5.
3. Validate that requested points are an integer from 0 to 5.
4. Notify all Pet Duty members except the user who submitted the ad-hoc task.
5. If the ad-hoc task was completed by multiple participants, exclude all participants from voting to avoid self-approval.
6. Each eligible notified member can vote a score from 0 to 5.
7. The submitter cannot vote on their own request.
8. The ad-hoc chore should remain in `pending_vote` status until voting is complete.
9. Final awarded points should be:

   `final_points = Math.floor(average_of_votes)`

10. Once voting is complete, award the final points as Pet Duty points only.
11. If multiple users completed the ad-hoc chore together, final points should be divided equally between selected participants.
12. Store all awarded points with `point_category = pet`.

Default MVP rule:
- Require all eligible Pet Duty voters to vote before finalizing.

If people do not vote within the configured time:
- Send up to 2 poke/reminder notifications.
- If both reminders are ignored, apply a 1-point Pet Duty penalty to the non-voting user.
- Then calculate the final ad-hoc points using the votes that were submitted.
- The penalty must be recorded as a `vote_penalty` transaction with `point_category = pet`.

Configurable later:
- Allow majority voting.
- Allow auto-finalization after a time limit.
- Allow admin override.

---

# 2. House Duty

House Duty chores:

| Chore | Points |
|---|---:|
| Kitchen Clean-up | 6 |
| Floor Mopping | 3 |
| Brooming | 2 |
| Grocery Stock-up | 2 |
| Trash Disposal | 2 |
| Dishwasher - Filling | 3 |
| Dishwasher - Emptying | 3 |
| Ad-Hoc House Work | User chooses 0–5, requires voting validation |

## House Duty Ad-Hoc Rule

House Duty ad-hoc chores follow the same approval logic as Pet Duty ad-hoc chores:

1. User enters a description.
2. User chooses requested points from 0 to 5.
3. Notify all House Duty members except the submitter.
4. If the ad-hoc task was completed by multiple participants, exclude all participants from voting to avoid self-approval.
5. Eligible House Duty members vote between 0 and 5.
6. Final points = `Math.floor(average_of_votes)`.
7. Award final points once voting is complete.
8. If the chore was completed by a group, split points equally among selected participants.
9. Store all awarded points with `point_category = house`.

Default MVP rule:
- Require all eligible House Duty voters to vote before finalizing.

If people do not vote within the configured time:
- Send up to 2 poke/reminder notifications.
- If both reminders are ignored, apply a 1-point House Duty penalty to the non-voting user.
- Then calculate the final ad-hoc points using the votes that were submitted.
- The penalty must be recorded as a `vote_penalty` transaction with `point_category = house`.

---

# Team Chore Rule

Some chores can be completed by more than one person.

Examples:
- Kitchen Clean-up can be done by 2 or 3 people.
- Litter Trash Disposal can be done by 2 people.
- Ad-hoc work can be done by a group.

Implementation rules:

1. Every chore submission must allow selecting one or more participants.
2. By default, the logged-in user must be selected as a participant.
3. The logged-in user can optionally add other participants.
4. The logged-in user cannot remove themselves from the participant list during chore submission.
5. If one person completes the chore, they get full points.
6. If multiple people complete the chore, split points equally.
7. Store fractional points using numeric/decimal values.
8. Display points rounded to 2 decimal places.
9. Do not lose precision in the database.
10. The awarded point category must match the chore category.

Examples:

- Kitchen Clean-up = 6 House Duty points
- Completed by 3 people
- Each person receives 2 House Duty points

- Litter Trash Disposal = 5 Pet Duty points
- Completed by 2 people
- Each person receives 2.5 Pet Duty points

---

# Scheduled Pet Duty Logic

Litter Clean is a scheduled daily Pet Duty task.

Rules:

1. Litter Clean must be scheduled every day at 10:00 PM.
2. The duty rotates between Pet Duty members:
   - Zafeer
   - Arham
   - Lakshman
   - Adarsh
3. The rotation queue must be preserved.
4. The next person in line should be notified when it is their turn.
5. If the scheduled person has at least 10 banked Pet Duty points, they can be waived from the duty.
6. House Duty points must not count toward Pet Duty waivers.
7. If waived, deduct the Litter Clean chore value from their Pet Duty points only.
   - Litter Clean is worth 4 points, so deduct 4 Pet Duty points.
8. Then check the next person in the queue.
9. If the next person also has at least 10 Pet Duty points, waive them too and deduct 4 Pet Duty points.
10. Continue this pattern until a person with fewer than 10 Pet Duty points is found.
11. That person should be assigned and notified.
12. The queue order must not break.
13. If everyone has 10+ Pet Duty points, apply waiver deductions safely and assign the person with the lowest current Pet Duty points after deductions.

Important implementation rules:

- This logic must use Pet Duty points only.
- This logic must run in the backend, not only on the frontend.
- Avoid infinite loops.
- Track which users have already been checked in the current assignment cycle.
- Log every waiver event.
- Use database transactions or RPC functions where needed.
- Use idempotency so the same scheduled job does not assign duplicate duties.
- Store the queue pointer separately so the rotation can continue correctly.
- Waiver deductions must be stored as negative `point_transactions` with `point_category = pet` and `transaction_type = waiver_deduction`.

---

# Monthly Reset Logic

At the end of every month:

1. Calculate each user’s total Pet Duty points for the month.
2. Calculate each user’s total House Duty points for the month.
3. Declare the highest Pet Duty scorer as “Poop Master.”
4. Optionally declare the highest House Duty scorer as “House Champion.”
5. Save monthly Pet Duty results separately.
6. Save monthly House Duty results separately.
7. Reset monthly Pet Duty and House Duty points for the new month.
8. Keep historical chore logs and point transactions.
9. Show previous winners in a history page.

Pet Duty winner:
- Title: Poop Master
- Based only on Pet Duty points.

House Duty winner:
- Title: House Champion
- Based only on House Duty points.

Tie-breaker rule for Pet Duty:

If multiple users have the same highest Pet Duty score:

1. User with more completed Pet Duty chores wins.
2. If still tied, user with more Litter Clean completions wins.
3. If still tied, mark it as a shared Poop Master win.

Tie-breaker rule for House Duty:

If multiple users have the same highest House Duty score:

1. User with more completed House Duty chores wins.
2. If still tied, user with more Kitchen Clean-up completions wins.
3. If still tied, mark it as a shared House Champion win.

---

# Poke Feature

Each user should be able to poke another user for a specific chore.

Poke rules:

1. User selects another household member.
2. User selects a chore.
3. User can optionally add a short message.
4. The poked user receives a notification.
5. Store poke history.
6. A poke can have status:
   - pending
   - acknowledged
   - completed
   - ignored

Example:
“Zafeer poked Arham to do Trash Disposal.”

Anti-spam MVP rule:
- A user should not be able to poke the same person for the same chore more than once within 30 minutes.

Ad-hoc vote reminder rule:
- Vote reminders can reuse the poke/notification flow.
- If a user ignores 2 vote reminders, apply a 1-point penalty in the same point category as the ad-hoc chore.

---

# Required Screens

## 1. Login / Profile Select

Simple household login or profile selector.

For MVP, allow selecting from the 5 users:
- Zafeer
- Arham
- Lakshman
- Adarsh
- Jishnu

Later, this can be replaced with Supabase Auth.

MVP requirement:
- Store selected user locally using secure/local storage.
- Allow switching profile during development.

---

## 2. Home Dashboard

Show:
- Current user
- Current Pet Duty points
- Current House Duty points
- Current Pet Duty rank
- Current House Duty rank
- Today’s scheduled Pet Duty
- Pending Pet Duty votes count
- Pending House Duty votes count
- Active pokes count
- Quick buttons:
  - Add Pet Duty
  - Add House Duty
  - Poke Someone
  - View Pet Leaderboard
  - View House Leaderboard

Important:
- Do not show combined points as the main score.
- If an overall activity total is shown later, label it clearly as display-only.

---

## 3. Add Chore Screen

User should select:
- Duty type: Pet Duty or House Duty
- Chore
- Participants
- Optional note
- Submit button

Participant rule:
- By default, the logged-in user must be selected as responsible for the chore.
- User can add other participants.
- User cannot remove themselves.

For ad-hoc:
- Show description field.
- Show requested points input from 0 to 5.
- Submit for voting instead of directly awarding points.
- The ad-hoc vote category must match the selected duty type.

---

## 4. Pending Votes Screen

Show ad-hoc chore submissions waiting for approval.

Users should be able to:
- See duty type: Pet Duty or House Duty
- See description
- See requested points
- See who submitted it
- See participants
- Vote from 0 to 5
- Not vote on their own request
- Not vote on any request where they are a participant
- See whether they already voted
- See reminder/poke status if votes are overdue

Important:
- Pet Duty ad-hoc votes should only appear to eligible Pet Duty voters.
- House Duty ad-hoc votes should only appear to eligible House Duty voters.

---

## 5. Leaderboard Screen

The app must have separate leaderboards.

### Pet Duty Leaderboard

Show:
- User name
- Monthly Pet Duty points
- Number of Pet Duty chores completed
- Pet Duty ad-hoc points
- Pet Duty waiver deductions
- Pet Duty vote penalties
- Badges or fun titles

Highlight:
- Current #1 Pet Duty user
- Current projected Poop Master

### House Duty Leaderboard

Show:
- User name
- Monthly House Duty points
- Number of House Duty chores completed
- House Duty ad-hoc points
- House Duty vote penalties
- Badges or fun titles

Highlight:
- Current #1 House Duty user
- Current projected House Champion

Important:
- Do not sort users by combined pet + house points.
- Do not use House Duty points to determine Poop Master.
- Do not use Pet Duty points to determine House Champion.

---

## 6. User Stats Page

Each user profile should show separate Pet Duty and House Duty stats.

### Pet Duty Stats

- Monthly Pet Duty points
- All-time Pet Duty points
- Pet Duty chores completed this month
- Favorite/repeated Pet Duty chore
- Pet Duty ad-hoc points
- Pet Duty waivers used
- Pet Duty vote penalties
- Past Poop Master wins

### House Duty Stats

- Monthly House Duty points
- All-time House Duty points
- House Duty chores completed this month
- Favorite/repeated House Duty chore
- House Duty ad-hoc points
- House Duty vote penalties
- Past House Champion wins

### General Stats

- Pokes sent
- Pokes received
- Monthly history
- Chore history
- Correction history, if any

Important:
- Display Pet Duty and House Duty separately.
- Do not show a combined score as the main stat.
- If showing an overall activity total, label it clearly as display-only.

---

## 7. Scheduled Duty Screen

Show:
- Today’s Litter Clean assignee
- Current Pet Duty queue
- Pet Duty waiver status
- Next person in line
- History of scheduled duties
- Pet Duty waiver deductions

Important:
- This screen should only use Pet Duty points for waiver and queue logic.

---

## 8. Poke Screen

Allow users to:
- Select a member
- Select a chore
- Add optional message
- Send poke notification

Important:
- Pet Duty pokes should only target Pet Duty members.
- House Duty pokes should target House Duty members.

---

## 9. Monthly Winner Screen

At month-end, show separate category winners.

### Pet Duty Winner

Show:
- Winner name
- Pet Duty points
- “Poop Master of the Month” badge
- Optional reward note
- Confetti/fun animation
- Previous month comparison

### House Duty Winner

Show:
- Winner name
- House Duty points
- “House Champion of the Month” badge
- Optional reward note
- Confetti/fun animation
- Previous month comparison

Important:
- Poop Master must be based only on Pet Duty points.
- House Champion must be based only on House Duty points.

---

# Suggested Database Schema

Use Supabase Postgres.

Use Supabase MCP if available to inspect, validate, and apply schema changes during development. Still keep all migrations in the repository.

Create tables similar to the following.

---

## users

- id uuid primary key
- name text not null
- avatar_url text
- is_pet_duty_member boolean default false
- is_house_duty_member boolean default true
- is_admin boolean default false
- is_active boolean default true
- created_at timestamptz default now()

---

## chores

- id uuid primary key
- duty_type text check: pet | house
- name text not null
- points numeric(6,2) not null
- is_ad_hoc boolean default false
- is_scheduled boolean default false
- is_active boolean default true
- created_at timestamptz default now()

Important:
- `duty_type` determines the point category for this chore.
- Pet chores create Pet Duty point transactions.
- House chores create House Duty point transactions.

---

## chore_logs

- id uuid primary key
- chore_id uuid references chores(id)
- duty_type text check: pet | house
- submitted_by_user_id uuid references users(id)
- description text
- requested_points numeric(6,2)
- base_points numeric(6,2)
- final_points numeric(6,2)
- status text check: completed | pending_vote | rejected | cancelled | corrected
- created_at timestamptz default now()
- completed_at timestamptz
- corrected_at timestamptz
- correction_reason text

Important:
- Do not hard-delete chore logs.
- Mistaken logs should be marked `corrected` or `cancelled` and reversed using point transactions.

---

## chore_log_participants

- id uuid primary key
- chore_log_id uuid references chore_logs(id) on delete cascade
- user_id uuid references users(id)
- points_awarded numeric(6,2) not null default 0
- created_at timestamptz default now()

Constraint:
- unique(chore_log_id, user_id)

---

## ad_hoc_votes

- id uuid primary key
- chore_log_id uuid references chore_logs(id) on delete cascade
- voter_user_id uuid references users(id)
- vote_points integer check vote_points between 0 and 5
- created_at timestamptz default now()

Constraint:
- unique(chore_log_id, voter_user_id)

Important:
- Add backend validation to prevent the submitter from voting on their own ad-hoc chore.
- Add backend validation to prevent participants from voting on their own group ad-hoc chore.
- Eligible voters depend on the chore category.

---

## point_transactions

Use this as the source of truth for all points.

Every point transaction must belong to exactly one point category:

- pet
- house

Pet Duty and House Duty points must never be mixed.

Fields:

- id uuid primary key
- user_id uuid references users(id)
- chore_log_id uuid references chore_logs(id)
- scheduled_duty_id uuid references scheduled_duties(id)
- point_category text check: pet | house
- transaction_type text check: chore_award | waiver_deduction | vote_penalty | manual_adjustment | correction_reversal | monthly_reset
- points numeric(6,2) not null
- month integer not null
- year integer not null
- note text
- created_by_user_id uuid references users(id)
- created_at timestamptz default now()

Important rules:

- Pet Duty chore awards must use `point_category = pet`.
- House Duty chore awards must use `point_category = house`.
- Pet Duty waiver deductions must use `point_category = pet`.
- Pet Duty vote penalties must use `point_category = pet`.
- House Duty vote penalties must use `point_category = house`.
- Correction reversals must use the same `point_category` as the original transaction.
- Never calculate winner logic from combined points.

Why this table is important:
- It gives a full audit trail.
- It keeps Pet Duty and House Duty scoring separate.
- It makes monthly calculations easier.
- It avoids silently changing user scores without history.

---

## scheduled_duties

- id uuid primary key
- chore_id uuid references chores(id)
- scheduled_for_date date not null
- scheduled_time time not null
- assigned_user_id uuid references users(id)
- original_assigned_user_id uuid references users(id)
- status text check: pending | completed | waived | reassigned | missed
- created_at timestamptz default now()
- completed_at timestamptz

Constraint:
- unique(chore_id, scheduled_for_date)

Important:
- MVP scheduled duty is only for Pet Duty Litter Clean.
- Scheduled duty waiver logic must use Pet Duty points only.

---

## duty_rotation_state

Store the current queue pointer.

- id uuid primary key
- duty_type text check: pet | house
- chore_id uuid references chores(id)
- current_index integer not null default 0
- updated_at timestamptz default now()

For MVP:
- Only use this for Pet Duty Litter Clean.

---

## duty_waivers

- id uuid primary key
- scheduled_duty_id uuid references scheduled_duties(id)
- user_id uuid references users(id)
- point_category text check: pet | house
- points_deducted numeric(6,2) not null
- reason text
- created_at timestamptz default now()

Important:
- For Litter Clean, `point_category` must always be `pet`.

---

## pokes

- id uuid primary key
- from_user_id uuid references users(id)
- to_user_id uuid references users(id)
- chore_id uuid references chores(id)
- message text
- status text check: pending | acknowledged | completed | ignored
- created_at timestamptz default now()
- updated_at timestamptz default now()

---

## vote_reminders

Tracks reminders for pending ad-hoc votes.

- id uuid primary key
- chore_log_id uuid references chore_logs(id) on delete cascade
- voter_user_id uuid references users(id)
- reminder_count integer default 0
- last_reminded_at timestamptz
- penalty_applied boolean default false
- created_at timestamptz default now()
- updated_at timestamptz default now()

Important:
- After 2 ignored reminders, apply a 1-point penalty in the same category as the chore.

---

## monthly_category_scores

Stores monthly scores separately for Pet Duty and House Duty.

- id uuid primary key
- user_id uuid references users(id)
- point_category text check: pet | house
- month integer not null
- year integer not null
- total_points numeric(8,2) default 0
- ad_hoc_points numeric(8,2) default 0
- chores_completed integer default 0
- waivers_used integer default 0
- penalties_applied integer default 0
- created_at timestamptz default now()
- updated_at timestamptz default now()

Constraint:
- unique(user_id, point_category, month, year)

Important:
- One row per user per month per category.
- Pet Duty score and House Duty score must be stored separately.
- Do not use one generic `total_points` across both categories.

---

## monthly_winners

Stores monthly winners separately by category.

- id uuid primary key
- user_id uuid references users(id)
- point_category text check: pet | house
- title text not null
- month integer not null
- year integer not null
- winning_points numeric(8,2)
- is_shared_win boolean default false
- reward_note text
- created_at timestamptz default now()

Constraint:
- unique(user_id, point_category, month, year)

Examples:

- Pet Duty winner:
  - point_category = pet
  - title = Poop Master

- House Duty winner:
  - point_category = house
  - title = House Champion

---

## correction_audit_logs

Use this to preserve history for edits/deletions/corrections.

- id uuid primary key
- entity_type text not null
- entity_id uuid not null
- action text check: corrected | cancelled | reversed | admin_note
- reason text
- performed_by_user_id uuid references users(id)
- old_data jsonb
- new_data jsonb
- created_at timestamptz default now()

Important:
- If users/admins edit or delete mistaken chore logs later, preserve the original record here.
- Use point reversal transactions instead of deleting point history.

---

## notification_tokens

- id uuid primary key
- user_id uuid references users(id)
- platform text check: ios | android | web
- expo_push_token text not null
- is_active boolean default true
- created_at timestamptz default now()
- updated_at timestamptz default now()

Constraint:
- unique(user_id, expo_push_token)

---

## notification_events

Use this table to track notification attempts.

- id uuid primary key
- user_id uuid references users(id)
- event_type text not null
- title text not null
- body text not null
- data jsonb
- status text check: pending | sent | failed
- error_message text
- created_at timestamptz default now()
- sent_at timestamptz

---

# Backend Requirements

Use Supabase for:

1. Database
2. Auth/profile management
3. Row Level Security
4. Edge Functions
5. Scheduled functions/cron jobs if available
6. Realtime updates where useful

Required backend logic:

1. Submit normal chore
2. Submit ad-hoc chore
3. Vote on ad-hoc chore
4. Finalize ad-hoc chore after votes
5. Handle ignored vote reminders and category-specific penalties
6. Split points between participants
7. Insert categorized point transactions
8. Calculate Pet Duty leaderboard from `pet` point transactions only
9. Calculate House Duty leaderboard from `house` point transactions only
10. Run daily 10 PM Litter Clean duty assignment using Pet Duty points only
11. Handle recursive Pet Duty waiver logic
12. Send notifications
13. Run monthly reset and category-specific winner declaration
14. Store monthly winners by point category
15. Prevent duplicate submissions where possible
16. Keep all point-changing operations auditable
17. Support corrections without hard-deleting history

Important scoring rules:
- All point-changing backend logic must require a `point_category`.
- Pet Duty and House Duty leaderboards must be calculated separately.
- Poop Master must be calculated from Pet Duty points only.
- House Champion must be calculated from House Duty points only.
- Pet Duty waivers must only use Pet Duty points.
- House Duty points cannot be used for Pet Duty waivers.
- Penalties must apply only to the relevant point category.

Recommended architecture:
- Use frontend for UI only.
- Use Supabase RPC or Edge Functions for important point logic.
- Do not trust frontend calculations for final scoring.
- Frontend can preview point splits, but backend decides final values.
- Frontend can preview rankings, but backend/source-of-truth queries decide final rankings.

---

# Notification Requirements

Use Expo Push Notifications for MVP.

Send notifications for:

1. Scheduled Litter Clean duty
2. Duty reassignment after waiver
3. Ad-hoc chore vote request
4. Ad-hoc vote reminders
5. Ad-hoc vote penalty applied
6. Ad-hoc vote completed
7. User gets poked
8. Monthly Poop Master declaration
9. Monthly House Champion declaration, if implemented

Implement notification sending through Supabase Edge Functions.

Store each user’s push token in Supabase.

Notification reliability:
- Insert notification event into `notification_events`.
- Attempt to send notification.
- Mark as `sent` or `failed`.
- Do not crash core chore logic if notification sending fails.
- Failed notifications can be retried later.

---

# UI/UX Requirements

Design direction:

- Light theme only for MVP
- Clean but funky
- Fun, playful, not corporate
- Use cards, badges, rounded corners, simple icons
- Make chore submission extremely fast
- Avoid clutter
- Avoid generic AI-looking gradients
- Use tasteful fun elements:
  - badges
  - monthly crown
  - poop-master badge
  - house champion badge
  - subtle confetti
  - playful empty states

Suggested color direction:
- Warm off-white background
- Soft pastel accent colors
- High contrast text
- Fun icons but not childish

UX priority:
- Chore logging should take fewer than 10 seconds.
- Add Chore should be the easiest action in the app.
- Pet and House leaderboards should feel fun, not serious.
- Voting should be simple and fast.
- The UI should make it obvious that Pet Duty points and House Duty points are separate.

---

# Validation Rules

1. Ad-hoc points must be an integer between 0 and 5.
2. User cannot vote on their own ad-hoc task.
3. User cannot vote on a group ad-hoc task where they are a participant.
4. User cannot submit chore without participants.
5. Logged-in user is selected by default as a participant.
6. Logged-in user cannot remove themselves from participants.
7. Only Pet Duty members can be selected for Pet Duty tasks.
8. Only House Duty members can be selected for House Duty tasks.
9. Points must be split correctly when multiple participants are selected.
10. Scheduled Litter Clean must only rotate between Pet Duty members.
11. Monthly reset must preserve history.
12. Waiver logic must not create infinite loops.
13. Duplicate votes from the same user must not be allowed.
14. Duplicate scheduled duties for the same chore/date must not be allowed.
15. Notification failures must not corrupt point calculations.
16. Every point transaction must include `point_category`.
17. Pet Duty points and House Duty points must never be combined for scoring.
18. Pet Duty waivers can only use Pet Duty points.
19. House Duty points cannot be used to waive Pet Duty chores.
20. Poop Master must be calculated from Pet Duty points only.
21. House Champion must be calculated from House Duty points only, if implemented.
22. Pet penalties must only affect Pet Duty points.
23. House penalties must only affect House Duty points.
24. Corrections must preserve original logs and create reversing transactions instead of deleting history.

---

# Row Level Security Requirements

Add basic RLS policies.

For MVP profile-selection mode:
- Keep RLS simple but documented.
- Consider using a household-level shared access model.

For later Supabase Auth:
- Users can read household data.
- Users can create chore logs for themselves.
- Users cannot directly edit awarded points.
- Users cannot directly insert point transactions from frontend.
- Users cannot vote on their own ad-hoc chore.
- Users cannot vote on group ad-hoc chores where they are participants.
- Admin/service role functions handle final scoring, waivers, penalties, corrections, and monthly reset.

Important:
- Sensitive scoring operations should happen in Edge Functions or Postgres functions with controlled permissions.
- RLS must not allow frontend users to change `point_category`, final awarded points, or historical transactions directly.

---

# MVP Deliverables

Build the first working MVP with:

1. Expo app structure
2. Supabase schema SQL
3. Seed data for 5 users and all chores
4. Migration files
5. Profile selection screen
6. Home dashboard
7. Add chore screen
8. Separate Pet Duty leaderboard
9. Separate House Duty leaderboard
10. User stats screen with separate Pet and House stats
11. Ad-hoc voting flow
12. Vote reminder and ignored-vote penalty flow
13. Poke feature
14. Scheduled litter duty logic
15. Notification token registration
16. Supabase Edge Function for sending notifications
17. Categorized point transaction ledger
18. Monthly Poop Master logic based on Pet Duty points only
19. Monthly House Champion logic based on House Duty points only, if implemented
20. Clean README with setup steps
21. Basic test coverage

---

# Important Implementation Notes

Do not over-engineer the MVP.

Start with simple profile selection instead of full authentication.

Use clean TypeScript types.

Keep business logic reusable and testable.

Do not hardcode point calculations in multiple places.

Create helper functions for:
- splitting points
- validating ad-hoc votes
- calculating final ad-hoc score
- creating categorized point transactions
- calculating Pet Duty balance
- calculating House Duty balance
- calculating Pet Duty leaderboard
- calculating House Duty leaderboard
- rotating scheduled duty queue
- applying Pet Duty waiver logic
- applying category-specific vote penalties
- declaring Poop Master from Pet Duty points
- declaring House Champion from House Duty points
- creating correction reversal transactions
- sending notification events

Add basic tests for:
- point splitting
- ad-hoc vote finalization
- duplicate vote prevention
- Pet Duty point calculation
- House Duty point calculation
- separation between Pet Duty and House Duty points
- Pet Duty waiver uses only Pet Duty points
- House Duty points cannot waive Litter Clean
- Poop Master calculation uses only Pet Duty points
- House Champion calculation uses only House Duty points
- Pet vote penalties affect only Pet Duty points
- House vote penalties affect only House Duty points
- waiver recursion
- all-users-waived edge case
- monthly winner calculation
- tie-breaker logic
- logged-in user default participant rule
- correction reversal preserves original logs

---

# Open Questions To Leave Configurable

Make these easy to change later:

1. How many votes are required before finalizing ad-hoc points?
2. What happens if people do not vote within a certain time?
   - Poke/remind 2 times.
   - If both reminders are ignored, apply a 2-point penalty in the same point category as the ad-hoc chore.
   - Then calculate the final points from the votes that were received.
3. Should monthly points and banked waiver points be the same value or separate balances?
   - Same, but only within the same category.
   - Pet Duty monthly points and Pet Duty banked waiver points are the same for MVP.
   - House Duty points are separate and cannot be used for Pet Duty waivers.
4. Should waived duty deduct the chore point value or a fixed 10 points?
   - Chore point value.
5. Should rewards be manually entered after the month ends?
   - Just declare the winner. Rewards will be decided among the roommates outside the app.
6. Should pets have names and individual feeding/litter logs?
   - Not required.
7. Should chores support proof images later?
   - Yes, but in later versions.
8. Should there be an admin role?
   - Yes.
9. Should users be able to dispute chore submissions?
   - Yes, in later iterations/updates.
10. Should users be able to edit/delete mistaken chore logs?
   - Yes, but all logs must be preserved.
   - Use correction/cancel status and reversal transactions instead of hard delete.

For now, implement reasonable defaults:
- Require all eligible voters for ad-hoc approval respective to the category.
- If it is Pet Duty, all eligible Pet Duty members must vote, excluding submitter/participants.
- If it is House Duty, all eligible House Duty members must vote, excluding submitter/participants.
- Waiver threshold is 10 Pet Duty points.
- Waiver deduction equals the chore’s point value.
- Monthly Pet Duty points and banked Pet Duty waiver points are the same for MVP.
- Monthly House Duty points are separate and cannot be used for Pet Duty waivers.
- Pet Duty and House Duty scores reset separately each month.
- Rewards are stored as optional notes.
- Logged-in user is always included as a chore participant.
- Use categorized point transactions as the source of truth.
