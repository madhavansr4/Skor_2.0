-- SKOR demo-auth and shared-match support.
-- Run after 001_initial_schema.sql. Safe to run on the existing empty SKOR schema.
-- Demo OTP is NOT phone verification. Anonymous Supabase Auth supplies a persistent
-- authenticated session; the app stores the entered phone as an unverified contact.

alter table public.matches add column if not exists venue_name text;
alter table public.matches add column if not exists score_a integer not null default 0;
alter table public.matches add column if not exists wickets_a smallint not null default 0;
alter table public.matches add column if not exists overs_a numeric(5,1) not null default 0;
alter table public.matches add column if not exists score_b integer not null default 0;
alter table public.matches add column if not exists wickets_b smallint not null default 0;
alter table public.matches add column if not exists overs_b numeric(5,1) not null default 0;

-- Public matches are visible to all signed-in SKOR users, including anonymous
-- development sessions. Private and invite-only matches remain restricted.
drop policy if exists matches_read_visible on public.matches;
create policy matches_read_visible on public.matches
for select to authenticated
using (
  visibility = 'public'
  or created_by = auth.uid()
  or exists (
    select 1 from public.match_participants mp
    where mp.match_id = id and mp.user_id = auth.uid()
  )
);

-- Public profile directory supports displaying match hosts and participants.
drop policy if exists profiles_read_public_or_self on public.user_profiles;
create policy profiles_read_public_or_self on public.user_profiles
for select to authenticated using (is_public = true or id = auth.uid());

-- Anonymous sign-in users can create their own profile and private contact row.
-- Phone is intentionally not unique during demo OTP because it has not been verified.
comment on column public.user_private.phone_e164 is
  'Unverified contact number during SKOR demo OTP mode; do not treat as verified identity.';

-- Enable Supabase Realtime for community match updates, idempotently.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'
  ) then
    alter publication supabase_realtime add table public.matches;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_participants'
  ) then
    alter publication supabase_realtime add table public.match_participants;
  end if;
end $$;
