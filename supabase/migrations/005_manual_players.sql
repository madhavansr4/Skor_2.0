-- SKOR 2.0: allow match/team organizers to add manual players into the
-- community player directory so they can join teams, playing XIs and scorecards.
-- Apply after migrations 001–004. Safe to re-run.
begin;

alter table public.user_profiles
  drop constraint if exists user_profiles_id_fkey;

alter table public.user_profiles
  alter column id set default gen_random_uuid();

alter table public.user_profiles
  add column if not exists is_manual boolean not null default false,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists playing_role text,
  add column if not exists batting_style text,
  add column if not exists bowling_style text;

drop policy if exists profiles_insert_manual on public.user_profiles;
create policy profiles_insert_manual on public.user_profiles
  for insert to authenticated
  with check (is_manual = true and created_by = auth.uid());

drop policy if exists profiles_update_manual on public.user_profiles;
create policy profiles_update_manual on public.user_profiles
  for update to authenticated
  using (is_manual = true and created_by = auth.uid())
  with check (is_manual = true and created_by = auth.uid());

drop policy if exists profiles_delete_manual on public.user_profiles;
create policy profiles_delete_manual on public.user_profiles
  for delete to authenticated
  using (is_manual = true and created_by = auth.uid());

commit;
