-- SKOR 2.0 — cricket scoring, team directory and player rosters.
-- Apply after 001_initial_schema.sql and 002_demo_auth_shared_matches.sql.
-- Safe to re-run; existing profiles, matches and scoring rows are preserved.
begin;

-- Break the teams <-> team_members RLS cycle in the original starter schema.
-- Remove the old participant-management policy that queried matches while
-- matches visibility queried participants (the circular RLS bug fixed earlier).
drop policy if exists participants_manage_by_match_creator on public.match_participants;
drop policy if exists teams_read_public_or_member on public.teams;
create policy teams_read_public_or_creator on public.teams
  for select to authenticated using (is_public = true or created_by = auth.uid());

drop policy if exists team_members_read_authenticated on public.team_members;
create policy team_members_read_authenticated on public.team_members
  for select to authenticated using (true);

drop policy if exists team_members_join_self on public.team_members;
create policy team_members_join_self on public.team_members
  for insert to authenticated with check (
    (user_id = auth.uid() and member_role = 'player')
    or exists (select 1 from public.teams t where t.id = team_id and t.created_by = auth.uid())
  );

-- Persist current batters and bowler so scoring can resume on another device.
alter table public.match_innings
  add column if not exists striker_id uuid references public.user_profiles(id),
  add column if not exists non_striker_id uuid references public.user_profiles(id),
  add column if not exists bowler_id uuid references public.user_profiles(id),
  add column if not exists target_runs integer,
  add column if not exists innings_note text;

create index if not exists cricket_deliveries_recorded_by_idx
  on public.cricket_deliveries(recorded_by, created_at desc);

-- Public scorecard reads; writes are performed only by guarded SECURITY DEFINER RPCs.
drop policy if exists innings_read_authenticated on public.match_innings;
drop policy if exists innings_read_public_match on public.match_innings;
create policy innings_read_public_match on public.match_innings
  for select to authenticated using (
    exists (select 1 from public.matches m where m.id = match_id and
      (m.visibility = 'public' or m.created_by = auth.uid()))
  );

drop policy if exists deliveries_read_public_match on public.cricket_deliveries;
create policy deliveries_read_public_match on public.cricket_deliveries
  for select to authenticated using (
    exists (
      select 1 from public.match_innings i join public.matches m on m.id = i.match_id
      where i.id = innings_id and (m.visibility = 'public' or m.created_by = auth.uid())
    )
  );

-- Teams are publicly discoverable to signed-in SKOR users.
grant usage on schema public to authenticated;
grant select, insert, update on public.teams to authenticated;
grant select, insert, update on public.user_profiles to authenticated;
grant select, insert, update on public.user_private to authenticated;
grant select, insert, update on public.matches to authenticated;
grant select, insert on public.match_participants to authenticated;
grant select, insert on public.activity_events to authenticated;
grant select, insert, delete on public.team_members to authenticated;
grant select on public.user_profiles, public.sports to authenticated;
grant select on public.matches, public.match_innings, public.cricket_deliveries to authenticated;
grant update on public.matches to authenticated;

-- Start (or resume) an innings. Only the match creator can call this.
create or replace function public.skor_start_innings(
  p_match_id uuid,
  p_batting_side text,
  p_striker_id uuid,
  p_non_striker_id uuid,
  p_bowler_id uuid,
  p_innings_number smallint default 1
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_match public.matches%rowtype; v_innings_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then raise exception 'Match not found'; end if;
  if v_match.created_by <> auth.uid() then raise exception 'Only the match creator can start or manage scoring'; end if;
  if v_match.status = 'completed' then raise exception 'This match is already completed'; end if;
  if p_innings_number not in (1,2) then raise exception 'Only two innings are supported'; end if;
  if exists(select 1 from public.match_innings where match_id=p_match_id and innings_number=p_innings_number) then raise exception 'This innings already exists. Resume the existing scorecard instead.'; end if;
  if p_innings_number=2 and not exists(select 1 from public.match_innings where match_id=p_match_id and innings_number=1 and is_completed=true) then raise exception 'Complete the first innings before starting the chase'; end if;
  if p_innings_number=2 and exists(select 1 from public.match_innings where match_id=p_match_id and innings_number=1 and batting_team_side=p_batting_side) then raise exception 'The second innings must be played by the opposing team'; end if;
  if p_batting_side not in ('A','B') then raise exception 'Choose a valid batting team'; end if;
  if p_striker_id is null or p_non_striker_id is null or p_bowler_id is null then
    raise exception 'Select both opening batters and the opening bowler';
  end if;
  if p_striker_id = p_non_striker_id then raise exception 'Opening batters must be different players'; end if;
  if not exists(select 1 from public.user_profiles where id=p_striker_id)
    or not exists(select 1 from public.user_profiles where id=p_non_striker_id)
    or not exists(select 1 from public.user_profiles where id=p_bowler_id) then
    raise exception 'One or more selected players are no longer available';
  end if;
  -- If saved teams are attached to the fixture, the XI must come from their rosters.
  if (p_batting_side='A' and v_match.team_a_id is not null) then
    if not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_striker_id)
      or not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_non_striker_id) then
      raise exception 'Opening batters must belong to %', v_match.team_a_name;
    end if;
  elsif (p_batting_side='B' and v_match.team_b_id is not null) then
    if not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_striker_id)
      or not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_non_striker_id) then
      raise exception 'Opening batters must belong to %', v_match.team_b_name;
    end if;
  end if;
  if (p_batting_side='A' and v_match.team_b_id is not null and not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_bowler_id))
    or (p_batting_side='B' and v_match.team_a_id is not null and not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_bowler_id)) then
    raise exception 'Opening bowler must belong to the opposing team roster';
  end if;
  insert into public.match_innings(match_id, innings_number, batting_team_side, started_at,
    striker_id, non_striker_id, bowler_id, target_runs)
  values(p_match_id,p_innings_number,p_batting_side,now(),p_striker_id,p_non_striker_id,p_bowler_id,
    case when p_innings_number=2 then
      (select total_runs + 1 from public.match_innings where match_id=p_match_id and innings_number=1)
    else null end);
  select id into v_innings_id from public.match_innings where match_id=p_match_id and innings_number=p_innings_number;
  update public.matches set status='live' where id=p_match_id;
  return v_innings_id;
end;
$$;

-- Record one delivery atomically, derive totals from the event stream, and
-- reject all scoring writes unless the caller created the match.
create or replace function public.skor_record_delivery(
  p_match_id uuid,
  p_innings_id uuid,
  p_striker_id uuid,
  p_non_striker_id uuid,
  p_bowler_id uuid,
  p_batter_runs integer default 0,
  p_extra_type text default null,
  p_extra_runs integer default 0,
  p_is_wicket boolean default false,
  p_wicket_type text default null,
  p_dismissed_player_id uuid default null,
  p_next_batter_id uuid default null,
  p_commentary text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_match public.matches%rowtype; v_innings public.match_innings%rowtype;
  v_seq integer; v_over smallint; v_ball smallint; v_legal boolean;
  v_total integer; v_wickets integer; v_legal_balls integer;
  v_striker uuid; v_non uuid; v_bowler uuid; v_swap uuid;
  v_runs integer; v_completed boolean;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Match not found'; end if;
  if v_match.created_by <> auth.uid() then raise exception 'Read-only scorecard: only the match creator can score'; end if;
  select * into v_innings from public.match_innings where id=p_innings_id and match_id=p_match_id for update;
  if not found then raise exception 'Innings not found'; end if;
  if v_innings.is_completed then raise exception 'This innings is already complete'; end if;
  if p_batter_runs not between 0 and 6 or p_extra_runs < 0 then raise exception 'Invalid run value'; end if;
  if p_striker_id is null or p_non_striker_id is null or p_bowler_id is null or p_striker_id=p_non_striker_id then raise exception 'Select two different batters and a bowler'; end if;
  if not exists(select 1 from public.user_profiles where id=p_striker_id) or not exists(select 1 from public.user_profiles where id=p_non_striker_id) or not exists(select 1 from public.user_profiles where id=p_bowler_id) then raise exception 'Selected player not found'; end if;
  if p_extra_type is not null and p_extra_type not in ('wide','no_ball','bye','leg_bye','penalty') then raise exception 'Invalid extra type'; end if;
  if p_is_wicket and (p_wicket_type is null or p_dismissed_player_id is null or (v_innings.wickets < 9 and p_next_batter_id is null)) then raise exception 'Select the dismissal type, dismissed batter and incoming batter'; end if;
  if p_is_wicket and p_dismissed_player_id not in (p_striker_id,p_non_striker_id) then raise exception 'Dismissed player must be one of the active batters'; end if;
  if p_is_wicket and p_next_batter_id is not null and p_next_batter_id in (p_striker_id,p_non_striker_id) then raise exception 'Incoming batter must be a different player'; end if;
  if p_is_wicket and p_next_batter_id is not null and not exists(select 1 from public.user_profiles where id=p_next_batter_id) then raise exception 'Incoming batter not found'; end if;
  if p_extra_type in ('wide','no_ball') and p_extra_runs < 1 then raise exception 'Wide and no-ball deliveries must include at least one extra run'; end if;
  if (v_innings.batting_team_side='A' and v_match.team_a_id is not null and
      (not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_striker_id)
       or not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_non_striker_id)
       or (p_is_wicket and p_next_batter_id is not null and not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_next_batter_id))))
    or (v_innings.batting_team_side='B' and v_match.team_b_id is not null and
      (not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_striker_id)
       or not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_non_striker_id)
       or (p_is_wicket and p_next_batter_id is not null and not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_next_batter_id)))) then
    raise exception 'Batters must belong to the batting team roster';
  end if;
  if (v_innings.batting_team_side='A' and v_match.team_b_id is not null and not exists(select 1 from public.team_members where team_id=v_match.team_b_id and user_id=p_bowler_id))
    or (v_innings.batting_team_side='B' and v_match.team_a_id is not null and not exists(select 1 from public.team_members where team_id=v_match.team_a_id and user_id=p_bowler_id)) then
    raise exception 'Bowler must belong to the bowling team roster';
  end if;
  if p_is_wicket and p_wicket_type not in ('bowled','caught','lbw','run_out','stumped','hit_wicket','retired_out','obstructing_field') then raise exception 'Invalid wicket type'; end if;

  v_legal := coalesce(p_extra_type,'') not in ('wide','no_ball');
  v_runs := p_batter_runs + p_extra_runs;
  select count(*)+1 into v_seq from public.cricket_deliveries where innings_id=p_innings_id;
  v_over := (v_innings.legal_balls / 6)::smallint;
  v_ball := (v_innings.legal_balls % 6 + 1)::smallint;

  insert into public.cricket_deliveries(innings_id,sequence_number,over_number,ball_in_over,
    striker_id,non_striker_id,bowler_id,batter_runs,extra_type,extra_runs,is_legal_ball,
    is_wicket,wicket_type,dismissed_player_id,commentary,recorded_by)
  values(p_innings_id,v_seq,v_over,v_ball,p_striker_id,p_non_striker_id,
    p_bowler_id,p_batter_runs,p_extra_type,p_extra_runs,v_legal,p_is_wicket,
    p_wicket_type,p_dismissed_player_id,nullif(p_commentary,''),auth.uid());

  v_total := v_innings.total_runs + v_runs;
  v_wickets := v_innings.wickets + case when p_is_wicket then 1 else 0 end;
  v_legal_balls := v_innings.legal_balls + case when v_legal then 1 else 0 end;
  v_striker := p_striker_id; v_non := p_non_striker_id; v_bowler := p_bowler_id;

  -- Strike rotates on odd completed runs (including byes/leg-byes), then at over end.
  if mod(v_runs,2)=1 then v_swap:=v_striker; v_striker:=v_non; v_non:=v_swap; end if;
  if p_is_wicket then
    if p_dismissed_player_id=v_striker then v_striker:=p_next_batter_id;
    else v_non:=p_next_batter_id; end if;
  end if;
  if v_legal and mod(v_legal_balls,6)=0 then v_swap:=v_striker; v_striker:=v_non; v_non:=v_swap; end if;
  v_completed := v_wickets >= 10 or v_legal_balls >= coalesce(v_match.overs_per_innings,20)*6
    or (v_innings.innings_number=2 and v_innings.target_runs is not null and v_total >= v_innings.target_runs);

  update public.match_innings set total_runs=v_total,wickets=v_wickets,legal_balls=v_legal_balls,
    striker_id=v_striker,non_striker_id=v_non,is_completed=v_completed,
    completed_at=case when v_completed then now() else null end
  where id=p_innings_id;

  if v_innings.batting_team_side='A' then
    update public.matches set score_a=v_total,wickets_a=v_wickets,
      overs_a=(v_legal_balls/6)::integer + ((v_legal_balls%6)::numeric/10),
      status=case when v_completed and v_innings.innings_number=2 then 'completed' else 'live' end
    where id=p_match_id;
  else
    update public.matches set score_b=v_total,wickets_b=v_wickets,
      overs_b=(v_legal_balls/6)::integer + ((v_legal_balls%6)::numeric/10),
      status=case when v_completed and v_innings.innings_number=2 then 'completed' else 'live' end
    where id=p_match_id;
  end if;
  return jsonb_build_object('total_runs',v_total,'wickets',v_wickets,'legal_balls',v_legal_balls,
    'is_completed',v_completed,'striker_id',v_striker,'non_striker_id',v_non,
    'over_number',v_over,'ball_in_over',v_ball,'delivery_id',(select id from public.cricket_deliveries where innings_id=p_innings_id and sequence_number=v_seq));
end;
$$;

-- Only the match creator can undo the latest delivery. Rebuild innings totals from
-- remaining delivery events to preserve the event-sourced source of truth.
create or replace function public.skor_undo_last_delivery(p_match_id uuid,p_innings_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_match public.matches%rowtype; v_last public.cricket_deliveries%rowtype;
  v_runs integer; v_wickets integer; v_balls integer;
begin
  select * into v_match from public.matches where id=p_match_id for update;
  if not found or v_match.created_by <> auth.uid() then raise exception 'Only the match creator can undo scoring'; end if;
  select * into v_last from public.cricket_deliveries where innings_id=p_innings_id order by sequence_number desc limit 1 for update;
  if not found then raise exception 'There is no delivery to undo'; end if;
  delete from public.cricket_deliveries where id=v_last.id;
  select coalesce(sum(batter_runs+extra_runs),0),count(*) filter(where is_wicket),count(*) filter(where is_legal_ball)
    into v_runs,v_wickets,v_balls from public.cricket_deliveries where innings_id=p_innings_id;
  update public.match_innings set total_runs=v_runs,wickets=v_wickets,legal_balls=v_balls,
    is_completed=false,completed_at=null,striker_id=null,non_striker_id=null where id=p_innings_id;
  if (select batting_team_side from public.match_innings where id=p_innings_id)='A' then
    update public.matches set score_a=v_runs,wickets_a=v_wickets,
      overs_a=(v_balls/6)::integer + ((v_balls%6)::numeric/10),status='live' where id=p_match_id;
  else
    update public.matches set score_b=v_runs,wickets_b=v_wickets,
      overs_b=(v_balls/6)::integer + ((v_balls%6)::numeric/10),status='live' where id=p_match_id;
  end if;
  return jsonb_build_object('total_runs',v_runs,'wickets',v_wickets,'legal_balls',v_balls);
end;
$$;

revoke all on function public.skor_start_innings(uuid,text,uuid,uuid,uuid,smallint) from public;
revoke all on function public.skor_record_delivery(uuid,uuid,uuid,uuid,uuid,integer,text,integer,boolean,text,uuid,uuid,text) from public;
revoke all on function public.skor_undo_last_delivery(uuid,uuid) from public;
grant execute on function public.skor_start_innings(uuid,text,uuid,uuid,uuid,smallint) to authenticated;
grant execute on function public.skor_record_delivery(uuid,uuid,uuid,uuid,uuid,integer,text,integer,boolean,text,uuid,uuid,text) to authenticated;
grant execute on function public.skor_undo_last_delivery(uuid,uuid) to authenticated;

-- Realtime scorecard and team directory feeds.
do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_innings') then alter publication supabase_realtime add table public.match_innings; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='cricket_deliveries') then alter publication supabase_realtime add table public.cricket_deliveries; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='teams') then alter publication supabase_realtime add table public.teams; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_profiles') then alter publication supabase_realtime add table public.user_profiles; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='team_members') then alter publication supabase_realtime add table public.team_members; end if;
end $$;

commit;
