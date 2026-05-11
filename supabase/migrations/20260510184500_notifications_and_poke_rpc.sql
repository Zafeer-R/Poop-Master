-- Notification and poke helpers.
-- The frontend can request a poke, but this RPC enforces the 30-minute
-- anti-spam rule and creates the notification event in the database.

create or replace function public.send_poke(
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_chore_id uuid,
  p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  from_user public.users%rowtype;
  to_user public.users%rowtype;
  chore_record public.chores%rowtype;
  poke_id uuid;
begin
  if p_from_user_id is null or p_to_user_id is null or p_chore_id is null then
    raise exception 'from user, to user, and chore are required';
  end if;

  if p_from_user_id = p_to_user_id then
    raise exception 'users cannot poke themselves';
  end if;

  select * into from_user from public.users where id = p_from_user_id and is_active = true;
  if not found then
    raise exception 'from user must be active';
  end if;

  select * into to_user from public.users where id = p_to_user_id and is_active = true;
  if not found then
    raise exception 'to user must be active';
  end if;

  select * into chore_record from public.chores where id = p_chore_id and is_active = true;
  if not found then
    raise exception 'chore must be active';
  end if;

  if chore_record.duty_type = 'pet'
    and (not from_user.is_pet_duty_member or not to_user.is_pet_duty_member) then
    raise exception 'Pet Duty pokes require Pet Duty members';
  end if;

  if chore_record.duty_type = 'house'
    and (not from_user.is_house_duty_member or not to_user.is_house_duty_member) then
    raise exception 'House Duty pokes require House Duty members';
  end if;

  if exists (
    select 1
    from public.pokes p
    where p.from_user_id = p_from_user_id
      and p.to_user_id = p_to_user_id
      and p.chore_id = p_chore_id
      and p.created_at > now() - interval '30 minutes'
  ) then
    raise exception 'you already nudged this member for this chore in the last 30 minutes';
  end if;

  insert into public.pokes (
    from_user_id,
    to_user_id,
    chore_id,
    message,
    status
  ) values (
    p_from_user_id,
    p_to_user_id,
    p_chore_id,
    nullif(btrim(p_message), ''),
    'pending'
  )
  returning id into poke_id;

  insert into public.notification_events (
    user_id,
    event_type,
    title,
    body,
    data
  ) values (
    p_to_user_id,
    'poke_sent',
    'New nudge',
    from_user.name || ' nudged you for ' || chore_record.name || '.',
    jsonb_build_object(
      'poke_id', poke_id,
      'chore_id', p_chore_id,
      'from_user_id', p_from_user_id,
      'point_category', chore_record.duty_type
    )
  );

  return poke_id;
end;
$$;

comment on function public.send_poke(uuid, uuid, uuid, text) is
  'Creates a poke and pending notification event while enforcing the 30-minute anti-spam rule.';

grant execute on function public.send_poke(uuid, uuid, uuid, text) to anon, authenticated;
