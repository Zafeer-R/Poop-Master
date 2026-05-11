-- Monthly category closeout and winner history.
-- Pet and House winners are declared from separate point categories. The
-- tie-breakers never compare combined Pet + House activity.

create or replace function public.close_monthly_category(
  p_point_category text,
  p_month integer default extract(month from now())::integer,
  p_year integer default extract(year from now())::integer,
  p_reward_note text default null
)
returns table (
  user_id uuid,
  user_name text,
  point_category text,
  title text,
  month integer,
  year integer,
  winning_points numeric,
  is_shared_win boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  winner_title text;
  top_points numeric(8,2);
  top_chores integer;
  top_tiebreaker integer;
  shared_win boolean;
begin
  if p_point_category not in ('pet', 'house') then
    raise exception 'point category must be pet or house';
  end if;

  if p_month not between 1 and 12 then
    raise exception 'month must be between 1 and 12';
  end if;

  if p_year not between 2000 and 2100 then
    raise exception 'year must be between 2000 and 2100';
  end if;

  winner_title := case
    when p_point_category = 'pet' then 'Poop Master'
    else 'House Champion'
  end;

  drop table if exists monthly_closeout_scores;

  create temporary table monthly_closeout_scores on commit drop as
  with category_users as (
    select u.id, u.name
    from public.users u
    where u.is_active = true
      and (
        (p_point_category = 'pet' and u.is_pet_duty_member = true)
        or (p_point_category = 'house' and u.is_house_duty_member = true)
      )
  )
  select
    cu.id as user_id,
    cu.name as user_name,
    coalesce(sum(pt.points), 0)::numeric(8,2) as total_points,
    count(distinct cl.id) filter (
      where pt.transaction_type = 'chore_award'
        and cl.status = 'completed'
    )::integer as chores_completed,
    coalesce(sum(pt.points) filter (
      where pt.transaction_type = 'chore_award'
        and c.is_ad_hoc = true
    ), 0)::numeric(8,2) as ad_hoc_points,
    count(distinct pt.id) filter (
      where pt.transaction_type = 'waiver_deduction'
    )::integer as waivers_used,
    count(distinct pt.id) filter (
      where pt.transaction_type = 'vote_penalty'
    )::integer as penalties_applied,
    count(distinct cl.id) filter (
      where pt.transaction_type = 'chore_award'
        and cl.status = 'completed'
        and (
          (p_point_category = 'pet' and c.name = 'Litter Clean')
          or (p_point_category = 'house' and c.name = 'Kitchen Clean-up')
        )
    )::integer as tiebreaker_chores
  from category_users cu
  left join public.point_transactions pt
    on pt.user_id = cu.id
    and pt.point_category = p_point_category
    and pt.month = p_month
    and pt.year = p_year
  left join public.chore_logs cl
    on cl.id = pt.chore_log_id
  left join public.chores c
    on c.id = cl.chore_id
  group by cu.id, cu.name;

  insert into public.monthly_category_scores (
    user_id,
    point_category,
    month,
    year,
    total_points,
    ad_hoc_points,
    chores_completed,
    waivers_used,
    penalties_applied
  )
  select
    scores.user_id,
    p_point_category,
    p_month,
    p_year,
    scores.total_points,
    scores.ad_hoc_points,
    scores.chores_completed,
    scores.waivers_used,
    scores.penalties_applied
  from monthly_closeout_scores scores
  on conflict (user_id, point_category, month, year) do update set
    total_points = excluded.total_points,
    ad_hoc_points = excluded.ad_hoc_points,
    chores_completed = excluded.chores_completed,
    waivers_used = excluded.waivers_used,
    penalties_applied = excluded.penalties_applied,
    updated_at = now();

  select max(scores.total_points)
  into top_points
  from monthly_closeout_scores scores;

  select max(scores.chores_completed)
  into top_chores
  from monthly_closeout_scores scores
  where scores.total_points = top_points;

  select max(scores.tiebreaker_chores)
  into top_tiebreaker
  from monthly_closeout_scores scores
  where scores.total_points = top_points
    and scores.chores_completed = top_chores;

  select count(*) > 1
  into shared_win
  from monthly_closeout_scores scores
  where scores.total_points = top_points
    and scores.chores_completed = top_chores
    and scores.tiebreaker_chores = top_tiebreaker;

  delete from public.monthly_winners
  where monthly_winners.point_category = p_point_category
    and monthly_winners.month = p_month
    and monthly_winners.year = p_year;

  insert into public.monthly_winners (
    user_id,
    point_category,
    title,
    month,
    year,
    winning_points,
    is_shared_win,
    reward_note
  )
  select
    scores.user_id,
    p_point_category,
    winner_title,
    p_month,
    p_year,
    scores.total_points,
    shared_win,
    nullif(btrim(p_reward_note), '')
  from monthly_closeout_scores scores
  where scores.total_points = top_points
    and scores.chores_completed = top_chores
    and scores.tiebreaker_chores = top_tiebreaker;

  insert into public.notification_events (
    user_id,
    event_type,
    title,
    body,
    data
  )
  select
    winners.user_id,
    'monthly_winner_declared',
    winner_title || ' declared',
    winners.user_name || ' won ' || winner_title || ' with ' || winners.total_points || ' ' || p_point_category || ' point(s).',
    jsonb_build_object(
      'point_category', p_point_category,
      'month', p_month,
      'year', p_year,
      'winning_points', winners.total_points,
      'is_shared_win', shared_win
    )
  from monthly_closeout_scores winners
  where winners.total_points = top_points
    and winners.chores_completed = top_chores
    and winners.tiebreaker_chores = top_tiebreaker;

  return query
  select
    mw.user_id,
    u.name,
    mw.point_category,
    mw.title,
    mw.month,
    mw.year,
    mw.winning_points,
    mw.is_shared_win
  from public.monthly_winners mw
  join public.users u on u.id = mw.user_id
  where mw.point_category = p_point_category
    and mw.month = p_month
    and mw.year = p_year
  order by u.name;
end;
$$;

comment on function public.close_monthly_category(text, integer, integer, text) is
  'Snapshots one category month and declares category-specific winners using the MVP tie-breakers.';

create or replace function public.get_monthly_winners(
  p_month integer default extract(month from now())::integer,
  p_year integer default extract(year from now())::integer
)
returns table (
  user_id uuid,
  user_name text,
  point_category text,
  title text,
  month integer,
  year integer,
  winning_points numeric,
  is_shared_win boolean,
  reward_note text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    mw.user_id,
    u.name,
    mw.point_category,
    mw.title,
    mw.month,
    mw.year,
    mw.winning_points,
    mw.is_shared_win,
    mw.reward_note,
    mw.created_at
  from public.monthly_winners mw
  join public.users u on u.id = mw.user_id
  where mw.month = p_month
    and mw.year = p_year
    and p_month between 1 and 12
    and p_year between 2000 and 2100
  order by mw.point_category desc, mw.created_at desc, u.name asc;
$$;

comment on function public.get_monthly_winners(integer, integer) is
  'Returns saved monthly winners for both categories. Pet and house winners remain separate rows.';

grant execute on function public.close_monthly_category(text, integer, integer, text) to anon, authenticated;
grant execute on function public.get_monthly_winners(integer, integer) to anon, authenticated;
