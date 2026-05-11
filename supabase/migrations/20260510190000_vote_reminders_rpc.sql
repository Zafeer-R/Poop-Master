-- Vote reminder and ignored-vote penalty flow.
-- Reminders and penalties inherit the pending ad-hoc chore's point category.

create table if not exists public.vote_reminders (
  id uuid primary key default gen_random_uuid(),
  chore_log_id uuid not null references public.chore_logs(id) on delete cascade,
  voter_user_id uuid not null references public.users(id),
  reminder_count integer not null default 0,
  last_reminded_at timestamptz,
  penalty_applied boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vote_reminders_count_check check (reminder_count between 0 and 2),
  constraint vote_reminders_unique_voter unique (chore_log_id, voter_user_id)
);

comment on table public.vote_reminders is
  'Tracks reminder attempts for eligible ad-hoc voters. After 2 ignored reminders, penalties are category-specific.';

create trigger set_vote_reminders_updated_at
before update on public.vote_reminders
for each row execute function public.set_updated_at();

create index if not exists vote_reminders_voter_idx on public.vote_reminders (voter_user_id);
create index if not exists vote_reminders_log_idx on public.vote_reminders (chore_log_id);

alter table public.vote_reminders enable row level security;

create policy "read vote reminders"
on public.vote_reminders for select
to anon, authenticated
using (true);

create or replace function public.finalize_ad_hoc_chore_from_votes(
  p_chore_log_id uuid,
  p_created_by_user_id uuid default null
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  log_record public.chore_logs%rowtype;
  participant_count integer;
  awarded_points numeric(6,2);
  points_per_participant numeric(6,2);
  participant_id uuid;
begin
  select *
  into log_record
  from public.chore_logs
  where id = p_chore_log_id
  for update;

  if not found then
    raise exception 'chore log % does not exist', p_chore_log_id;
  end if;

  if log_record.status <> 'pending_vote' then
    return coalesce(log_record.final_points, 0);
  end if;

  select count(*)
  into participant_count
  from public.chore_log_participants
  where chore_log_participants.chore_log_id = p_chore_log_id;

  if participant_count = 0 then
    raise exception 'ad-hoc chore must have at least one participant';
  end if;

  select floor(coalesce(avg(vote_points), 0))::numeric(6,2)
  into awarded_points
  from public.ad_hoc_votes
  where ad_hoc_votes.chore_log_id = p_chore_log_id;

  points_per_participant := round((awarded_points / participant_count)::numeric, 2);

  update public.chore_logs
  set final_points = awarded_points,
      status = 'completed',
      completed_at = now()
  where id = p_chore_log_id;

  update public.chore_log_participants
  set points_awarded = points_per_participant
  where chore_log_participants.chore_log_id = p_chore_log_id;

  if awarded_points > 0 then
    for participant_id in
      select user_id
      from public.chore_log_participants
      where chore_log_participants.chore_log_id = p_chore_log_id
    loop
      insert into public.point_transactions (
        user_id,
        chore_log_id,
        point_category,
        transaction_type,
        points,
        month,
        year,
        note,
        created_by_user_id
      ) values (
        participant_id,
        p_chore_log_id,
        log_record.duty_type,
        'chore_award',
        points_per_participant,
        extract(month from now())::integer,
        extract(year from now())::integer,
        'Ad-hoc chore finalized after reminders',
        p_created_by_user_id
      );
    end loop;
  end if;

  insert into public.notification_events (
    user_id,
    event_type,
    title,
    body,
    data
  )
  select
    clp.user_id,
    'ad_hoc_vote_completed',
    'Ad-hoc vote completed',
    'Your ad-hoc ' || log_record.duty_type || ' chore was awarded ' || awarded_points || ' point(s).',
    jsonb_build_object(
      'chore_log_id', p_chore_log_id,
      'point_category', log_record.duty_type,
      'final_points', awarded_points
    )
  from public.chore_log_participants clp
  where clp.chore_log_id = p_chore_log_id;

  return awarded_points;
end;
$$;

comment on function public.finalize_ad_hoc_chore_from_votes(uuid, uuid) is
  'Finalizes a pending ad-hoc chore from current votes. Used by voting and reminder penalty flows.';

create or replace function public.process_ad_hoc_vote_reminders(
  p_chore_log_id uuid default null
)
returns table (
  chore_log_id uuid,
  voter_user_id uuid,
  action_taken text,
  reminder_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  pending_log record;
  eligible_voter record;
  reminder_record public.vote_reminders%rowtype;
  non_voting_count integer;
  unresolved_count integer;
begin
  for pending_log in
    select cl.id, cl.duty_type, cl.submitted_by_user_id
    from public.chore_logs cl
    join public.chores c on c.id = cl.chore_id
    where cl.status = 'pending_vote'
      and c.is_ad_hoc = true
      and (p_chore_log_id is null or cl.id = p_chore_log_id)
  loop
    for eligible_voter in
      select u.id, u.name
      from public.users u
      where u.is_active = true
        and case
          when pending_log.duty_type = 'pet' then u.is_pet_duty_member
          else u.is_house_duty_member
        end
        and u.id <> pending_log.submitted_by_user_id
        and not exists (
          select 1
          from public.chore_log_participants clp
          where clp.chore_log_id = pending_log.id
            and clp.user_id = u.id
        )
        and not exists (
          select 1
          from public.ad_hoc_votes ahv
          where ahv.chore_log_id = pending_log.id
            and ahv.voter_user_id = u.id
        )
    loop
      insert into public.vote_reminders (
        chore_log_id,
        voter_user_id
      ) values (
        pending_log.id,
        eligible_voter.id
      )
      on conflict (chore_log_id, voter_user_id) do nothing;

      select *
      into reminder_record
      from public.vote_reminders
      where vote_reminders.chore_log_id = pending_log.id
        and vote_reminders.voter_user_id = eligible_voter.id
      for update;

      if reminder_record.penalty_applied then
        return query select pending_log.id, eligible_voter.id, 'already_penalized', reminder_record.reminder_count;
      elsif reminder_record.reminder_count < 2 then
        update public.vote_reminders
        set reminder_count = reminder_count + 1,
            last_reminded_at = now()
        where id = reminder_record.id
        returning * into reminder_record;

        insert into public.notification_events (
          user_id,
          event_type,
          title,
          body,
          data
        ) values (
          eligible_voter.id,
          'ad_hoc_vote_reminder',
          'Vote reminder',
          'You still need to vote on an ad-hoc ' || pending_log.duty_type || ' chore.',
          jsonb_build_object(
            'chore_log_id', pending_log.id,
            'point_category', pending_log.duty_type,
            'reminder_count', reminder_record.reminder_count
          )
        );

        return query select pending_log.id, eligible_voter.id, 'reminder_sent', reminder_record.reminder_count;
      else
        insert into public.point_transactions (
          user_id,
          chore_log_id,
          point_category,
          transaction_type,
          points,
          month,
          year,
          note
        ) values (
          eligible_voter.id,
          pending_log.id,
          pending_log.duty_type,
          'vote_penalty',
          -1,
          extract(month from now())::integer,
          extract(year from now())::integer,
          'Ignored two ad-hoc vote reminders'
        );

        update public.vote_reminders
        set penalty_applied = true
        where id = reminder_record.id
        returning * into reminder_record;

        insert into public.notification_events (
          user_id,
          event_type,
          title,
          body,
          data
        ) values (
          eligible_voter.id,
          'ad_hoc_vote_penalty_applied',
          'Vote penalty applied',
          'A 1-point ' || pending_log.duty_type || ' penalty was applied for ignoring vote reminders.',
          jsonb_build_object(
            'chore_log_id', pending_log.id,
            'point_category', pending_log.duty_type,
            'penalty_points', -1
          )
        );

        return query select pending_log.id, eligible_voter.id, 'penalty_applied', reminder_record.reminder_count;
      end if;
    end loop;

    select count(*)
    into non_voting_count
    from public.users u
    where u.is_active = true
      and case
        when pending_log.duty_type = 'pet' then u.is_pet_duty_member
        else u.is_house_duty_member
      end
      and u.id <> pending_log.submitted_by_user_id
      and not exists (
        select 1
        from public.chore_log_participants clp
        where clp.chore_log_id = pending_log.id
          and clp.user_id = u.id
      )
      and not exists (
        select 1
        from public.ad_hoc_votes ahv
        where ahv.chore_log_id = pending_log.id
          and ahv.voter_user_id = u.id
      );

    select count(*)
    into unresolved_count
    from public.vote_reminders vr
    where vr.chore_log_id = pending_log.id
      and vr.penalty_applied = false;

    if non_voting_count = 0 or unresolved_count = 0 then
      perform public.finalize_ad_hoc_chore_from_votes(pending_log.id, null);
    end if;
  end loop;
end;
$$;

comment on function public.process_ad_hoc_vote_reminders(uuid) is
  'Sends ad-hoc vote reminders, applies category-specific penalties after two reminders, and finalizes when unresolved non-voters are exhausted.';

grant execute on function public.finalize_ad_hoc_chore_from_votes(uuid, uuid) to anon, authenticated;
grant execute on function public.process_ad_hoc_vote_reminders(uuid) to anon, authenticated;
