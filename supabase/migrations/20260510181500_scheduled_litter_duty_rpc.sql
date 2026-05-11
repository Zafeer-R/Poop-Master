-- Scheduled Pet Duty assignment and waiver logic.
-- Litter Clean waivers use Pet Duty points only. House Duty points are never
-- read by this function.

create or replace function public.assign_litter_clean_duty(
  p_scheduled_for_date date default ((now() at time zone 'America/Chicago')::date)
)
returns table (
  scheduled_duty_id uuid,
  scheduled_for_date date,
  assigned_user_id uuid,
  assigned_user_name text,
  original_assigned_user_id uuid,
  original_assigned_user_name text,
  status text,
  waivers_applied integer,
  was_existing boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  litter_chore public.chores%rowtype;
  rotation_record public.duty_rotation_state%rowtype;
  member_ids uuid[];
  member_count integer;
  start_index integer;
  candidate_index integer;
  candidate_user_id uuid;
  candidate_balance numeric(8,2);
  scheduled_id uuid;
  original_user_id uuid;
  assigned_id uuid;
  waiver_count integer := 0;
  waiver_deduction numeric(6,2);
  date_month integer;
  date_year integer;
begin
  if p_scheduled_for_date is null then
    raise exception 'p_scheduled_for_date is required';
  end if;

  select *
  into litter_chore
  from public.chores
  where duty_type = 'pet'
    and name = 'Litter Clean'
    and is_scheduled = true
    and is_active = true
  limit 1;

  if not found then
    raise exception 'active scheduled Pet Duty chore "Litter Clean" does not exist';
  end if;

  select sd.id
  into scheduled_id
  from public.scheduled_duties sd
  where sd.chore_id = litter_chore.id
    and sd.scheduled_for_date = p_scheduled_for_date;

  if found then
    return query
    select
      sd.id,
      sd.scheduled_for_date,
      sd.assigned_user_id,
      assigned_user.name,
      sd.original_assigned_user_id,
      original_user.name,
      sd.status,
      (
        select count(*)::integer
        from public.duty_waivers dw
        where dw.scheduled_duty_id = sd.id
      ),
      true
    from public.scheduled_duties sd
    left join public.users assigned_user on assigned_user.id = sd.assigned_user_id
    left join public.users original_user on original_user.id = sd.original_assigned_user_id
    where sd.id = scheduled_id;
    return;
  end if;

  select array_agg(u.id order by u.id)
  into member_ids
  from public.users u
  where u.is_active = true
    and u.is_pet_duty_member = true;

  member_count := coalesce(array_length(member_ids, 1), 0);

  if member_count = 0 then
    raise exception 'Litter Clean rotation requires at least one active Pet Duty member';
  end if;

  select *
  into rotation_record
  from public.duty_rotation_state
  where duty_type = 'pet'
    and chore_id = litter_chore.id
  for update;

  if not found then
    insert into public.duty_rotation_state (
      duty_type,
      chore_id,
      current_index
    ) values (
      'pet',
      litter_chore.id,
      0
    )
    returning * into rotation_record;
  end if;

  start_index := rotation_record.current_index % member_count;
  original_user_id := member_ids[start_index + 1];
  waiver_deduction := litter_chore.points;
  date_month := extract(month from p_scheduled_for_date)::integer;
  date_year := extract(year from p_scheduled_for_date)::integer;

  insert into public.scheduled_duties (
    chore_id,
    scheduled_for_date,
    scheduled_time,
    assigned_user_id,
    original_assigned_user_id,
    status
  ) values (
    litter_chore.id,
    p_scheduled_for_date,
    time '22:00',
    null,
    original_user_id,
    'pending'
  )
  returning id into scheduled_id;

  for offset_index in 0..(member_count - 1) loop
    candidate_index := (start_index + offset_index) % member_count;
    candidate_user_id := member_ids[candidate_index + 1];

    select coalesce(sum(pt.points), 0)::numeric(8,2)
    into candidate_balance
    from public.point_transactions pt
    where pt.user_id = candidate_user_id
      and pt.point_category = 'pet'
      and pt.month = date_month
      and pt.year = date_year;

    if candidate_balance >= 10 then
      insert into public.duty_waivers (
        scheduled_duty_id,
        user_id,
        point_category,
        points_deducted,
        reason
      ) values (
        scheduled_id,
        candidate_user_id,
        'pet',
        waiver_deduction,
        'Automatic Litter Clean waiver: user had at least 10 Pet Duty points.'
      );

      insert into public.point_transactions (
        user_id,
        scheduled_duty_id,
        point_category,
        transaction_type,
        points,
        month,
        year,
        note
      ) values (
        candidate_user_id,
        scheduled_id,
        'pet',
        'waiver_deduction',
        -waiver_deduction,
        date_month,
        date_year,
        'Litter Clean waiver deduction'
      );

      insert into public.notification_events (
        user_id,
        event_type,
        title,
        body,
        data
      ) values (
        candidate_user_id,
        'scheduled_duty_waived',
        'Litter Clean waived',
        'You used Pet Duty points to waive today''s Litter Clean.',
        jsonb_build_object(
          'scheduled_duty_id', scheduled_id,
          'point_category', 'pet',
          'points_deducted', waiver_deduction
        )
      );

      waiver_count := waiver_count + 1;
    else
      assigned_id := candidate_user_id;
      exit;
    end if;
  end loop;

  if assigned_id is null then
    select balanced.user_id
    into assigned_id
    from (
      select
        u.id as user_id,
        coalesce(sum(pt.points), 0)::numeric(8,2) as pet_balance,
        array_position(member_ids, u.id) as queue_position
      from public.users u
      left join public.point_transactions pt
        on pt.user_id = u.id
        and pt.point_category = 'pet'
        and pt.month = date_month
        and pt.year = date_year
      where u.id = any(member_ids)
      group by u.id
    ) balanced
    order by balanced.pet_balance asc, balanced.queue_position asc
    limit 1;
  end if;

  candidate_index := array_position(member_ids, assigned_id) - 1;

  update public.scheduled_duties
  set assigned_user_id = assigned_id,
      status = case when waiver_count > 0 then 'reassigned' else 'pending' end
  where id = scheduled_id;

  update public.duty_rotation_state
  set current_index = (candidate_index + 1) % member_count,
      updated_at = now()
  where id = rotation_record.id;

  insert into public.notification_events (
    user_id,
    event_type,
    title,
    body,
    data
  ) values (
    assigned_id,
    'scheduled_litter_clean_assigned',
    'Litter Clean tonight',
    'You are assigned to Litter Clean at 10:00 PM.',
    jsonb_build_object(
      'scheduled_duty_id', scheduled_id,
      'scheduled_for_date', p_scheduled_for_date,
      'point_category', 'pet',
      'waivers_applied', waiver_count
    )
  );

  return query
  select
    sd.id,
    sd.scheduled_for_date,
    sd.assigned_user_id,
    assigned_user.name,
    sd.original_assigned_user_id,
    original_user.name,
    sd.status,
    waiver_count,
    false
  from public.scheduled_duties sd
  left join public.users assigned_user on assigned_user.id = sd.assigned_user_id
  left join public.users original_user on original_user.id = sd.original_assigned_user_id
  where sd.id = scheduled_id;
end;
$$;

comment on function public.assign_litter_clean_duty(date) is
  'Idempotently assigns daily Litter Clean using Pet Duty-only waiver balances and records waiver deductions.';

grant execute on function public.assign_litter_clean_duty(date) to anon, authenticated;
