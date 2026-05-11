-- Ad-hoc voting RPCs.
-- Ad-hoc chores are submitted as pending logs, then finalized only after
-- all category-eligible non-participant voters have voted.

create or replace function public.submit_ad_hoc_chore(
  p_chore_id uuid,
  p_submitted_by_user_id uuid,
  p_participant_user_ids uuid[],
  p_description text,
  p_requested_points integer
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
  eligible_voter_count integer;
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

  if length(btrim(coalesce(p_description, ''))) = 0 then
    raise exception 'ad-hoc description is required';
  end if;

  if p_requested_points is null or p_requested_points < 0 or p_requested_points > 5 then
    raise exception 'requested ad-hoc points must be an integer from 0 to 5';
  end if;

  select *
  into chore_record
  from public.chores
  where id = p_chore_id
    and is_active = true;

  if not found then
    raise exception 'active chore % does not exist', p_chore_id;
  end if;

  if not chore_record.is_ad_hoc then
    raise exception 'submit_ad_hoc_chore only accepts ad-hoc chores';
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

  select count(*)
  into eligible_voter_count
  from public.users u
  where u.is_active = true
    and case
      when chore_record.duty_type = 'pet' then u.is_pet_duty_member
      else u.is_house_duty_member
    end
    and u.id <> p_submitted_by_user_id
    and not u.id = any(p_participant_user_ids);

  if eligible_voter_count = 0 then
    raise exception 'ad-hoc submissions require at least one eligible voter outside the participant group';
  end if;

  insert into public.chore_logs (
    chore_id,
    duty_type,
    submitted_by_user_id,
    description,
    requested_points,
    base_points,
    final_points,
    status
  ) values (
    chore_record.id,
    chore_record.duty_type,
    p_submitted_by_user_id,
    btrim(p_description),
    p_requested_points,
    0,
    null,
    'pending_vote'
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
      0
    );
  end loop;

  insert into public.notification_events (
    user_id,
    event_type,
    title,
    body,
    data
  )
  select
    u.id,
    'ad_hoc_vote_request',
    'Ad-hoc vote needed',
    submitter_record.name || ' requested ' || p_requested_points || ' ' || chore_record.duty_type || ' point(s).',
    jsonb_build_object(
      'chore_log_id', new_chore_log_id,
      'point_category', chore_record.duty_type,
      'requested_points', p_requested_points
    )
  from public.users u
  where u.is_active = true
    and case
      when chore_record.duty_type = 'pet' then u.is_pet_duty_member
      else u.is_house_duty_member
    end
    and u.id <> p_submitted_by_user_id
    and not u.id = any(p_participant_user_ids);

  return new_chore_log_id;
end;
$$;

comment on function public.submit_ad_hoc_chore(uuid, uuid, uuid[], text, integer) is
  'Creates a pending ad-hoc chore log and vote notification events without awarding points.';

grant execute on function public.submit_ad_hoc_chore(uuid, uuid, uuid[], text, integer) to anon, authenticated;

create or replace function public.vote_on_ad_hoc_chore(
  p_chore_log_id uuid,
  p_voter_user_id uuid,
  p_vote_points integer
)
returns table (
  chore_log_id uuid,
  finalized boolean,
  final_points numeric,
  votes_received integer,
  votes_required integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  log_record public.chore_logs%rowtype;
  participant_count integer;
  eligible_voter_count integer;
  received_vote_count integer;
  awarded_points numeric(6,2);
  points_per_participant numeric(6,2);
  participant_id uuid;
begin
  if p_chore_log_id is null then
    raise exception 'p_chore_log_id is required';
  end if;

  if p_voter_user_id is null then
    raise exception 'p_voter_user_id is required';
  end if;

  if p_vote_points is null or p_vote_points < 0 or p_vote_points > 5 then
    raise exception 'vote points must be an integer from 0 to 5';
  end if;

  select *
  into log_record
  from public.chore_logs
  where id = p_chore_log_id
  for update;

  if not found then
    raise exception 'chore log % does not exist', p_chore_log_id;
  end if;

  if log_record.status <> 'pending_vote' then
    raise exception 'ad-hoc chore is not pending votes';
  end if;

  insert into public.ad_hoc_votes (
    chore_log_id,
    voter_user_id,
    vote_points
  ) values (
    p_chore_log_id,
    p_voter_user_id,
    p_vote_points
  );

  select count(*)
  into participant_count
  from public.chore_log_participants
  where chore_log_participants.chore_log_id = p_chore_log_id;

  if participant_count = 0 then
    raise exception 'ad-hoc chore must have at least one participant';
  end if;

  select count(*)
  into eligible_voter_count
  from public.users u
  where u.is_active = true
    and case
      when log_record.duty_type = 'pet' then u.is_pet_duty_member
      else u.is_house_duty_member
    end
    and u.id <> log_record.submitted_by_user_id
    and not exists (
      select 1
      from public.chore_log_participants clp
      where clp.chore_log_id = p_chore_log_id
        and clp.user_id = u.id
    );

  select count(*)
  into received_vote_count
  from public.ad_hoc_votes
  where ad_hoc_votes.chore_log_id = p_chore_log_id;

  if received_vote_count >= eligible_voter_count then
    select floor(avg(vote_points))::numeric(6,2)
    into awarded_points
    from public.ad_hoc_votes
    where ad_hoc_votes.chore_log_id = p_chore_log_id;

    awarded_points := coalesce(awarded_points, 0);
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
          'Ad-hoc chore approved by vote',
          p_voter_user_id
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

    return query select p_chore_log_id, true, awarded_points, received_vote_count, eligible_voter_count;
    return;
  end if;

  return query select p_chore_log_id, false, null::numeric, received_vote_count, eligible_voter_count;
end;
$$;

comment on function public.vote_on_ad_hoc_chore(uuid, uuid, integer) is
  'Records one ad-hoc vote and finalizes category-specific point awards once every eligible voter has voted.';

grant execute on function public.vote_on_ad_hoc_chore(uuid, uuid, integer) to anon, authenticated;
