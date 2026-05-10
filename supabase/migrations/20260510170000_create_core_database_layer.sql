-- Core POOP-MASTER database layer.
-- Pet Duty and House Duty points are intentionally modeled as separate
-- point categories. Do not calculate rankings, waivers, penalties, or
-- winners from combined pet + house totals.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  avatar_url text,
  is_pet_duty_member boolean not null default false,
  is_house_duty_member boolean not null default true,
  is_admin boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint users_name_not_blank check (length(btrim(name)) > 0),
  constraint users_name_unique unique (name)
);

comment on table public.users is
  'Household profiles for MVP profile selection. Supabase Auth can be linked later.';

create table public.chores (
  id uuid primary key default gen_random_uuid(),
  duty_type text not null,
  name text not null,
  points numeric(6,2) not null,
  is_ad_hoc boolean not null default false,
  is_scheduled boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint chores_duty_type_check check (duty_type in ('pet', 'house')),
  constraint chores_name_not_blank check (length(btrim(name)) > 0),
  constraint chores_points_non_negative check (points >= 0),
  constraint chores_ad_hoc_points_zero check (
    (is_ad_hoc and points = 0)
    or (not is_ad_hoc and points > 0)
  ),
  constraint chores_unique_name_per_category unique (duty_type, name)
);

comment on table public.chores is
  'Configured pet and house chores. duty_type determines the point category for awards.';

create table public.chore_logs (
  id uuid primary key default gen_random_uuid(),
  chore_id uuid not null references public.chores(id),
  duty_type text not null,
  submitted_by_user_id uuid not null references public.users(id),
  description text,
  requested_points numeric(6,2),
  base_points numeric(6,2),
  final_points numeric(6,2),
  status text not null default 'completed',
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  corrected_at timestamptz,
  correction_reason text,
  constraint chore_logs_duty_type_check check (duty_type in ('pet', 'house')),
  constraint chore_logs_status_check check (
    status in ('completed', 'pending_vote', 'rejected', 'cancelled', 'corrected')
  ),
  constraint chore_logs_requested_points_range check (
    requested_points is null
    or (
      requested_points >= 0
      and requested_points <= 5
      and requested_points = trunc(requested_points)
    )
  ),
  constraint chore_logs_base_points_non_negative check (
    base_points is null or base_points >= 0
  ),
  constraint chore_logs_final_points_non_negative check (
    final_points is null or final_points >= 0
  ),
  constraint chore_logs_correction_reason_required check (
    status <> 'corrected'
    or length(btrim(coalesce(correction_reason, ''))) > 0
  )
);

comment on table public.chore_logs is
  'Audit-preserving chore submissions. Incorrect logs should be corrected/cancelled, not hard-deleted.';

create table public.chore_log_participants (
  id uuid primary key default gen_random_uuid(),
  chore_log_id uuid not null references public.chore_logs(id) on delete cascade,
  user_id uuid not null references public.users(id),
  points_awarded numeric(6,2) not null default 0,
  created_at timestamptz not null default now(),
  constraint chore_log_participants_points_non_negative check (points_awarded >= 0),
  constraint chore_log_participants_unique_user unique (chore_log_id, user_id)
);

comment on table public.chore_log_participants is
  'Participants on a chore log. Group chores split points across these rows.';

create table public.ad_hoc_votes (
  id uuid primary key default gen_random_uuid(),
  chore_log_id uuid not null references public.chore_logs(id) on delete cascade,
  voter_user_id uuid not null references public.users(id),
  vote_points integer not null,
  created_at timestamptz not null default now(),
  constraint ad_hoc_votes_points_range check (vote_points between 0 and 5),
  constraint ad_hoc_votes_unique_voter unique (chore_log_id, voter_user_id)
);

comment on table public.ad_hoc_votes is
  'Votes for pending ad-hoc chores. Voters cannot be the submitter or any participant.';

create table public.scheduled_duties (
  id uuid primary key default gen_random_uuid(),
  chore_id uuid not null references public.chores(id),
  scheduled_for_date date not null,
  scheduled_time time not null default time '22:00',
  assigned_user_id uuid references public.users(id),
  original_assigned_user_id uuid references public.users(id),
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint scheduled_duties_status_check check (
    status in ('pending', 'completed', 'waived', 'reassigned', 'missed')
  ),
  constraint scheduled_duties_unique_chore_date unique (chore_id, scheduled_for_date)
);

comment on table public.scheduled_duties is
  'Scheduled duties. MVP uses this for daily 10 PM Pet Duty Litter Clean only.';

create table public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  chore_log_id uuid references public.chore_logs(id),
  scheduled_duty_id uuid references public.scheduled_duties(id),
  point_category text not null,
  transaction_type text not null,
  points numeric(6,2) not null,
  month integer not null default (extract(month from now())::integer),
  year integer not null default (extract(year from now())::integer),
  note text,
  created_by_user_id uuid references public.users(id),
  created_at timestamptz not null default now(),
  constraint point_transactions_category_check check (point_category in ('pet', 'house')),
  constraint point_transactions_type_check check (
    transaction_type in (
      'chore_award',
      'waiver_deduction',
      'vote_penalty',
      'manual_adjustment',
      'correction_reversal',
      'monthly_reset'
    )
  ),
  constraint point_transactions_month_check check (month between 1 and 12),
  constraint point_transactions_year_check check (year between 2000 and 2100),
  constraint point_transactions_award_positive check (
    transaction_type <> 'chore_award' or points > 0
  ),
  constraint point_transactions_deductions_non_positive check (
    transaction_type not in ('waiver_deduction', 'vote_penalty', 'correction_reversal')
    or points <= 0
  ),
  constraint point_transactions_waivers_pet_only check (
    transaction_type <> 'waiver_deduction' or point_category = 'pet'
  )
);

comment on table public.point_transactions is
  'Source of truth for all points. Every row has exactly one point_category: pet or house.';

create table public.duty_rotation_state (
  id uuid primary key default gen_random_uuid(),
  duty_type text not null,
  chore_id uuid not null references public.chores(id),
  current_index integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint duty_rotation_state_duty_type_check check (duty_type in ('pet', 'house')),
  constraint duty_rotation_state_current_index_non_negative check (current_index >= 0),
  constraint duty_rotation_state_unique_chore unique (duty_type, chore_id)
);

comment on table public.duty_rotation_state is
  'Queue pointer for scheduled duty rotation. MVP uses Pet Duty Litter Clean only.';

create trigger set_duty_rotation_state_updated_at
before update on public.duty_rotation_state
for each row execute function public.set_updated_at();

create table public.duty_waivers (
  id uuid primary key default gen_random_uuid(),
  scheduled_duty_id uuid not null references public.scheduled_duties(id),
  user_id uuid not null references public.users(id),
  point_category text not null,
  points_deducted numeric(6,2) not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint duty_waivers_category_check check (point_category in ('pet', 'house')),
  constraint duty_waivers_pet_only check (point_category = 'pet'),
  constraint duty_waivers_points_deducted_positive check (points_deducted > 0),
  constraint duty_waivers_unique_user_per_duty unique (scheduled_duty_id, user_id)
);

comment on table public.duty_waivers is
  'Waiver audit log. Litter Clean waivers must deduct Pet Duty points only.';

create table public.pokes (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references public.users(id),
  to_user_id uuid not null references public.users(id),
  chore_id uuid not null references public.chores(id),
  message text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pokes_status_check check (status in ('pending', 'acknowledged', 'completed', 'ignored')),
  constraint pokes_no_self_poke check (from_user_id <> to_user_id),
  constraint pokes_message_not_blank check (message is null or length(btrim(message)) > 0)
);

comment on table public.pokes is
  'Poke history. Anti-spam timing is enforced by backend logic and assisted by indexes.';

create trigger set_pokes_updated_at
before update on public.pokes
for each row execute function public.set_updated_at();

create table public.monthly_category_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  point_category text not null,
  month integer not null,
  year integer not null,
  total_points numeric(8,2) not null default 0,
  ad_hoc_points numeric(8,2) not null default 0,
  chores_completed integer not null default 0,
  waivers_used integer not null default 0,
  penalties_applied integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint monthly_category_scores_category_check check (point_category in ('pet', 'house')),
  constraint monthly_category_scores_month_check check (month between 1 and 12),
  constraint monthly_category_scores_year_check check (year between 2000 and 2100),
  constraint monthly_category_scores_counts_non_negative check (
    chores_completed >= 0 and waivers_used >= 0 and penalties_applied >= 0
  ),
  constraint monthly_category_scores_unique_user_category_month unique (
    user_id,
    point_category,
    month,
    year
  )
);

comment on table public.monthly_category_scores is
  'Monthly score snapshots separated by point_category. Never stores combined pet + house score.';

create trigger set_monthly_category_scores_updated_at
before update on public.monthly_category_scores
for each row execute function public.set_updated_at();

create table public.monthly_winners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  point_category text not null,
  title text not null,
  month integer not null,
  year integer not null,
  winning_points numeric(8,2),
  is_shared_win boolean not null default false,
  reward_note text,
  created_at timestamptz not null default now(),
  constraint monthly_winners_category_check check (point_category in ('pet', 'house')),
  constraint monthly_winners_title_matches_category check (
    (point_category = 'pet' and title = 'Poop Master')
    or (point_category = 'house' and title = 'House Champion')
  ),
  constraint monthly_winners_month_check check (month between 1 and 12),
  constraint monthly_winners_year_check check (year between 2000 and 2100),
  constraint monthly_winners_points_non_negative check (
    winning_points is null or winning_points >= 0
  ),
  constraint monthly_winners_unique_user_category_month unique (
    user_id,
    point_category,
    month,
    year
  )
);

comment on table public.monthly_winners is
  'Monthly winners by category. Poop Master is pet-only; House Champion is house-only.';

create table public.notification_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  platform text not null,
  expo_push_token text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_tokens_platform_check check (platform in ('ios', 'android', 'web')),
  constraint notification_tokens_token_not_blank check (length(btrim(expo_push_token)) > 0),
  constraint notification_tokens_unique_user_token unique (user_id, expo_push_token)
);

comment on table public.notification_tokens is
  'Expo push tokens for notification delivery.';

create trigger set_notification_tokens_updated_at
before update on public.notification_tokens
for each row execute function public.set_updated_at();

create table public.notification_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  event_type text not null,
  title text not null,
  body text not null,
  data jsonb,
  status text not null default 'pending',
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint notification_events_event_type_not_blank check (length(btrim(event_type)) > 0),
  constraint notification_events_title_not_blank check (length(btrim(title)) > 0),
  constraint notification_events_body_not_blank check (length(btrim(body)) > 0),
  constraint notification_events_status_check check (status in ('pending', 'sent', 'failed')),
  constraint notification_events_sent_at_required check (
    (status = 'sent' and sent_at is not null)
    or (status <> 'sent')
  )
);

comment on table public.notification_events is
  'Notification attempt log. Notification failures must not corrupt point calculations.';

create index chores_duty_type_idx on public.chores (duty_type) where is_active;
create index chore_logs_chore_id_idx on public.chore_logs (chore_id);
create index chore_logs_submitted_by_idx on public.chore_logs (submitted_by_user_id);
create index chore_logs_duty_status_idx on public.chore_logs (duty_type, status);
create index chore_log_participants_user_idx on public.chore_log_participants (user_id);
create index ad_hoc_votes_voter_idx on public.ad_hoc_votes (voter_user_id);
create index point_transactions_user_category_month_idx
  on public.point_transactions (user_id, point_category, year, month);
create index point_transactions_category_month_idx
  on public.point_transactions (point_category, year, month);
create index scheduled_duties_date_idx on public.scheduled_duties (scheduled_for_date);
create index duty_waivers_user_idx on public.duty_waivers (user_id);
create index pokes_to_user_status_idx on public.pokes (to_user_id, status);
create index pokes_recent_antispam_idx on public.pokes (from_user_id, to_user_id, chore_id, created_at desc);
create index notification_events_status_idx on public.notification_events (status, created_at);

create or replace function public.validate_chore_log()
returns trigger
language plpgsql
as $$
declare
  chore_record public.chores%rowtype;
  submitter_record public.users%rowtype;
begin
  select * into chore_record from public.chores where id = new.chore_id;
  if not found then
    raise exception 'chore % does not exist', new.chore_id;
  end if;

  select * into submitter_record from public.users where id = new.submitted_by_user_id;
  if not found or not submitter_record.is_active then
    raise exception 'submitted_by_user_id must reference an active user';
  end if;

  if new.duty_type <> chore_record.duty_type then
    raise exception 'chore_logs.duty_type must match chores.duty_type';
  end if;

  if new.duty_type = 'pet' and not submitter_record.is_pet_duty_member then
    raise exception 'submitter is not a Pet Duty member';
  end if;

  if new.duty_type = 'house' and not submitter_record.is_house_duty_member then
    raise exception 'submitter is not a House Duty member';
  end if;

  if chore_record.is_ad_hoc then
    if new.requested_points is null then
      raise exception 'ad-hoc chore logs require requested_points';
    end if;

    if length(btrim(coalesce(new.description, ''))) = 0 then
      raise exception 'ad-hoc chore logs require a description';
    end if;
  end if;

  if not chore_record.is_ad_hoc and new.requested_points is not null then
    raise exception 'normal chore logs must not set requested_points';
  end if;

  return new;
end;
$$;

create trigger validate_chore_log_before_write
before insert or update on public.chore_logs
for each row execute function public.validate_chore_log();

create or replace function public.validate_chore_log_participant()
returns trigger
language plpgsql
as $$
declare
  log_duty_type text;
  participant_record public.users%rowtype;
begin
  select duty_type into log_duty_type
  from public.chore_logs
  where id = new.chore_log_id;

  if not found then
    raise exception 'chore_log % does not exist', new.chore_log_id;
  end if;

  select * into participant_record from public.users where id = new.user_id;
  if not found or not participant_record.is_active then
    raise exception 'participant must be an active user';
  end if;

  if log_duty_type = 'pet' and not participant_record.is_pet_duty_member then
    raise exception 'participant is not a Pet Duty member';
  end if;

  if log_duty_type = 'house' and not participant_record.is_house_duty_member then
    raise exception 'participant is not a House Duty member';
  end if;

  return new;
end;
$$;

create trigger validate_chore_log_participant_before_write
before insert or update on public.chore_log_participants
for each row execute function public.validate_chore_log_participant();

create or replace function public.validate_ad_hoc_vote()
returns trigger
language plpgsql
as $$
declare
  log_record public.chore_logs%rowtype;
  chore_is_ad_hoc boolean;
  voter_record public.users%rowtype;
begin
  select * into log_record
  from public.chore_logs
  where id = new.chore_log_id;

  if not found then
    raise exception 'chore_log % does not exist', new.chore_log_id;
  end if;

  select is_ad_hoc into chore_is_ad_hoc
  from public.chores
  where id = log_record.chore_id;

  if not chore_is_ad_hoc or log_record.status <> 'pending_vote' then
    raise exception 'votes are only allowed for pending ad-hoc chore logs';
  end if;

  if new.voter_user_id = log_record.submitted_by_user_id then
    raise exception 'submitter cannot vote on their own ad-hoc chore';
  end if;

  if exists (
    select 1
    from public.chore_log_participants clp
    where clp.chore_log_id = new.chore_log_id
      and clp.user_id = new.voter_user_id
  ) then
    raise exception 'participants cannot vote on their own group ad-hoc chore';
  end if;

  select * into voter_record from public.users where id = new.voter_user_id;
  if not found or not voter_record.is_active then
    raise exception 'voter must be an active user';
  end if;

  if log_record.duty_type = 'pet' and not voter_record.is_pet_duty_member then
    raise exception 'Pet Duty ad-hoc votes require Pet Duty voters';
  end if;

  if log_record.duty_type = 'house' and not voter_record.is_house_duty_member then
    raise exception 'House Duty ad-hoc votes require House Duty voters';
  end if;

  return new;
end;
$$;

create trigger validate_ad_hoc_vote_before_write
before insert or update on public.ad_hoc_votes
for each row execute function public.validate_ad_hoc_vote();

create or replace function public.validate_scheduled_duty()
returns trigger
language plpgsql
as $$
declare
  chore_record public.chores%rowtype;
  assigned_record public.users%rowtype;
  original_record public.users%rowtype;
begin
  select * into chore_record from public.chores where id = new.chore_id;
  if not found then
    raise exception 'scheduled chore % does not exist', new.chore_id;
  end if;

  if chore_record.duty_type <> 'pet' or not chore_record.is_scheduled then
    raise exception 'MVP scheduled duties are limited to scheduled Pet Duty chores';
  end if;

  if new.assigned_user_id is not null then
    select * into assigned_record from public.users where id = new.assigned_user_id;
    if not found or not assigned_record.is_pet_duty_member or not assigned_record.is_active then
      raise exception 'assigned_user_id must be an active Pet Duty member';
    end if;
  end if;

  if new.original_assigned_user_id is not null then
    select * into original_record from public.users where id = new.original_assigned_user_id;
    if not found or not original_record.is_pet_duty_member or not original_record.is_active then
      raise exception 'original_assigned_user_id must be an active Pet Duty member';
    end if;
  end if;

  return new;
end;
$$;

create trigger validate_scheduled_duty_before_write
before insert or update on public.scheduled_duties
for each row execute function public.validate_scheduled_duty();

create or replace function public.validate_point_transaction()
returns trigger
language plpgsql
as $$
declare
  log_duty_type text;
  target_user public.users%rowtype;
  creator_user public.users%rowtype;
begin
  select * into target_user from public.users where id = new.user_id;
  if not found or not target_user.is_active then
    raise exception 'point transaction user must be active';
  end if;

  if new.point_category = 'pet' and not target_user.is_pet_duty_member then
    raise exception 'Pet Duty point transactions require a Pet Duty member';
  end if;

  if new.point_category = 'house' and not target_user.is_house_duty_member then
    raise exception 'House Duty point transactions require a House Duty member';
  end if;

  if new.created_by_user_id is not null then
    select * into creator_user from public.users where id = new.created_by_user_id;
    if not found or not creator_user.is_active then
      raise exception 'created_by_user_id must reference an active user';
    end if;
  end if;

  if new.chore_log_id is not null then
    select duty_type into log_duty_type
    from public.chore_logs
    where id = new.chore_log_id;

    if not found then
      raise exception 'chore_log % does not exist', new.chore_log_id;
    end if;

    if new.point_category <> log_duty_type then
      raise exception 'point_category must match chore log duty_type';
    end if;
  end if;

  return new;
end;
$$;

create trigger validate_point_transaction_before_write
before insert or update on public.point_transactions
for each row execute function public.validate_point_transaction();

create or replace function public.validate_duty_rotation_state()
returns trigger
language plpgsql
as $$
declare
  chore_record public.chores%rowtype;
begin
  select * into chore_record from public.chores where id = new.chore_id;
  if not found then
    raise exception 'rotation chore % does not exist', new.chore_id;
  end if;

  if new.duty_type <> chore_record.duty_type then
    raise exception 'rotation duty_type must match chore duty_type';
  end if;

  if new.duty_type <> 'pet' or not chore_record.is_scheduled then
    raise exception 'MVP rotation state is limited to scheduled Pet Duty chores';
  end if;

  return new;
end;
$$;

create trigger validate_duty_rotation_state_before_write
before insert or update on public.duty_rotation_state
for each row execute function public.validate_duty_rotation_state();

create or replace function public.validate_duty_waiver()
returns trigger
language plpgsql
as $$
declare
  duty_record public.scheduled_duties%rowtype;
  waiver_user public.users%rowtype;
begin
  select * into duty_record from public.scheduled_duties where id = new.scheduled_duty_id;
  if not found then
    raise exception 'scheduled duty % does not exist', new.scheduled_duty_id;
  end if;

  select * into waiver_user from public.users where id = new.user_id;
  if not found or not waiver_user.is_pet_duty_member or not waiver_user.is_active then
    raise exception 'Pet Duty waiver user must be an active Pet Duty member';
  end if;

  if new.point_category <> 'pet' then
    raise exception 'Litter Clean waivers must use Pet Duty points only';
  end if;

  return new;
end;
$$;

create trigger validate_duty_waiver_before_write
before insert or update on public.duty_waivers
for each row execute function public.validate_duty_waiver();

create or replace function public.validate_poke()
returns trigger
language plpgsql
as $$
declare
  chore_record public.chores%rowtype;
  from_user public.users%rowtype;
  to_user public.users%rowtype;
begin
  select * into chore_record from public.chores where id = new.chore_id;
  if not found then
    raise exception 'poke chore % does not exist', new.chore_id;
  end if;

  select * into from_user from public.users where id = new.from_user_id;
  if not found then
    raise exception 'from_user_id must reference an active user';
  end if;

  select * into to_user from public.users where id = new.to_user_id;
  if not found then
    raise exception 'to_user_id must reference an active user';
  end if;

  if not from_user.is_active or not to_user.is_active then
    raise exception 'pokes require active users';
  end if;

  if chore_record.duty_type = 'pet'
    and (not from_user.is_pet_duty_member or not to_user.is_pet_duty_member) then
    raise exception 'Pet Duty pokes require Pet Duty members';
  end if;

  if chore_record.duty_type = 'house'
    and (not from_user.is_house_duty_member or not to_user.is_house_duty_member) then
    raise exception 'House Duty pokes require House Duty members';
  end if;

  return new;
end;
$$;

create trigger validate_poke_before_write
before insert or update on public.pokes
for each row execute function public.validate_poke();

-- MVP profile-selection mode does not have real per-user authentication yet.
-- RLS is enabled so policies are explicit. The frontend can read household
-- reference data and create user-facing records, while scoring/source-of-truth
-- tables are intended to be written by service-role Edge Functions or RPCs.

alter table public.users enable row level security;
alter table public.chores enable row level security;
alter table public.chore_logs enable row level security;
alter table public.chore_log_participants enable row level security;
alter table public.ad_hoc_votes enable row level security;
alter table public.scheduled_duties enable row level security;
alter table public.point_transactions enable row level security;
alter table public.duty_rotation_state enable row level security;
alter table public.duty_waivers enable row level security;
alter table public.pokes enable row level security;
alter table public.monthly_category_scores enable row level security;
alter table public.monthly_winners enable row level security;
alter table public.notification_tokens enable row level security;
alter table public.notification_events enable row level security;

create policy "read household users"
on public.users for select
to anon, authenticated
using (is_active = true);

create policy "read active chores"
on public.chores for select
to anon, authenticated
using (is_active = true);

create policy "read chore logs"
on public.chore_logs for select
to anon, authenticated
using (true);

create policy "insert chore logs"
on public.chore_logs for insert
to anon, authenticated
with check (true);

create policy "read chore log participants"
on public.chore_log_participants for select
to anon, authenticated
using (true);

create policy "insert chore log participants"
on public.chore_log_participants for insert
to anon, authenticated
with check (true);

create policy "read ad hoc votes"
on public.ad_hoc_votes for select
to anon, authenticated
using (true);

create policy "insert ad hoc votes"
on public.ad_hoc_votes for insert
to anon, authenticated
with check (true);

create policy "read scheduled duties"
on public.scheduled_duties for select
to anon, authenticated
using (true);

create policy "read point transactions"
on public.point_transactions for select
to anon, authenticated
using (true);

create policy "read duty rotation state"
on public.duty_rotation_state for select
to anon, authenticated
using (true);

create policy "read duty waivers"
on public.duty_waivers for select
to anon, authenticated
using (true);

create policy "read pokes"
on public.pokes for select
to anon, authenticated
using (true);

create policy "insert pokes"
on public.pokes for insert
to anon, authenticated
with check (true);

create policy "update pokes"
on public.pokes for update
to anon, authenticated
using (true)
with check (true);

create policy "read monthly category scores"
on public.monthly_category_scores for select
to anon, authenticated
using (true);

create policy "read monthly winners"
on public.monthly_winners for select
to anon, authenticated
using (true);

create policy "read notification tokens"
on public.notification_tokens for select
to anon, authenticated
using (true);

create policy "insert notification tokens"
on public.notification_tokens for insert
to anon, authenticated
with check (true);

create policy "update notification tokens"
on public.notification_tokens for update
to anon, authenticated
using (true)
with check (true);

create policy "read notification events"
on public.notification_events for select
to anon, authenticated
using (true);
