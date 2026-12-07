-- SKOR 2.0: match ownership controls and persisted playing XIs.
-- Apply after migrations 001, 002 and 003. Safe to re-run.
begin;

-- A match creator can remove their own match; no other authenticated user can.
drop policy if exists matches_delete_creator on public.matches;
create policy matches_delete_creator on public.matches
  for delete to authenticated using (created_by = auth.uid());

-- Persist the selected XI independently of the team roster. This allows a
-- club to retain its full squad while each fixture records its actual XI.
create table if not exists public.match_playing_xi (
  match_id uuid not null references public.matches(id) on delete cascade,
  team_side text not null check (team_side in ('A','B')),
  user_id uuid not null references public.user_profiles(id) on delete restrict,
  batting_order smallint not null check (batting_order between 1 and 11),
  selected_at timestamptz not null default now(),
  primary key (match_id, user_id),
  unique (match_id, team_side, batting_order)
);
create index if not exists match_playing_xi_team_idx
  on public.match_playing_xi(match_id, team_side, batting_order);

alter table public.match_playing_xi enable row level security;
drop policy if exists match_playing_xi_read_public on public.match_playing_xi;
create policy match_playing_xi_read_public on public.match_playing_xi
  for select to authenticated using (
    exists (select 1 from public.matches m where m.id = match_id and
      (m.visibility = 'public' or m.created_by = auth.uid()))
  );
drop policy if exists match_playing_xi_insert_creator on public.match_playing_xi;
create policy match_playing_xi_insert_creator on public.match_playing_xi
  for insert to authenticated with check (
    exists (select 1 from public.matches m where m.id = match_id and m.created_by = auth.uid())
    and exists (
      select 1 from public.matches m
      join public.team_members tm on tm.team_id = case when team_side='A' then m.team_a_id else m.team_b_id end
      where m.id=match_playing_xi.match_id and tm.user_id=match_playing_xi.user_id and (case when match_playing_xi.team_side='A' then tm.team_id=m.team_a_id else tm.team_id=m.team_b_id end)
    )
  );
drop policy if exists match_playing_xi_delete_creator on public.match_playing_xi;
create policy match_playing_xi_delete_creator on public.match_playing_xi
  for delete to authenticated using (
    exists (select 1 from public.matches m where m.id = match_id and m.created_by = auth.uid())
  );
grant select, insert, delete on public.match_playing_xi to authenticated;
grant delete on public.matches to authenticated;

commit;
