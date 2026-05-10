-- Seed data for the POOP-MASTER MVP.
-- These UUIDs are deterministic so local databases and docs can reference
-- the same household members and chore definitions.

insert into public.users (
  id,
  name,
  is_pet_duty_member,
  is_house_duty_member,
  is_admin,
  is_active
) values
  ('00000000-0000-0000-0000-000000000001', 'Zafeer', true, true, true, true),
  ('00000000-0000-0000-0000-000000000002', 'Arham', true, true, false, true),
  ('00000000-0000-0000-0000-000000000003', 'Lakshman', true, true, false, true),
  ('00000000-0000-0000-0000-000000000004', 'Adarsh', true, true, false, true),
  ('00000000-0000-0000-0000-000000000005', 'Jishnu', false, true, false, true)
on conflict (id) do update set
  name = excluded.name,
  is_pet_duty_member = excluded.is_pet_duty_member,
  is_house_duty_member = excluded.is_house_duty_member,
  is_admin = excluded.is_admin,
  is_active = excluded.is_active;

insert into public.chores (
  id,
  duty_type,
  name,
  points,
  is_ad_hoc,
  is_scheduled,
  is_active
) values
  ('00000000-0000-0000-0000-000000000101', 'pet', 'Poop Clean', 1.00, false, false, true),
  ('00000000-0000-0000-0000-000000000102', 'pet', 'Pee Clean', 1.00, false, false, true),
  ('00000000-0000-0000-0000-000000000103', 'pet', 'Litter Clean', 4.00, false, true, true),
  ('00000000-0000-0000-0000-000000000104', 'pet', 'Feeding the Cats', 2.00, false, false, true),
  ('00000000-0000-0000-0000-000000000105', 'pet', 'Litter Trash Disposal', 5.00, false, false, true),
  ('00000000-0000-0000-0000-000000000106', 'pet', 'Ad-Hoc Pet Work', 0.00, true, false, true),
  ('00000000-0000-0000-0000-000000000201', 'house', 'Kitchen Clean-up', 6.00, false, false, true),
  ('00000000-0000-0000-0000-000000000202', 'house', 'Floor Mopping', 3.00, false, false, true),
  ('00000000-0000-0000-0000-000000000203', 'house', 'Brooming', 2.00, false, false, true),
  ('00000000-0000-0000-0000-000000000204', 'house', 'Grocery Stock-up', 2.00, false, false, true),
  ('00000000-0000-0000-0000-000000000205', 'house', 'Trash Disposal', 2.00, false, false, true),
  ('00000000-0000-0000-0000-000000000206', 'house', 'Dishwasher - Filling', 3.00, false, false, true),
  ('00000000-0000-0000-0000-000000000207', 'house', 'Dishwasher - Emptying', 3.00, false, false, true),
  ('00000000-0000-0000-0000-000000000208', 'house', 'Ad-Hoc House Work', 0.00, true, false, true)
on conflict (id) do update set
  duty_type = excluded.duty_type,
  name = excluded.name,
  points = excluded.points,
  is_ad_hoc = excluded.is_ad_hoc,
  is_scheduled = excluded.is_scheduled,
  is_active = excluded.is_active;

insert into public.duty_rotation_state (
  id,
  duty_type,
  chore_id,
  current_index
) values (
  '00000000-0000-0000-0000-000000000301',
  'pet',
  '00000000-0000-0000-0000-000000000103',
  0
)
on conflict (id) do update set
  duty_type = excluded.duty_type,
  chore_id = excluded.chore_id,
  current_index = excluded.current_index,
  updated_at = now();
