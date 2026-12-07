-- SKOR 2.0: normalized, extensible PostgreSQL model.
-- Fresh-install migration for an EMPTY Supabase project. Run this file once.
-- It creates the SKOR core relational model, security policies and reporting view.

begin;
create extension if not exists pgcrypto;

-- Common updated_at trigger helper.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

-- Sports are reference data. Cricket is enabled first; other sports can be
-- activated progressively without changing the schema.
create table if not exists public.sports (
  id text primary key,
  name text not null unique,
  description text,
  is_active boolean not null default false,
  display_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.sports(id,name,description,is_active,display_order) values
 ('cricket','Cricket','The first fully supported SKOR sport.',true,1),
 ('football','Football','Team football.',false,2),
 ('badminton','Badminton','Singles and doubles badminton.',false,3),
 ('basketball','Basketball','Team basketball.',false,4),
 ('tennis','Tennis','Singles and doubles tennis.',false,5)
on conflict (id) do update set name=excluded.name, display_order=excluded.display_order;

-- Public player identity. Phone numbers are deliberately kept in a private
-- table so directory/profile reads never expose a player's mobile number.
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  profile_name text not null,
  full_name text,
  city text,
  avatar_path text,
  favourite_sport_id text references public.sports(id),
  bio varchar(240),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_name_format check (profile_name ~ '^[a-zA-Z0-9_]{3,20}$')
);
create unique index if not exists user_profiles_profile_name_ci_uq
  on public.user_profiles (lower(profile_name));
create index if not exists user_profiles_city_idx on public.user_profiles(city);
create index if not exists user_profiles_favourite_sport_idx on public.user_profiles(favourite_sport_id);

create table if not exists public.user_private (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone_e164 text,
  phone_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_sport_profiles (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  sport_id text not null references public.sports(id),
  playing_role text,
  skill_level text check (skill_level is null or skill_level in ('beginner','casual','intermediate','advanced','professional')),
  batting_style text,
  bowling_style text,
  jersey_number smallint check (jersey_number is null or jersey_number between 0 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(user_id,sport_id)
);

-- Teams and memberships are independent of matches so the same team can
-- participate in multiple fixtures and competitions.
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  sport_id text not null references public.sports(id),
  name text not null,
  short_name varchar(12),
  description text,
  logo_path text,
  home_city text,
  created_by uuid not null references auth.users(id),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,sport_id)
);
create index if not exists teams_sport_city_idx on public.teams(sport_id,home_city);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  member_role text not null default 'player' check(member_role in ('owner','admin','captain','player')),
  joined_at timestamptz not null default now(),
  primary key(team_id,user_id)
);
create index if not exists team_members_user_idx on public.team_members(user_id);

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  city text,
  region text,
  country_code char(2) not null default 'IN',
  latitude numeric(9,6),
  longitude numeric(9,6),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint venue_latitude_range check(latitude is null or latitude between -90 and 90),
  constraint venue_longitude_range check(longitude is null or longitude between -180 and 180)
);
create index if not exists venues_city_idx on public.venues(city);

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  sport_id text not null references public.sports(id),
  name text not null,
  description text,
  format text,
  starts_on date,
  ends_on date,
  venue_id uuid references public.venues(id),
  status text not null default 'draft' check(status in ('draft','registration_open','ongoing','completed','cancelled')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tournament_date_order check(ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index if not exists tournaments_sport_status_idx on public.tournaments(sport_id,status,starts_on);

create table if not exists public.tournament_teams (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  seed_number smallint,
  registered_at timestamptz not null default now(),
  primary key(tournament_id,team_id)
);

-- Fixture-level data. Team IDs are optional to support casual pick-up games
-- before a user has created formal teams.
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  public_code text unique,
  sport_id text not null references public.sports(id),
  tournament_id uuid references public.tournaments(id),
  venue_id uuid references public.venues(id),
  venue_name text,
  created_by uuid not null references auth.users(id),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  match_format text not null default 'T20',
  overs_per_innings smallint,
  max_players smallint,
  team_a_id uuid references public.teams(id),
  team_b_id uuid references public.teams(id),
  team_a_name text not null default 'Team A',
  team_b_name text not null default 'Team B',
  status text not null default 'upcoming' check(status in ('upcoming','live','completed','cancelled','abandoned')),
  visibility text not null default 'public' check(visibility in ('public','private','invite_only')),
  score_a integer not null default 0 check(score_a >= 0),
  wickets_a smallint not null default 0 check(wickets_a between 0 and 10),
  overs_a numeric(5,1) not null default 0 check(overs_a >= 0),
  score_b integer not null default 0 check(score_b >= 0),
  wickets_b smallint not null default 0 check(wickets_b between 0 and 10),
  overs_b numeric(5,1) not null default 0 check(overs_b >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint match_team_distinct check(team_a_id is null or team_b_id is null or team_a_id <> team_b_id),
  constraint match_time_order check(ends_at is null or ends_at >= starts_at),
  constraint match_overs_positive check(overs_per_innings is null or overs_per_innings > 0),
  constraint match_players_positive check(max_players is null or max_players > 0)
);
create index if not exists matches_sport_status_start_idx on public.matches(sport_id,status,starts_at);
create index if not exists matches_created_by_idx on public.matches(created_by,created_at desc);
create index if not exists matches_tournament_idx on public.matches(tournament_id);

create table if not exists public.match_participants (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  team_side text check(team_side is null or team_side in ('A','B')),
  participant_role text not null default 'player' check(participant_role in ('organizer','captain','player','scorer','umpire')),
  status text not null default 'confirmed' check(status in ('invited','requested','confirmed','declined','withdrawn')),
  joined_at timestamptz not null default now(),
  primary key(match_id,user_id)
);
create index if not exists match_participants_user_idx on public.match_participants(user_id,status);

-- Cricket scoring is event-based. Innings and deliveries are the source of
-- truth; scorecards can be exposed as views/materialized views later.
create table if not exists public.match_innings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  innings_number smallint not null,
  batting_team_side text not null check(batting_team_side in ('A','B')),
  total_runs integer not null default 0 check(total_runs >= 0),
  wickets integer not null default 0 check(wickets between 0 and 10),
  legal_balls integer not null default 0 check(legal_balls >= 0),
  is_completed boolean not null default false,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(match_id,innings_number)
);
create index if not exists match_innings_match_idx on public.match_innings(match_id,innings_number);

create table if not exists public.cricket_deliveries (
  id uuid primary key default gen_random_uuid(),
  innings_id uuid not null references public.match_innings(id) on delete cascade,
  sequence_number integer not null,
  over_number smallint not null,
  ball_in_over smallint not null,
  striker_id uuid references public.user_profiles(id),
  non_striker_id uuid references public.user_profiles(id),
  bowler_id uuid references public.user_profiles(id),
  batter_runs smallint not null default 0 check(batter_runs between 0 and 6),
  extra_type text check(extra_type is null or extra_type in ('wide','no_ball','bye','leg_bye','penalty')),
  extra_runs smallint not null default 0 check(extra_runs >= 0),
  is_legal_ball boolean not null default true,
  is_wicket boolean not null default false,
  wicket_type text,
  dismissed_player_id uuid references public.user_profiles(id),
  commentary text,
  recorded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(innings_id,sequence_number),
  constraint delivery_over_positive check(over_number >= 0),
  constraint delivery_ball_positive check(ball_in_over between 1 and 12),
  constraint delivery_wicket_consistency check((is_wicket = false) or wicket_type is not null)
);
create index if not exists cricket_deliveries_innings_sequence_idx on public.cricket_deliveries(innings_id,sequence_number);
create index if not exists cricket_deliveries_bowler_idx on public.cricket_deliveries(bowler_id);

create table if not exists public.user_follows (
  follower_id uuid not null references public.user_profiles(id) on delete cascade,
  followed_id uuid not null references public.user_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id),
  constraint no_self_follow check(follower_id <> followed_id)
);
create index if not exists user_follows_followed_idx on public.user_follows(followed_id);

create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.user_profiles(id) on delete set null,
  event_type text not null,
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  visibility text not null default 'public' check(visibility in ('public','followers','private')),
  created_at timestamptz not null default now()
);
create index if not exists activity_events_actor_created_idx on public.activity_events(actor_id,created_at desc);
create index if not exists activity_events_type_created_idx on public.activity_events(event_type,created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.user_profiles(id) on delete cascade,
  actor_id uuid references public.user_profiles(id) on delete set null,
  notification_type text not null,
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_unread_idx on public.notifications(recipient_id,created_at desc) where read_at is null;

-- Keep timestamps consistent.
do $$
declare t text;
begin
  foreach t in array array['user_profiles','user_private','player_sport_profiles','teams','tournaments','matches','match_innings'] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I',t,t);
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t);
  end loop;
end $$;

-- RLS: no anonymous access. Public player directory excludes private phone data.
-- This is a fresh-install migration. Remove only policies owned by this migration
-- so rerunning during development does not leave duplicate policy names.
do $$
declare p record;
begin
  for p in select schemaname,tablename,policyname from pg_policies
    where schemaname='public' and tablename in (
      'user_profiles','user_private','player_sport_profiles','sports','teams',
      'team_members','venues','tournaments','tournament_teams','matches',
      'match_participants','match_innings','cricket_deliveries','user_follows',
      'activity_events','notifications'
    )
  loop execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename); end loop;
end $$;

alter table public.user_profiles enable row level security;
alter table public.user_private enable row level security;
alter table public.player_sport_profiles enable row level security;
alter table public.sports enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.venues enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.matches enable row level security;
alter table public.match_participants enable row level security;
alter table public.match_innings enable row level security;
alter table public.cricket_deliveries enable row level security;
alter table public.user_follows enable row level security;
alter table public.activity_events enable row level security;
alter table public.notifications enable row level security;

create policy sports_read_authenticated on public.sports for select to authenticated using (true);
create policy profiles_read_public_or_self on public.user_profiles for select to authenticated using (is_public or id=auth.uid());
create policy profiles_insert_self on public.user_profiles for insert to authenticated with check (id=auth.uid());
create policy profiles_update_self on public.user_profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
create policy private_read_self on public.user_private for select to authenticated using (user_id=auth.uid());
create policy private_insert_self on public.user_private for insert to authenticated with check (user_id=auth.uid());
create policy private_update_self on public.user_private for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy sport_profiles_read_authenticated on public.player_sport_profiles for select to authenticated using (true);
create policy sport_profiles_manage_self on public.player_sport_profiles for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy teams_read_public_or_member on public.teams for select to authenticated using (is_public or created_by=auth.uid() or exists(select 1 from public.team_members tm where tm.team_id=id and tm.user_id=auth.uid()));
create policy teams_create_self on public.teams for insert to authenticated with check (created_by=auth.uid());
create policy teams_update_creator on public.teams for update to authenticated using (created_by=auth.uid()) with check (created_by=auth.uid());
create policy team_members_read_authenticated on public.team_members for select to authenticated using (true);
create policy team_members_join_self on public.team_members for insert to authenticated with check (user_id=auth.uid() and member_role='player');
create policy team_members_manage_by_team_creator on public.team_members for all to authenticated using (exists(select 1 from public.teams t where t.id=team_id and t.created_by=auth.uid())) with check (exists(select 1 from public.teams t where t.id=team_id and t.created_by=auth.uid()));
create policy team_members_leave_self on public.team_members for delete to authenticated using (user_id=auth.uid());
create policy venues_read_authenticated on public.venues for select to authenticated using (true);
create policy venues_create_self on public.venues for insert to authenticated with check (created_by=auth.uid());
create policy tournaments_read_authenticated on public.tournaments for select to authenticated using (true);
create policy tournaments_create_self on public.tournaments for insert to authenticated with check (created_by=auth.uid());
create policy tournaments_update_creator on public.tournaments for update to authenticated using (created_by=auth.uid()) with check (created_by=auth.uid());
create policy tournament_teams_read_authenticated on public.tournament_teams for select to authenticated using (true);
create policy tournament_teams_manage_tournament_owner on public.tournament_teams for all to authenticated using (exists(select 1 from public.tournaments t where t.id=tournament_id and t.created_by=auth.uid())) with check (exists(select 1 from public.tournaments t where t.id=tournament_id and t.created_by=auth.uid()));
create policy matches_read_visible on public.matches for select to authenticated using (visibility='public' or created_by=auth.uid() or exists(select 1 from public.match_participants mp where mp.match_id=id and mp.user_id=auth.uid()));
create policy matches_create_self on public.matches for insert to authenticated with check (created_by=auth.uid());
create policy matches_update_creator on public.matches for update to authenticated using (created_by=auth.uid()) with check (created_by=auth.uid());
create policy participants_read_authenticated on public.match_participants for select to authenticated using (true);
create policy participants_join_self on public.match_participants for insert to authenticated with check (user_id=auth.uid() and participant_role='player' and status in ('requested','confirmed'));
create policy participants_manage_by_match_creator on public.match_participants for all to authenticated using (exists(select 1 from public.matches m where m.id=match_id and m.created_by=auth.uid())) with check (exists(select 1 from public.matches m where m.id=match_id and m.created_by=auth.uid()));
create policy participants_update_self on public.match_participants for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy participants_leave_self on public.match_participants for delete to authenticated using (user_id=auth.uid());
create policy innings_read_authenticated on public.match_innings for select to authenticated using (true);
create policy innings_manage_match_creator on public.match_innings for all to authenticated using (exists(select 1 from public.matches m where m.id=match_id and m.created_by=auth.uid())) with check (exists(select 1 from public.matches m where m.id=match_id and m.created_by=auth.uid()));
create policy deliveries_read_authenticated on public.cricket_deliveries for select to authenticated using (true);
create policy deliveries_insert_scorer on public.cricket_deliveries for insert to authenticated with check (recorded_by=auth.uid() and exists(select 1 from public.match_innings i join public.matches m on m.id=i.match_id where i.id=innings_id and (m.created_by=auth.uid() or exists(select 1 from public.match_participants mp where mp.match_id=m.id and mp.user_id=auth.uid() and mp.participant_role in ('organizer','captain','scorer')))));
create policy deliveries_update_scorer on public.cricket_deliveries for update to authenticated using (recorded_by=auth.uid()) with check (recorded_by=auth.uid());
create policy follows_read_authenticated on public.user_follows for select to authenticated using (true);
create policy follows_insert_self on public.user_follows for insert to authenticated with check (follower_id=auth.uid());
create policy follows_delete_self on public.user_follows for delete to authenticated using (follower_id=auth.uid());
create policy activity_read_visible on public.activity_events for select to authenticated using (visibility='public' or actor_id=auth.uid());
create policy activity_insert_self on public.activity_events for insert to authenticated with check (actor_id=auth.uid());
create policy notifications_read_self on public.notifications for select to authenticated using (recipient_id=auth.uid());
create policy notifications_update_self on public.notifications for update to authenticated using (recipient_id=auth.uid()) with check (recipient_id=auth.uid());

-- Helpful reporting views. They aggregate delivery-level events for analytics.
create or replace view public.v_cricket_innings_scorecard
with (security_invoker=true) as
select i.id as innings_id, i.match_id, i.innings_number, i.batting_team_side,
       coalesce(sum(d.batter_runs + d.extra_runs),0)::integer as calculated_runs,
       count(*) filter (where d.is_wicket)::integer as calculated_wickets,
       count(*) filter (where d.is_legal_ball)::integer as calculated_legal_balls,
       count(distinct d.bowler_id) filter (where d.bowler_id is not null)::integer as bowlers_used
from public.match_innings i
left join public.cricket_deliveries d on d.innings_id=i.id
group by i.id;

commit;
