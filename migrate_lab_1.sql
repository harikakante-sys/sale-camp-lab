-- ═══════════════════════════════════════════════════════════════
-- Sale Camp LAB — database set-up (run ONCE, in Supabase: SQL Editor > New query > paste > Run)
--
-- The lab app keeps ALL its data in its own new tables (lab_camps, lab_households,
-- lab_goats, lab_app_settings, lab_ps_list, lab_rate_cards, lab_rate_card_lines),
-- so nothing it saves, and nothing you edit in it, can touch the live app.
-- Only the goat-photos storage folder is shared (photos are saved under their own
-- unique ids, so they never collide).
--
-- Safe: this ONLY ADDS new tables. No live table is changed in any way; the live
-- tables are only READ, once, to copy today's rate cards into the lab.
--
-- The lab tables are created as copies of the live tables' CURRENT layout, so
-- they carry every earlier migration automatically.
-- ═══════════════════════════════════════════════════════════════

-- 1. The lab's own PS list: test names only, no real PS names. Add or rename in the
--    Table Editor (or from the lab app's Manage PS screen). correction_factor: 1 = no
--    correction; range 0.7 - 1.3.
create table if not exists lab_ps_list (like ps_list including all);
alter table lab_ps_list add column if not exists correction_factor numeric not null default 1;
alter table lab_ps_list drop constraint if exists lab_ps_list_correction_factor_check;
alter table lab_ps_list add constraint lab_ps_list_correction_factor_check check (correction_factor between 0.7 and 1.3);
insert into lab_ps_list (name, phone, region, weight_mode)
  select v.name, v.phone, v.region, v.weight_mode
  from (values ('Lab Tester 1', '0000000001', 'Sarwankhera', 'scale'),
               ('Lab Tester 2', '0000000002', 'Akbarpur',    'scale')) as v(name, phone, region, weight_mode)
  where not exists (select 1 from lab_ps_list);

-- 1b. A copy of today's rate cards, so prices work in the lab. Editing them in the lab
--     never changes the live rate cards.
create table if not exists lab_rate_cards      (like rate_cards      including all);
create table if not exists lab_rate_card_lines (like rate_card_lines including all);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lab_rate_card_lines_card_fk') then
    alter table lab_rate_card_lines add constraint lab_rate_card_lines_card_fk foreign key (rate_card_id) references lab_rate_cards(id) on delete cascade;
  end if;
end $$;
insert into lab_rate_cards select * from rate_cards on conflict do nothing;
insert into lab_rate_card_lines select * from rate_card_lines on conflict do nothing;

-- 2. The lab's own tables, same layout as the live ones.
create table if not exists lab_camps       (like camps       including all);
create table if not exists lab_households  (like households  including all);
create table if not exists lab_goats       (like goats       including all);
create table if not exists lab_app_settings (like app_settings including all);

-- 3. Links between the lab tables (a copy does not carry them over).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lab_households_camp_fk') then
    alter table lab_households add constraint lab_households_camp_fk foreign key (camp_id) references lab_camps(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lab_goats_camp_fk') then
    alter table lab_goats add constraint lab_goats_camp_fk foreign key (camp_id) references lab_camps(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'lab_goats_household_fk') then
    alter table lab_goats add constraint lab_goats_household_fk foreign key (household_id) references lab_households(id) on delete cascade;
  end if;
end $$;

-- 4. New goat fields (lab_goats only).
-- Body condition score: 1 (very thin) to 5 (very fat), half points.
alter table lab_goats add column if not exists bcs numeric;
alter table lab_goats drop constraint if exists lab_goats_bcs_check;
alter table lab_goats add constraint lab_goats_bcs_check
  check (bcs is null or (bcs between 1 and 5 and (bcs * 2) = round(bcs * 2)));

-- The weight rule's grade guess (sex, teeth, weight), kept apart from the grader's grade.
alter table lab_goats add column if not exists quality_tape text;
alter table lab_goats drop constraint if exists lab_goats_quality_tape_check;
alter table lab_goats add constraint lab_goats_quality_tape_check check (quality_tape is null or quality_tape in ('1st','2nd','3rd'));

-- The photo model's guesses, one per standard photo, with how sure it was (0 - 1).
alter table lab_goats add column if not exists photo_model_guess_5 text;
alter table lab_goats add column if not exists photo_model_conf_5  numeric;
alter table lab_goats add column if not exists photo_model_guess_6 text;
alter table lab_goats add column if not exists photo_model_conf_6  numeric;
alter table lab_goats add column if not exists photo_model_version text;
-- the 768 numbers the image model made from each photo (so a better grade model can be trained later without the photos)
alter table lab_goats add column if not exists photo_model_vec_5 jsonb;
alter table lab_goats add column if not exists photo_model_vec_6 jsonb;
-- were the guesses on screen when the grader chose the grade? (false = a blind goat)
alter table lab_goats add column if not exists photo_model_shown boolean;
alter table lab_goats drop constraint if exists lab_goats_photo_model_guess_check;
alter table lab_goats add constraint lab_goats_photo_model_guess_check check (
  (photo_model_guess_5 is null or photo_model_guess_5 in ('1st','2nd','3rd')) and
  (photo_model_guess_6 is null or photo_model_guess_6 in ('1st','2nd','3rd')));

-- Both weight formulas are saved on every goat, whichever one is switched on.
alter table lab_goats add column if not exists weight_formula_new_kg numeric;
alter table lab_goats add column if not exists weight_formula_old_kg numeric;

-- Two standard photos (slots 5 = from behind, 6 = from above); up to 5 photo slots in all.
alter table lab_goats add column if not exists photo_url_5 text;
alter table lab_goats add column if not exists photo_url_6 text;
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'lab_goats'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%photos_taken%'
  loop
    execute format('alter table lab_goats drop constraint %I', c.conname);
  end loop;
end $$;
alter table lab_goats add constraint lab_goats_photos_taken_check check (photos_taken between 0 and 5);

-- 5. Lab settings: same values as the live app today, plus which weight formula to use.
alter table lab_app_settings add column if not exists final_price_source text not null default 'rate_card';
alter table lab_app_settings add column if not exists show_color boolean not null default true;
alter table lab_app_settings add column if not exists weight_formula text not null default 'new';
alter table lab_app_settings add column if not exists photo_model_on boolean not null default true;
alter table lab_app_settings add column if not exists show_model_guesses boolean not null default true;
alter table lab_app_settings drop constraint if exists lab_app_settings_weight_formula_check;
alter table lab_app_settings add constraint lab_app_settings_weight_formula_check check (weight_formula in ('new','old'));
insert into lab_app_settings (id, price_display, final_price_source, show_color)
  select id, price_display, final_price_source, show_color from app_settings where id = 1
  on conflict (id) do nothing;

-- 6. Access: the same open pattern as the live tables (the app uses the shared public key).
alter table lab_camps enable row level security;
alter table lab_households enable row level security;
alter table lab_goats enable row level security;
alter table lab_app_settings enable row level security;
alter table lab_ps_list enable row level security;
alter table lab_rate_cards enable row level security;
alter table lab_rate_card_lines enable row level security;
drop policy if exists "lab app can read/write camps" on lab_camps;
drop policy if exists "lab app can read/write households" on lab_households;
drop policy if exists "lab app can read/write goats" on lab_goats;
drop policy if exists "lab app can read settings" on lab_app_settings;
drop policy if exists "lab app can update settings" on lab_app_settings;
drop policy if exists "lab app can read/write ps list" on lab_ps_list;
drop policy if exists "lab app can read/write rate cards" on lab_rate_cards;
drop policy if exists "lab app can read/write rate card lines" on lab_rate_card_lines;
create policy "lab app can read/write camps" on lab_camps for all using (true) with check (true);
create policy "lab app can read/write households" on lab_households for all using (true) with check (true);
create policy "lab app can read/write goats" on lab_goats for all using (true) with check (true);
create policy "lab app can read settings" on lab_app_settings for select using (true);
create policy "lab app can update settings" on lab_app_settings for update using (true) with check (true);
create policy "lab app can read/write ps list" on lab_ps_list for all using (true) with check (true);
create policy "lab app can read/write rate cards" on lab_rate_cards for all using (true) with check (true);
create policy "lab app can read/write rate card lines" on lab_rate_card_lines for all using (true) with check (true);

notify pgrst, 'reload schema';

-- Done. Check in Table Editor: lab_camps, lab_households, lab_goats (all empty), lab_ps_list (2 test
-- names), lab_rate_cards (your 3 regions) and lab_app_settings (one row, weight_formula = new).
--
-- To remove the lab completely later (the live app is not affected):
--   drop table lab_goats, lab_households, lab_camps, lab_app_settings, lab_rate_card_lines, lab_rate_cards, lab_ps_list;
