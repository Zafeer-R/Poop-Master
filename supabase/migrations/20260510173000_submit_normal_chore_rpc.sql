-- Normal chore submission RPC.
-- This keeps point-changing logic in Postgres so the frontend cannot decide
-- final point values or mix Pet Duty and House Duty point categories.

create or replace function public.submit_normal_chore(
  p_chore_id uuid,
  p_submitted_by_user_id uuid,
  p_participant_user_ids uuid[],
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  chore_record public.chores%rowtype;
  submitter_record public.users%rowtype;
  participant_id uuid;
  participant_count integer;
  points_per_participant numeric(6,2);
  new_chore_log_id uuid;
begin
  if p_chore_id is null then
    raise exception 'p_chore_id is required';
  end if;

  if p_submitted_by_user_id is null then
    raise exception 'p_submitted_by_user_id is required';
  end if;

  if p_participant_user_ids is null or cardinality(p_participant_user_ids) = 0 then
    raise exception 'at least one participant is required';
  end if;

  select *
  into chore_record
  from public.chores
  where id = p_chore_id
    and is_active = true;

  if not found then
    raise exception 'active chore % does not exist', p_chore_id;
  end if;

  if chore_record.is_ad_hoc then
    raise exception 'submit_normal_chore does not accept ad-hoc chores';
  end if;

  select *
  into submitter_record
  from public.users
  where id = p_submitted_by_user_id
    and is_active = true;

  if not found then
    raise exception 'submitter must be an active user';
  end if;

  if chore_record.duty_type = 'pet' and not submitter_record.is_pet_duty_member then
    raise exception 'submitter is not a Pet Duty member';
  end if;

  if chore_record.duty_type = 'house' and not submitter_record.is_house_duty_member then
    raise exception 'submitter is not a House Duty member';
  end if;

  if not p_submitted_by_user_id = any(p_participant_user_ids) then
    raise exception 'submitter must be included as a participant';
  end if;

  select count(distinct participant)
  into participant_count
  from unnest(p_participant_user_ids) as participant;

  if participant_count <> cardinality(p_participant_user_ids) then
    raise exception 'participant_user_ids must not contain duplicates';
  end if;

  foreach participant_id in array p_participant_user_ids loop
    if chore_record.duty_type = 'pet' and not exists (
      select 1
      from public.users
      where id = participant_id
        and is_active = true
        and is_pet_duty_member = true
    ) then
      raise exception 'all Pet Duty participants must be active Pet Duty members';
    end if;

    if chore_record.duty_type = 'house' and not exists (
      select 1
      from public.users
      where id = participant_id
        and is_active = true
        and is_house_duty_member = true
    ) then
      raise exception 'all House Duty participants must be active House Duty members';
    end if;
  end loop;

  points_per_participant := round((chore_record.points / participant_count)::numeric, 2);

  insert into public.chore_logs (
    chore_id,
    duty_type,
    submitted_by_user_id,
    description,
    base_points,
    final_points,
    status,
    completed_at
  ) values (
    chore_record.id,
    chore_record.duty_type,
    p_submitted_by_user_id,
    nullif(btrim(p_note), ''),
    chore_record.points,
    chore_record.points,
    'completed',
    now()
  )
  returning id into new_chore_log_id;

  foreach participant_id in array p_participant_user_ids loop
    insert into public.chore_log_participants (
      chore_log_id,
      user_id,
      points_awarded
    ) values (
      new_chore_log_id,
      participant_id,
      points_per_participant
    );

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
      new_chore_log_id,
      chore_record.duty_type,
      'chore_award',
      points_per_participant,
      extract(month from now())::integer,
      extract(year from now())::integer,
      'Normal chore completed: ' || chore_record.name,
      p_submitted_by_user_id
    );
  end loop;

  return new_chore_log_id;
end;
$$;

comment on function public.submit_normal_chore(uuid, uuid, uuid[], text) is
  'Submits a non-ad-hoc chore, splits points across participants, and writes category-specific point transactions.';

grant execute on function public.submit_normal_chore(uuid, uuid, uuid[], text) to anon, authenticated;
