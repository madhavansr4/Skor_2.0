import fs from 'node:fs';
import assert from 'node:assert/strict';

const migration = fs.readFileSync('supabase/migrations/003_cricket_scoring_teams.sql', 'utf8');
const ui = fs.readFileSync('src/components/CricketWorkspace.tsx', 'utf8');
const app = fs.readFileSync('src/components/SkorApp.tsx', 'utf8');
const schema = fs.readFileSync('supabase/migrations/001_initial_schema.sql', 'utf8');
const ownerMigration = fs.readFileSync('supabase/migrations/004_match_owner_and_playing_xi.sql', 'utf8');

for (const fn of ['skor_start_innings', 'skor_record_delivery', 'skor_undo_last_delivery']) {
  assert.ok(migration.includes(`function public.${fn}`), `Missing ${fn} database function`);
}
assert.match(migration, /v_match\.created_by <> auth\.uid\(\)/, 'Scoring RPC must enforce match creator');
assert.match(migration, /p_extra_type.*wide.*no_ball/s, 'Extras validation must include wide and no-ball');
assert.match(migration, /v_legal := coalesce\(p_extra_type,''\) not in \('wide','no_ball'\)/, 'Wide and no-ball must be illegal deliveries');
assert.match(migration, /alter publication supabase_realtime add table public\.cricket_deliveries/, 'Deliveries must be in Realtime publication');
assert.match(migration, /alter publication supabase_realtime add table public\.user_profiles/, 'Community directory must be in Realtime publication');
assert.match(migration, /drop policy if exists participants_manage_by_match_creator/, 'Old recursive participant policy must be removed');
assert.match(migration, /create policy teams_read_public_or_creator/, 'Teams policy must avoid team-member recursion');
assert.match(migration, /grant execute on function public\.skor_record_delivery[\s\S]*to authenticated/, 'Scoring RPC must be callable by authenticated SKOR users');
assert.match(ui, /Spectator mode/, 'Spectator-only UI must be present');
assert.match(ui, /CONFIRM WICKET/, 'Wicket workflow must be present');
assert.match(ui, /run-four/, 'Four animation style must be wired');
assert.match(ui, /run-six/, 'Six animation style must be wired');
assert.match(ui, /cw-moment/, 'Scoring celebration overlay must be present');
assert.match(ui, /team_members/, 'Team roster integration must be present');
assert.match(ui, /user_profiles/, 'Community player directory must be present');
assert.match(app, /mode="score"/, 'Scorecard route must be integrated');
assert.match(app, /mode="teams"/, 'Teams route must be integrated');
assert.match(app, /mode="community"/, 'Community route must be integrated');
assert.match(app, /mode="players"/, 'Players route must be integrated');
assert.match(ui, /supabase\.auth\.getUser\(\)/, 'Scorer ownership must use the authenticated Supabase user');
assert.match(ui, /creatorId === authUserId/, 'Scorer UI must compare match creator with authenticated user');
assert.match(ui, /DELETE MATCH/, 'Creator must have a delete match control');
assert.match(ui, /match_playing_xi/, 'Playing XI must persist per match');
assert.match(ui, /VIEW STATS/, 'Player directory must open player statistics');
assert.match(ownerMigration, /matches_delete_creator/, 'Match deletion must be creator-only');
assert.match(ownerMigration, /create table if not exists public\.match_playing_xi/, 'Playing XI table must exist');
assert.match(schema, /create table if not exists public\.cricket_deliveries/, 'Base delivery event table must exist');

console.log('SKOR cricket module static validation passed.');
console.log('Validated: creator-only scoring RPCs, owner delete policy, persisted playing XI, extras/ball legality, Realtime, scorecard UI, player stats, team roster and community directory.');
console.log('Note: apply migration 003 and run two-account Supabase integration tests before production use.');
