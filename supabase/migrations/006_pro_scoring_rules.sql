-- SKOR 2.0: professional cricket scoring rules (MCC strike rotation on extras,
-- over-end bowler change sync, strike swap and undo state restoration).
-- Apply after migrations 001–005. Safe to re-run.
begin;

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
  v_runs integer; v_physical_runs integer; v_completed boolean;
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
  if p_is_wicket and (p_wicket_type is null or p_dismissed_player_id is null) then raise exception 'Select the dismissal type and dismissed batter'; end if;
  if p_is_wicket and p_dismissed_player_id not in (p_striker_id,p_non_striker_id) then raise exception 'Dismissed player must be one of the active batters'; end if;
  if p_is_wicket and p_next_batter_id is not null and p_next_batter_id in (p_striker_id,p_non_striker_id) then raise exception 'Incoming batter must be a different player'; end if;
  if p_is_wicket and p_next_batter_id is not null and not exists(select 1 from public.user_profiles where id=p_next_batter_id) then raise exception 'Incoming batter not found'; end if;
  if p_extra_type in ('wide','no_ball') and p_extra_runs < 1 then raise exception 'Wide and no-ball deliveries must include at least one extra run'; end if;
  if p_is_wicket and p_wicket_type not in ('bowled','caught','lbw','run_out','stumped','hit_wicket','retired_out','obstructing_field') then raise exception 'Invalid wicket type'; end if;

  v_legal := coalesce(p_extra_type,'') not in ('wide','no_ball');
  v_runs := p_batter_runs + p_extra_runs;
  v_physical_runs := p_batter_runs + case
    when p_extra_type in ('wide','no_ball') then greatest(0, p_extra_runs - 1)
    else p_extra_runs
  end;

  select coalesce(max(sequence_number), 0) + 1 into v_seq from public.cricket_deliveries where innings_id=p_innings_id;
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

  -- Rotate strike on odd physical runs completed by the batters (excluding the 1-run wide/no-ball penalty).
  if mod(v_physical_runs, 2) = 1 then v_swap:=v_striker; v_striker:=v_non; v_non:=v_swap; end if;
  if p_is_wicket then
    if p_dismissed_player_id=v_striker then v_striker:=p_next_batter_id;
    else v_non:=p_next_batter_id; end if;
  end if;
  if v_legal and mod(v_legal_balls, 6) = 0 then v_swap:=v_striker; v_striker:=v_non; v_non:=v_swap; end if;

  v_completed := v_wickets >= 10
    or (p_is_wicket and p_next_batter_id is null)
    or v_legal_balls >= coalesce(v_match.overs_per_innings, 20) * 6
    or (v_innings.innings_number = 2 and v_innings.target_runs is not null and v_total >= v_innings.target_runs);

  update public.match_innings set total_runs=v_total,wickets=v_wickets,legal_balls=v_legal_balls,
    striker_id=v_striker,non_striker_id=v_non,bowler_id=v_bowler,is_completed=v_completed,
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
    'is_completed',v_completed,'striker_id',v_striker,'non_striker_id',v_non,'bowler_id',v_bowler,
    'over_number',v_over,'ball_in_over',v_ball);
end;
$$;

create or replace function public.skor_undo_last_delivery(p_match_id uuid, p_innings_id uuid)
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
    is_completed=false,completed_at=null,
    striker_id=v_last.striker_id,non_striker_id=v_last.non_striker_id,bowler_id=v_last.bowler_id
  where id=p_innings_id;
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

create or replace function public.skor_set_active_players(
  p_match_id uuid,
  p_innings_id uuid,
  p_striker_id uuid,
  p_non_striker_id uuid,
  p_bowler_id uuid
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_match public.matches%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found or v_match.created_by <> auth.uid() then raise exception 'Only the match creator can update active players'; end if;
  update public.match_innings
    set striker_id = coalesce(p_striker_id, striker_id),
        non_striker_id = coalesce(p_non_striker_id, non_striker_id),
        bowler_id = coalesce(p_bowler_id, bowler_id)
  where id = p_innings_id and match_id = p_match_id;
end;
$$;

revoke all on function public.skor_set_active_players(uuid,uuid,uuid,uuid,uuid) from public;
grant execute on function public.skor_set_active_players(uuid,uuid,uuid,uuid,uuid) to authenticated;

do $$ begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_playing_xi') then
    alter publication supabase_realtime add table public.match_playing_xi;
  end if;
end $$;

commit;
