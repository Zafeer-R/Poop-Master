-- Category-specific ledger helpers.
-- These views/RPCs keep Pet Duty and House Duty scoring separate at the
-- database boundary so frontend screens do not combine point categories.

create or replace view public.category_monthly_leaderboard as
select
  u.id as user_id,
  u.name as user_name,
  category.point_category,
  extract(month from now())::integer as month,
  extract(year from now())::integer as year,
  coalesce(sum(pt.points), 0)::numeric(8,2) as total_points,
  count(distinct cl.id) filter (
    where pt.transaction_type = 'chore_award'
      and cl.status = 'completed'
  )::integer as chores_completed,
  coalesce(sum(pt.points) filter (
    where pt.transaction_type = 'chore_award'
      and c.is_ad_hoc = true
  ), 0)::numeric(8,2) as ad_hoc_points,
  coalesce(sum(abs(pt.points)) filter (
    where pt.transaction_type = 'waiver_deduction'
  ), 0)::numeric(8,2) as waiver_deductions,
  coalesce(sum(abs(pt.points)) filter (
    where pt.transaction_type = 'vote_penalty'
  ), 0)::numeric(8,2) as vote_penalties
from public.users u
cross join lateral (
  values ('pet'::text), ('house'::text)
) as category(point_category)
left join public.point_transactions pt
  on pt.user_id = u.id
  and pt.point_category = category.point_category
  and pt.month = extract(month from now())::integer
  and pt.year = extract(year from now())::integer
left join public.chore_logs cl
  on cl.id = pt.chore_log_id
left join public.chores c
  on c.id = cl.chore_id
where u.is_active = true
  and (
    (category.point_category = 'pet' and u.is_pet_duty_member = true)
    or (category.point_category = 'house' and u.is_house_duty_member = true)
  )
group by u.id, u.name, category.point_category;

comment on view public.category_monthly_leaderboard is
  'Current-month category leaderboard. Pet and house rows are separate and must not be combined for scoring.';

create or replace view public.category_all_time_scores as
select
  u.id as user_id,
  u.name as user_name,
  category.point_category,
  coalesce(sum(pt.points), 0)::numeric(10,2) as total_points,
  count(distinct cl.id) filter (
    where pt.transaction_type = 'chore_award'
      and cl.status = 'completed'
  )::integer as chores_completed,
  coalesce(sum(pt.points) filter (
    where pt.transaction_type = 'chore_award'
      and c.is_ad_hoc = true
  ), 0)::numeric(10,2) as ad_hoc_points,
  coalesce(sum(abs(pt.points)) filter (
    where pt.transaction_type = 'waiver_deduction'
  ), 0)::numeric(10,2) as waiver_deductions,
  coalesce(sum(abs(pt.points)) filter (
    where pt.transaction_type = 'vote_penalty'
  ), 0)::numeric(10,2) as vote_penalties
from public.users u
cross join lateral (
  values ('pet'::text), ('house'::text)
) as category(point_category)
left join public.point_transactions pt
  on pt.user_id = u.id
  and pt.point_category = category.point_category
left join public.chore_logs cl
  on cl.id = pt.chore_log_id
left join public.chores c
  on c.id = cl.chore_id
where u.is_active = true
  and (
    (category.point_category = 'pet' and u.is_pet_duty_member = true)
    or (category.point_category = 'house' and u.is_house_duty_member = true)
  )
group by u.id, u.name, category.point_category;

comment on view public.category_all_time_scores is
  'All-time category scores. Pet and house rows are separate and must not be combined for scoring.';

create or replace function public.get_category_monthly_leaderboard(
  p_point_category text,
  p_month integer default extract(month from now())::integer,
  p_year integer default extract(year from now())::integer
)
returns table (
  user_id uuid,
  user_name text,
  point_category text,
  month integer,
  year integer,
  total_points numeric,
  chores_completed integer,
  ad_hoc_points numeric,
  waiver_deductions numeric,
  vote_penalties numeric,
  rank integer
)
language sql
stable
security definer
set search_path = public
as $$
  with category_users as (
    select u.id, u.name
    from public.users u
    where u.is_active = true
      and (
        (p_point_category = 'pet' and u.is_pet_duty_member = true)
        or (p_point_category = 'house' and u.is_house_duty_member = true)
      )
  ),
  scores as (
    select
      cu.id as user_id,
      cu.name as user_name,
      p_point_category as point_category,
      p_month as month,
      p_year as year,
      coalesce(sum(pt.points), 0)::numeric(8,2) as total_points,
      count(distinct cl.id) filter (
        where pt.transaction_type = 'chore_award'
          and cl.status = 'completed'
      )::integer as chores_completed,
      coalesce(sum(pt.points) filter (
        where pt.transaction_type = 'chore_award'
          and c.is_ad_hoc = true
      ), 0)::numeric(8,2) as ad_hoc_points,
      coalesce(sum(abs(pt.points)) filter (
        where pt.transaction_type = 'waiver_deduction'
      ), 0)::numeric(8,2) as waiver_deductions,
      coalesce(sum(abs(pt.points)) filter (
        where pt.transaction_type = 'vote_penalty'
      ), 0)::numeric(8,2) as vote_penalties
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
    where p_point_category in ('pet', 'house')
      and p_month between 1 and 12
      and p_year between 2000 and 2100
    group by cu.id, cu.name
  )
  select
    scores.user_id,
    scores.user_name,
    scores.point_category,
    scores.month,
    scores.year,
    scores.total_points,
    scores.chores_completed,
    scores.ad_hoc_points,
    scores.waiver_deductions,
    scores.vote_penalties,
    dense_rank() over (
      order by scores.total_points desc, scores.chores_completed desc, scores.user_name asc
    )::integer as rank
  from scores
  order by rank asc, user_name asc;
$$;

comment on function public.get_category_monthly_leaderboard(text, integer, integer) is
  'Returns one category leaderboard for one month. Call separately for pet and house.';

create or replace function public.get_user_category_stats(
  p_user_id uuid,
  p_point_category text,
  p_month integer default extract(month from now())::integer,
  p_year integer default extract(year from now())::integer
)
returns table (
  user_id uuid,
  user_name text,
  point_category text,
  month integer,
  year integer,
  monthly_points numeric,
  all_time_points numeric,
  monthly_chores_completed integer,
  all_time_chores_completed integer,
  monthly_ad_hoc_points numeric,
  all_time_ad_hoc_points numeric,
  monthly_waiver_deductions numeric,
  all_time_waiver_deductions numeric,
  monthly_vote_penalties numeric,
  all_time_vote_penalties numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with selected_user as (
    select u.id, u.name
    from public.users u
    where u.id = p_user_id
      and u.is_active = true
      and (
        (p_point_category = 'pet' and u.is_pet_duty_member = true)
        or (p_point_category = 'house' and u.is_house_duty_member = true)
      )
      and p_point_category in ('pet', 'house')
      and p_month between 1 and 12
      and p_year between 2000 and 2100
  ),
  monthly as (
    select
      su.id as user_id,
      coalesce(sum(pt.points), 0)::numeric(8,2) as monthly_points,
      count(distinct cl.id) filter (
        where pt.transaction_type = 'chore_award'
          and cl.status = 'completed'
      )::integer as monthly_chores_completed,
      coalesce(sum(pt.points) filter (
        where pt.transaction_type = 'chore_award'
          and c.is_ad_hoc = true
      ), 0)::numeric(8,2) as monthly_ad_hoc_points,
      coalesce(sum(abs(pt.points)) filter (
        where pt.transaction_type = 'waiver_deduction'
      ), 0)::numeric(8,2) as monthly_waiver_deductions,
      coalesce(sum(abs(pt.points)) filter (
        where pt.transaction_type = 'vote_penalty'
      ), 0)::numeric(8,2) as monthly_vote_penalties
    from selected_user su
    left join public.point_transactions pt
      on pt.user_id = su.id
      and pt.point_category = p_point_category
      and pt.month = p_month
      and pt.year = p_year
    left join public.chore_logs cl
      on cl.id = pt.chore_log_id
    left join public.chores c
      on c.id = cl.chore_id
    group by su.id
  ),
  all_time as (
    select
      su.id as user_id,
      coalesce(sum(pt.points), 0)::numeric(10,2) as all_time_points,
      count(distinct cl.id) filter (
        where pt.transaction_type = 'chore_award'
          and cl.status = 'completed'
      )::integer as all_time_chores_completed,
      coalesce(sum(pt.points) filter (
        where pt.transaction_type = 'chore_award'
          and c.is_ad_hoc = true
      ), 0)::numeric(10,2) as all_time_ad_hoc_points,
      coalesce(sum(abs(pt.points)) filter (
        where pt.transaction_type = 'waiver_deduction'
      ), 0)::numeric(10,2) as all_time_waiver_deductions,
      coalesce(sum(abs(pt.points)) filter (
        where pt.transaction_type = 'vote_penalty'
      ), 0)::numeric(10,2) as all_time_vote_penalties
    from selected_user su
    left join public.point_transactions pt
      on pt.user_id = su.id
      and pt.point_category = p_point_category
    left join public.chore_logs cl
      on cl.id = pt.chore_log_id
    left join public.chores c
      on c.id = cl.chore_id
    group by su.id
  )
  select
    su.id,
    su.name,
    p_point_category,
    p_month,
    p_year,
    m.monthly_points,
    a.all_time_points,
    m.monthly_chores_completed,
    a.all_time_chores_completed,
    m.monthly_ad_hoc_points,
    a.all_time_ad_hoc_points,
    m.monthly_waiver_deductions,
    a.all_time_waiver_deductions,
    m.monthly_vote_penalties,
    a.all_time_vote_penalties
  from selected_user su
  join monthly m on m.user_id = su.id
  join all_time a on a.user_id = su.id;
$$;

comment on function public.get_user_category_stats(uuid, text, integer, integer) is
  'Returns stats for one user and one point category. Call separately for pet and house.';

grant select on public.category_monthly_leaderboard to anon, authenticated;
grant select on public.category_all_time_scores to anon, authenticated;
grant execute on function public.get_category_monthly_leaderboard(text, integer, integer) to anon, authenticated;
grant execute on function public.get_user_category_stats(uuid, text, integer, integer) to anon, authenticated;
