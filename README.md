# SKOR 2.0 — Cricket Community & Live Scoring

A responsive sports-community app built with Next.js 15, React 19, TypeScript, Framer Motion and Supabase.

## Included in this update

- Persistent demo-OTP sign-in (`123456`) using Supabase Anonymous Auth.
- Public SKOR player directory; phone numbers remain in `user_private` and are not exposed.
- Cricket team creation, public team directory and roster management using existing SKOR profiles.
- Match creation with optional saved-team selection and team-roster-aware playing XI selection.
- Ball-by-ball scoring for dot balls, 1–3 runs, fours, sixes, wides, no-balls, byes, leg-byes and wickets.
- Two innings, target tracking, strike rotation, over progression and score summaries.
- Batting and bowling scorecards, extras, innings selector and recent-ball timeline.
- Animated four, six and wicket moments.
- Supabase Realtime refresh for public scorecards, teams and community directory.
- Database-enforced scorer permissions: only `matches.created_by` can start innings, record deliveries or undo the latest delivery. Other signed-in users have spectator-only scorecards.
- SQL event log (`cricket_deliveries`) is the scoring source of truth; aggregate innings and match totals are updated atomically by database functions.

## Requirements

- Node.js 20+
- A Supabase project with the SKOR base schema

## 1. Configure Supabase

Enable **Authentication → Sign In / Providers → Anonymous Sign-Ins**. The current OTP is a testing-only code (`123456`); it does not verify phone ownership and must not be used for a public production launch.

### Apply migrations in order

For a fresh project, run all three SQL files in the Supabase SQL Editor:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_demo_auth_shared_matches.sql`
3. `supabase/migrations/003_cricket_scoring_teams.sql`

If migrations 001 and 002 have already been applied to your existing SKOR project, run **only migration 003**. It is designed to be re-runnable and preserves existing profiles, teams, matches and score data.

Migration 003:
- Removes the old cross-table participant policy that caused the matches RLS recursion.
- Removes the team/team-member RLS cycle.
- Adds persistent batter/bowler state to innings.
- Adds creator-guarded `skor_start_innings`, `skor_record_delivery` and `skor_undo_last_delivery` database functions.
- Adds the Realtime publication tables for innings, deliveries and team directory changes.

## 2. Configure environment variables

Copy `.env.example` to `.env.local`, then enter your Supabase project URL and publishable key:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
NEXT_PUBLIC_APP_MODE=supabase
```

Do not put a Supabase service-role key or Twilio Auth Token in frontend environment variables.

## 3. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## 4. Validate and build

```bash
npm run validate:cricket
npm run lint
npm run build
```

`validate:cricket` performs static checks on the new scoring RPCs, authorization guards, RLS policy changes, Realtime setup and UI integration. A full production validation also requires applying migration 003 to the target Supabase project and testing with two separate signed-in accounts.

## 5. Suggested end-to-end test

1. Sign in as Account A and create a profile.
2. Create a cricket team and add existing SKOR players to its roster.
3. Create a match and select the saved teams.
4. Open the match scorecard, select the opening batters and bowler, then start innings one.
5. Record dot, 1, 2, 3, four, six, wide, no-ball, bye, leg-bye and a wicket with an incoming batter.
6. Confirm the total, wickets, legal-ball count, batter figures and bowler figures.
7. Finish innings one and start innings two. Confirm target and chase status.
8. Sign in as Account B in another browser. Open the same public match and verify the scorecard updates without exposing scoring controls.
9. Attempt to call the scoring RPC from Account B; it must fail with the creator-only permission message.
10. Use Undo as Account A and verify the last delivery is removed and totals recalculate.

## Data model

The app uses the normalized `auth.users`, `user_profiles`, `user_private`, `sports`, `teams`, `team_members`, `matches`, `match_participants`, `match_innings` and `cricket_deliveries` tables. The delivery event table is the source of truth for ball-by-ball scoring. Phone numbers are kept separate from public profiles.

## Known scope / follow-up work

This is the first complete grassroots scoring workflow, not yet a replacement for every professional scoring edge case. Follow-up work before official tournament use should include retired-hurt handling, penalty runs, manual innings declaration, bowler change prompts at over boundaries, detailed fall-of-wicket/partnership reports, scorer transfer, scorecard correction history, concurrency conflict handling and independent scorebook reconciliation. Review competition rules and validate all edge cases with real scorers.

The demo OTP is not real phone authentication. Integrate a verified SMS provider and abuse protection before opening SKOR to the public.


## Update 004 — match ownership, playing XI and player profiles

Apply `supabase/migrations/004_match_owner_and_playing_xi.sql` after migrations 001–003. It adds creator-only match deletion and a persisted `match_playing_xi` table. The match scorer UI now checks the authenticated Supabase user against `matches.created_by`; player profiles open a career summary from recorded deliveries; and match setup requires two saved teams and lets the creator confirm both XIs before the first innings.

After applying the migration, run `npm run validate:cricket`, `npm run lint`, and `npm run build`. Test with two separate authenticated SKOR accounts: the creator must see scorer/delete controls, while the other account must see a read-only scorecard.
