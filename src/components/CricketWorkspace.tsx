"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Award, ChevronDown, Crown, Plus, Search, ShieldCheck, Undo2, Users, X, Zap } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import type { Match } from "@/lib/types";

type Mode = "score" | "teams" | "community" | "players";
type Player = { id: string; profile_name: string; full_name: string | null; city: string | null; avatar_path?: string | null };
type Team = { id: string; name: string; short_name: string | null; home_city: string | null; created_by: string; created_at: string };
type Innings = { id: string; match_id: string; innings_number: number; batting_team_side: "A" | "B"; total_runs: number; wickets: number; legal_balls: number; is_completed: boolean; striker_id: string | null; non_striker_id: string | null; bowler_id: string | null; target_runs: number | null };
type Delivery = { id: string; innings_id: string; sequence_number: number; over_number: number; ball_in_over: number; striker_id: string | null; bowler_id: string | null; batter_runs: number; extra_type: string | null; extra_runs: number; is_legal_ball: boolean; is_wicket: boolean; wicket_type: string | null; dismissed_player_id: string | null; created_at: string };

const wicketTypes = ["bowled", "caught", "lbw", "run_out", "stumped", "hit_wicket", "retired_out"];
const extraTypes = ["wide", "no_ball", "bye", "leg_bye", "penalty"] as const;
const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

export default function CricketWorkspace({ mode, match, userId, onBack, onToast }: { mode: Mode; match: Match | null; userId: string; onBack?: () => void; onToast: (message: string) => void }) {
  const supabase = getSupabase();
  const toastRef = useRef(onToast);
  useEffect(() => { toastRef.current = onToast; }, [onToast]);
  const report = useCallback((message: string) => toastRef.current(message), []);
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamMembers, setTeamMembers] = useState<Record<string, string[]>>({});
  const [query, setQuery] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamCity, setTeamCity] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [innings, setInnings] = useState<Innings[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [allDeliveries, setAllDeliveries] = useState<Delivery[]>([]);
  const [scorecardInningsId, setScorecardInningsId] = useState<string | null>(null);
  const [activeInnings, setActiveInnings] = useState<Innings | null>(null);
  const [battingSide, setBattingSide] = useState<"A" | "B">("A");
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  const [extraType, setExtraType] = useState<(typeof extraTypes)[number] | "none">("none");
  const [extraRuns, setExtraRuns] = useState(1);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [wicketType, setWicketType] = useState("bowled");
  const [dismissed, setDismissed] = useState("");
  const [replacement, setReplacement] = useState("");
  const [saving, setSaving] = useState(false);
  const [moment, setMoment] = useState("");

  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [playingXIA, setPlayingXIA] = useState<string[]>([]);
  const [playingXIB, setPlayingXIB] = useState<string[]>([]);
  const [xiInitialized, setXiInitialized] = useState(false);
  const [playerDeliveries, setPlayerDeliveries] = useState<Delivery[]>([]);
  // Use the authenticated Supabase identity, not a cached profile/display value, for ownership.
  const canScore = Boolean(match && authUserId && creatorId && creatorId === authUserId);

  const loadDirectory = useCallback(async () => {
    if (!supabase) return;
    const [p, t, tm] = await Promise.all([
      supabase.from("user_profiles").select("id,profile_name,full_name,city,avatar_path").eq("is_public", true).order("profile_name"),
      supabase.from("teams").select("id,name,short_name,home_city,created_by,created_at").eq("sport_id", "cricket").eq("is_public", true).order("created_at", { ascending: false }),
      supabase.from("team_members").select("team_id,user_id")
    ]);
    if (p.error) report(`Players: ${p.error.message}`);
    if (t.error) report(`Teams: ${t.error.message}`);
    setPlayers((p.data || []) as Player[]);
    setTeams((t.data || []) as Team[]);
    const grouped: Record<string, string[]> = {};
    (tm.data || []).forEach((r: { team_id: string; user_id: string }) => { (grouped[r.team_id] ||= []).push(r.user_id); });
    setTeamMembers(grouped);
  }, [supabase]);

  const loadScorecard = useCallback(async () => {
    if (!supabase || !match?.id) return;
    const [{ data: authData, error: authError }, m, i] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("matches").select("id,created_by").eq("id", match.id).single(),
      supabase.from("match_innings").select("*").eq("match_id", match.id).order("innings_number")
    ]);
    if (authError) { report(`Session check failed: ${authError.message}`); return; }
    setAuthUserId(authData.user?.id || null);
    if (authData.user?.id && authData.user.id !== userId) report("Your active Supabase session does not match the loaded SKOR profile. Sign out and sign in with the account that created this match.");
    if (m.error) { report(m.error.message); return; }
    setCreatorId(m.data.created_by);
    const { data: xiRows, error: xiError } = await supabase.from("match_playing_xi").select("team_side,user_id").eq("match_id", match.id);
    if (xiError && !xiError.message.toLowerCase().includes("match_playing_xi")) report(`Playing XI: ${xiError.message}`);
    if (xiRows) {
      setPlayingXIA(xiRows.filter((x:any) => x.team_side === "A").map((x:any) => x.user_id));
      setPlayingXIB(xiRows.filter((x:any) => x.team_side === "B").map((x:any) => x.user_id));
      setXiInitialized(true);
    }
    const inningsRows = (i.data || []) as Innings[];
    setInnings(inningsRows);
    const active = [...inningsRows].reverse().find(x => !x.is_completed) || inningsRows[inningsRows.length - 1] || null;
    setActiveInnings(active);
    if (active) {
      setScorecardInningsId(active.id);
      setStriker(active.striker_id || ""); setNonStriker(active.non_striker_id || ""); setBowler(active.bowler_id || "");
      const d = await supabase.from("cricket_deliveries").select("*").in("innings_id", inningsRows.map(x => x.id)).order("sequence_number", { ascending: true });
      if (d.error) report(d.error.message); else {
        const rows = (d.data || []) as Delivery[];
        setAllDeliveries(rows);
        setDeliveries(rows.filter(x => x.innings_id === active.id).slice(-120));
      }
    } else { setDeliveries([]); setAllDeliveries([]); setScorecardInningsId(null); }
  }, [supabase, match?.id, report]);

  useEffect(() => { void loadDirectory(); }, [loadDirectory]);
  useEffect(() => { setXiInitialized(false); setPlayingXIA([]); setPlayingXIB([]); }, [match?.id]);
  useEffect(() => {
    if (!match?.id || xiInitialized || !match.teamAId || !match.teamBId) return;
    const a = teamMembers[match.teamAId] || [];
    const b = teamMembers[match.teamBId] || [];
    if (a.length || b.length) {
      setPlayingXIA(a.slice(0, 11)); setPlayingXIB(b.slice(0, 11)); setXiInitialized(true);
    }
  }, [match?.id, match?.teamAId, match?.teamBId, teamMembers, xiInitialized]);
  useEffect(() => { if (mode === "score") void loadScorecard(); }, [mode, loadScorecard]);
  useEffect(() => {
    if (!moment) return;
    const timer = window.setTimeout(() => setMoment(""), 1350);
    return () => window.clearTimeout(timer);
  }, [moment]);

  useEffect(() => {
    if (!supabase || !match?.id || mode !== "score") return;
    const channel = supabase.channel(`skor-score-${match.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "match_innings", filter: `match_id=eq.${match.id}` }, () => { void loadScorecard(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "cricket_deliveries" }, () => { void loadScorecard(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, match?.id, mode, loadScorecard]);
  useEffect(() => {
    if (!supabase || (mode !== "teams" && mode !== "community")) return;
    const channel = supabase.channel("skor-directory-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, () => { void loadDirectory(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "team_members" }, () => { void loadDirectory(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_profiles" }, () => { void loadDirectory(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, mode, loadDirectory]);

  const filteredPlayers = useMemo(() => players.filter(p => `${p.profile_name} ${p.full_name || ""} ${p.city || ""}`.toLowerCase().includes(query.toLowerCase())), [players, query]);
  const playerName = (id: string | null) => players.find(p => p.id === id)?.profile_name || "—";
  const battingSideForSelection = activeInnings && !activeInnings.is_completed
    ? activeInnings.batting_team_side
    : innings.length ? (innings[innings.length - 1].batting_team_side === "A" ? "B" : "A") : battingSide;
  const battingTeam = activeInnings?.batting_team_side === "B" ? match?.teamB : match?.teamA;
  const bowlingTeam = activeInnings?.batting_team_side === "B" ? match?.teamA : match?.teamB;
  const battingTeamId = battingSideForSelection === "B" ? match?.teamBId : match?.teamAId;
  const bowlingTeamId = battingSideForSelection === "B" ? match?.teamAId : match?.teamBId;
  const battingRoster = battingTeamId ? (teamMembers[battingTeamId] || []) : [];
  const bowlingRoster = bowlingTeamId ? (teamMembers[bowlingTeamId] || []) : [];
  const battingXI = battingSideForSelection === "B" ? playingXIB : playingXIA;
  const bowlingXI = battingSideForSelection === "B" ? playingXIA : playingXIB;
  const battingPlayers = players.filter(p => (battingRoster.length ? battingRoster : players.map(x=>x.id)).includes(p.id) && (!battingXI.length || battingXI.includes(p.id)));
  const bowlingPlayers = players.filter(p => (bowlingRoster.length ? bowlingRoster : players.map(x=>x.id)).includes(p.id) && (!bowlingXI.length || bowlingXI.includes(p.id)));

  async function createTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !teamName.trim()) return;
    setSaving(true);
    const { data, error } = await supabase.from("teams").insert({ sport_id: "cricket", name: teamName.trim(), short_name: teamName.trim().slice(0, 8).toUpperCase(), home_city: teamCity.trim() || null, created_by: userId, is_public: true }).select("id").single();
    if (error || !data) { report(error?.message || "Could not create team"); setSaving(false); return; }
    const { error: memberError } = await supabase.from("team_members").insert({ team_id: data.id, user_id: userId, member_role: "owner" });
    if (memberError) { report(`Team created, but owner membership failed: ${memberError.message}`); }
    setTeamName(""); setTeamCity(""); await loadDirectory(); setSelectedTeam(data.id); report("Your team is on the SKOR roster."); setSaving(false);
  }

  async function addPlayersToTeam() {
    if (!supabase || !selectedTeam || selectedPlayers.length === 0) return;
    setSaving(true);
    const rows = selectedPlayers.map(user_id => ({ team_id: selectedTeam, user_id, member_role: "player" }));
    const { error } = await supabase.from("team_members").upsert(rows, { onConflict: "team_id,user_id", ignoreDuplicates: true });
    if (error) report(error.message); else report(`${selectedPlayers.length} player${selectedPlayers.length === 1 ? "" : "s"} added to the squad.`);
    setSelectedPlayers([]); await loadDirectory(); setSaving(false);
  }

  async function savePlayingXI() {
    if (!supabase || !match || !match.teamAId || !match.teamBId) return false;
    if (playingXIA.length < 2 || playingXIB.length < 2 || playingXIA.length > 11 || playingXIB.length > 11) {
      report("Select 2–11 players for each team before starting the match."); return false;
    }
    const { error: deleteError } = await supabase.from("match_playing_xi").delete().eq("match_id", match.id);
    if (deleteError) { report(`Could not update playing XI: ${deleteError.message}`); return false; }
    const rows = [
      ...playingXIA.map((user_id, i) => ({ match_id: match.id, team_side: "A", user_id, batting_order: i + 1 })),
      ...playingXIB.map((user_id, i) => ({ match_id: match.id, team_side: "B", user_id, batting_order: i + 1 }))
    ];
    const { error } = await supabase.from("match_playing_xi").insert(rows);
    if (error) { report(`Could not save playing XI: ${error.message}`); return false; }
    return true;
  }

  async function startInnings(number: 1 | 2) {
    if (!supabase || !match) return;
    if (!striker || !nonStriker || !bowler || striker === nonStriker) { report("Choose two different opening batters and a bowler."); return; }
    setSaving(true);
    if (number === 1 && !(await savePlayingXI())) { setSaving(false); return; }
    const side = number === 1 ? battingSide : (innings[0]?.batting_team_side === "A" ? "B" : "A");
    const { data, error } = await supabase.rpc("skor_start_innings", { p_match_id: match.id, p_batting_side: side, p_striker_id: striker, p_non_striker_id: nonStriker, p_bowler_id: bowler, p_innings_number: number });
    if (error) report(error.message); else { report(`Innings ${number} is ready. Play ball!`); await loadScorecard(); }
    setSaving(false);
  }

  async function recordBall(runs: number, wicket = false) {
    if (!supabase || !match || !activeInnings || !canScore) return;
    if (!striker || !nonStriker || !bowler) { report("Select the active batters and bowler first."); return; }
    if (["wide", "bye", "leg_bye"].includes(extraType) && runs > 0) { report("For wides, byes and leg-byes, use the extra-runs control instead of batter runs."); return; }
    if (wicket && !dismissed) { report("Select the dismissed batter."); return; }
    if (wicket && activeInnings.wickets < 9 && !replacement) { report("Select the incoming batter."); return; }
    setSaving(true);
    const { error } = await supabase.rpc("skor_record_delivery", {
      p_match_id: match.id, p_innings_id: activeInnings.id,
      p_striker_id: striker, p_non_striker_id: nonStriker, p_bowler_id: bowler, p_batter_runs: runs,
      p_extra_type: extraType === "none" ? null : extraType,
      p_extra_runs: extraType === "none" ? 0 : extraRuns,
      p_is_wicket: wicket, p_wicket_type: wicket ? wicketType : null,
      p_dismissed_player_id: wicket ? dismissed : null,
      p_next_batter_id: wicket ? replacement : null,
      p_commentary: wicket ? `${wicketType.replaceAll("_", " ")} — ${playerName(dismissed)}` : null
    });
    if (error) report(error.message);
    else {
      const event = wicket ? "WICKET" : runs === 6 ? "SIX!" : runs === 4 ? "FOUR!" : runs === 0 ? "DOT BALL" : `+${runs}`;
      report(event);
      setMoment(wicket ? "WICKET!" : runs === 6 ? "SIX!" : runs === 4 ? "FOUR!" : "");
      setExtraType("none"); setExtraRuns(1); setWicketOpen(false); setDismissed(""); setReplacement("");
      await loadScorecard();
    }
    setSaving(false);
  }

  async function deleteMatch() {
    if (!supabase || !match || !canScore) return;
    if (!window.confirm(`Delete “${match.title}”? This permanently removes its innings and ball-by-ball scorecard.`)) return;
    setSaving(true);
    const { error } = await supabase.from("matches").delete().eq("id", match.id).eq("created_by", authUserId!);
    if (error) report(`Could not delete match: ${error.message}`);
    else { report("Match deleted."); onBack?.(); }
    setSaving(false);
  }

  async function undoLast() {
    if (!supabase || !match || !activeInnings || !canScore) return;
    setSaving(true);
    const { error } = await supabase.rpc("skor_undo_last_delivery", { p_match_id: match.id, p_innings_id: activeInnings.id });
    if (error) report(error.message); else { report("Last delivery removed."); await loadScorecard(); }
    setSaving(false);
  }

  async function openPlayerStats(player: Player) {
    setSelectedPlayer(player);
    setPlayerDeliveries([]);
    if (!supabase) return;
    const { data, error } = await supabase.from("cricket_deliveries").select("*").or(`striker_id.eq.${player.id},bowler_id.eq.${player.id},dismissed_player_id.eq.${player.id}`);
    if (error) { report(`Could not load player statistics: ${error.message}`); return; }
    setPlayerDeliveries((data || []) as Delivery[]);
  }

  const playerBatting = playerDeliveries.filter(d => d.striker_id === selectedPlayer?.id);
  const playerBowling = playerDeliveries.filter(d => d.bowler_id === selectedPlayer?.id);
  const playerRuns = playerBatting.reduce((n,d) => n + d.batter_runs, 0);
  const playerBalls = playerBatting.filter(d => d.extra_type !== "wide").length;
  const playerOuts = new Set(playerDeliveries.filter(d => d.is_wicket && d.dismissed_player_id === selectedPlayer?.id).map(d => d.innings_id)).size;
  const playerInnings = new Set(playerBatting.map(d => d.innings_id)).size;
  const playerScores = [...new Set(playerBatting.map(d => d.innings_id))].map(id => playerBatting.filter(d => d.innings_id === id).reduce((n,d) => n + d.batter_runs, 0));
  const playerHighest = Math.max(0, ...playerScores);
  const playerFifties = playerScores.filter(n => n >= 50 && n < 100).length;
  const playerHundreds = playerScores.filter(n => n >= 100).length;
  const playerAverage = playerOuts ? (playerRuns / playerOuts).toFixed(2) : playerRuns.toFixed(2);
  const playerWickets = playerBowling.filter(d => d.is_wicket && !["run_out","retired_out","obstructing_field"].includes(d.wicket_type || "")).length;
  const playerConceded = playerBowling.reduce((n,d) => n + d.batter_runs + (["wide","no_ball"].includes(d.extra_type || "") ? d.extra_runs : 0), 0);
  const playerOvers = playerBowling.filter(d => d.is_legal_ball).length;

  if (mode === "community" || mode === "players") return <div className="cricket-workspace">

    <div className="cw-heading"><div><span className="cw-eyebrow">THE SKOR PLAYER NETWORK</span><h1>{mode === "players" ? <>Player <em>profiles.</em></> : <>Meet the <em>community.</em></>}</h1><p>Every registered SKOR member has one player profile, with cricket performance stats built from official scorecards.</p></div><div className="cw-count"><Users/><b>{players.length}</b><small>PLAYERS</small></div></div>
    <div className="cw-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search players by name or city..."/></div>
    <div className="cw-player-grid">{filteredPlayers.map(p => <motion.article layout key={p.id} role="button" tabIndex={0} onClick={() => void openPlayerStats(p)} onKeyDown={e => { if (e.key === "Enter") void openPlayerStats(p); }} className="cw-player-card cw-player-clickable"><div className="cw-avatar">{p.profile_name.slice(0,1).toUpperCase()}</div><div><b>{p.profile_name}</b><small>{p.full_name || "SKOR player"}</small><span>{p.city || "City not added"}</span></div><span className="cw-member"><ShieldCheck size={13}/> VIEW STATS</span></motion.article>)}</div>
    {!filteredPlayers.length && <div className="cw-empty">No players found. Try another search.</div>}
    <AnimatePresence>{selectedPlayer && <motion.div className="cw-modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={() => setSelectedPlayer(null)}><motion.div className="cw-modal cw-player-stats-modal" initial={{y:18,opacity:0}} animate={{y:0,opacity:1}} exit={{y:12,opacity:0}} onClick={e => e.stopPropagation()}><button className="cw-modal-close" onClick={() => setSelectedPlayer(null)}><X/></button><span className="cw-eyebrow">SKOR PLAYER CARD</span><h2>{selectedPlayer.profile_name}</h2><p>{selectedPlayer.full_name || "SKOR player"} · {selectedPlayer.city || "City not added"}</p><div className="cw-player-stat-grid"><div><b>{playerRuns}</b><small>RUNS</small></div><div><b>{playerAverage}</b><small>BATTING AVG</small></div><div><b>{playerBalls ? (playerRuns/playerBalls*100).toFixed(1) : "0.0"}</b><small>STRIKE RATE</small></div><div><b>{playerHighest}</b><small>HIGH SCORE</small></div><div><b>{playerFifties}/{playerHundreds}</b><small>50s / 100s</small></div><div><b>{playerBatting.filter(d=>d.batter_runs===4).length}</b><small>FOURS</small></div><div><b>{playerBatting.filter(d=>d.batter_runs===6).length}</b><small>SIXES</small></div><div><b>{playerWickets}</b><small>WICKETS</small></div><div><b>{playerOvers ? (playerConceded/(playerOvers/6)).toFixed(2) : "0.00"}</b><small>ECONOMY</small></div></div><div className="cw-player-stat-footer"><span>Batting balls <b>{playerBalls}</b></span><span>Bowling overs <b>{oversText(playerOvers)}</b></span><span>Runs conceded <b>{playerConceded}</b></span><span>Batting innings <b>{playerInnings}</b></span></div></motion.div></motion.div>}</AnimatePresence>
  </div>;

  if (mode === "teams") return <div className="cricket-workspace">
    <div className="cw-heading"><div><span className="cw-eyebrow">BUILD YOUR SQUAD</span><h1>Teams that <em>rise together.</em></h1><p>Create your cricket team, discover SKOR players and build your playing squad.</p></div><div className="cw-count"><Award/><b>{teams.length}</b><small>TEAMS</small></div></div>
    <div className="cw-team-layout">
      <form className="cw-panel cw-create-team" onSubmit={createTeam}><div className="cw-panel-title"><span className="cw-icon"><Plus/></span><div><b>Create a team</b><small>Start your own cricket unit</small></div></div><label>Team name<input required value={teamName} onChange={e => setTeamName(e.target.value)} placeholder="e.g. Bengaluru Blazers" maxLength={50}/></label><label>Home city <span>OPTIONAL</span><input value={teamCity} onChange={e => setTeamCity(e.target.value)} placeholder="e.g. Bengaluru" maxLength={60}/></label><button className="cw-primary" disabled={saving}>{saving ? "CREATING..." : "CREATE TEAM  →"}</button></form>
      <div className="cw-panel cw-roster-panel"><div className="cw-panel-title"><span className="cw-icon"><Users/></span><div><b>Team directory</b><small>{teams.length} public cricket teams</small></div></div>
        {teams.map(t => <button key={t.id} className={`cw-team-row ${selectedTeam === t.id ? "selected" : ""}`} onClick={() => { setSelectedTeam(t.id); setSelectedPlayers([]); }}><span className="cw-team-mark">{(t.short_name || t.name).slice(0,2)}</span><span><b>{t.name}</b><small>{t.home_city || "SKOR cricket team"} · {teamMembers[t.id]?.length || 0} players</small></span>{t.created_by === userId && <span className="cw-owner"><Crown size={13}/> OWNER</span>}<ChevronDown size={16}/></button>)}
        {!teams.length && <div className="cw-empty">No teams yet. Create the first SKOR cricket team.</div>}
      </div>
    </div>
    {selectedTeam && <div className="cw-panel cw-add-players"><div className="cw-panel-title"><span className="cw-icon"><Plus/></span><div><b>Add players to {teams.find(t => t.id === selectedTeam)?.name}</b><small>Select existing SKOR community members</small></div></div><div className="cw-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a player..."/></div><div className="cw-select-grid">{filteredPlayers.map(p => <label key={p.id} className="cw-select-player"><input type="checkbox" checked={selectedPlayers.includes(p.id)} disabled={p.id === userId || (teamMembers[selectedTeam] || []).includes(p.id)} onChange={e => setSelectedPlayers(old => e.target.checked ? [...old,p.id] : old.filter(x => x !== p.id))}/><span className="cw-avatar small">{p.profile_name.slice(0,1).toUpperCase()}</span><span><b>{p.profile_name}</b><small>{(teamMembers[selectedTeam] || []).includes(p.id) ? "Already in squad" : p.city || "SKOR player"}</small></span></label>)}</div><div className="cw-current-squad"><b>Current squad</b><div>{(teamMembers[selectedTeam] || []).map(id => <span key={id}>{players.find(p=>p.id===id)?.profile_name || "SKOR Player"}</span>)}</div></div><button className="cw-primary" disabled={saving || selectedPlayers.length === 0 || teams.find(t => t.id === selectedTeam)?.created_by !== userId} onClick={addPlayersToTeam}>ADD {selectedPlayers.length || "SELECTED"} PLAYERS  →</button>{teams.find(t => t.id === selectedTeam)?.created_by !== userId && <small className="cw-hint">Only the team creator can manage its roster.</small>}</div>}
    <div className="cw-footnote">Player phone numbers are never shown in the public directory.</div>
  </div>;

  if (!match) return <div className="cricket-workspace"><div className="cw-empty">Choose a cricket match to open its scorecard.</div>{onBack && <button className="cw-back" onClick={onBack}><ArrowLeft size={15}/> Back to matches</button>}</div>;

  const displayInnings = innings.find(x => x.id === scorecardInningsId) || activeInnings;
  const displayDeliveries = allDeliveries.filter(d => d.innings_id === displayInnings?.id);
  const displayBattingTeam = displayInnings?.batting_team_side === "B" ? match.teamB : match.teamA;
  const battingStats = players.map(p => {
    const balls = displayDeliveries.filter(d => d.striker_id === p.id && d.extra_type !== "wide").length;
    const scored = displayDeliveries.filter(d => d.striker_id === p.id);
    const runs = scored.reduce((s,d) => s + d.batter_runs, 0);
    const fours = scored.filter(d => d.batter_runs === 4).length;
    const sixes = scored.filter(d => d.batter_runs === 6).length;
    const out = displayDeliveries.some(d => d.is_wicket && d.dismissed_player_id === p.id);
    return { p, balls, runs, fours, sixes, out };
  }).filter(x => x.balls || x.runs || x.out);
  const bowlingStats = players.map(p => {
    const balls = displayDeliveries.filter(d => d.bowler_id === p.id && d.is_legal_ball).length;
    const faced = displayDeliveries.filter(d => d.bowler_id === p.id);
    const conceded = faced.reduce((s,d) => s + d.batter_runs + (d.extra_type === "wide" || d.extra_type === "no_ball" ? d.extra_runs : 0), 0);
    const wickets = faced.filter(d => d.is_wicket && !["run_out","retired_out","obstructing_field"].includes(d.wicket_type || "")).length;
    return { p, balls, conceded, wickets };
  }).filter(x => x.balls || x.conceded || x.wickets);
  let fallRuns = 0;
  let fallWickets = 0;
  const fallsOfWickets = displayDeliveries.map(d => {
    fallRuns += d.batter_runs + d.extra_runs;
    if (!d.is_wicket) return null;
    fallWickets += 1;
    return { wicket: fallWickets, score: fallRuns, over: `${d.over_number}.${d.ball_in_over}`, batter: playerName(d.dismissed_player_id) };
  }).filter(Boolean) as { wicket: number; score: number; over: string; batter: string }[];
  const extrasBreakdown = ["wide", "no_ball", "bye", "leg_bye", "penalty"].map(type => ({ type, runs: displayDeliveries.filter(d => d.extra_type === type).reduce((n,d) => n + d.extra_runs, 0) })).filter(x => x.runs > 0);

  return <div className="cricket-workspace">
    <AnimatePresence>{moment && <motion.div className={`cw-moment ${moment === "WICKET!" ? "is-wicket" : moment === "SIX!" ? "is-six" : "is-four"}`} initial={{opacity:0,scale:.65,rotate:-8}} animate={{opacity:1,scale:1,rotate:0}} exit={{opacity:0,scale:1.25,y:-25}} transition={{type:"spring",stiffness:240,damping:16}}><span>{moment === "WICKET!" ? "✕" : moment === "SIX!" ? "✦" : "➜"}</span><b>{moment}</b><small>{moment === "WICKET!" ? "THE GAME JUST SHIFTED" : "THAT'S A BIG ONE"}</small></motion.div>}</AnimatePresence>
    <button className="cw-back" onClick={onBack}><ArrowLeft size={15}/> All matches</button>
    <div className="cw-score-hero"><div className="cw-score-top"><span className="cw-live"><i/> {match.status === "completed" ? "MATCH COMPLETE" : "LIVE SCORECARD"}</span><span>{match.format} · {match.venue}</span></div><h1>{match.title}</h1><div className="cw-score-versus"><div><small>{match.teamA}</small><strong>{match.scoreA}/{match.wicketsA}</strong><span>{match.oversA.toFixed(1)} overs</span></div><b>VS</b><div><small>{match.teamB}</small><strong>{match.scoreB}/{match.wicketsB}</strong><span>{match.oversB.toFixed(1)} overs</span></div></div><div className="cw-score-footer"><span>{match.date}</span><span>{match.host === "SKOR Player" ? "SKOR Community" : `Created by ${match.host}`}</span></div></div>
    {canScore && <div className="cw-owner-actions"><span><Crown size={14}/> MATCH CREATOR CONTROLS</span><button type="button" className="cw-delete-match" disabled={saving} onClick={deleteMatch}><X size={14}/> DELETE MATCH</button></div>}
    {!canScore && <div className="cw-readonly"><ShieldCheck size={17}/> Spectator mode · Only the match creator can update this scorecard.</div>}
    {canScore && !activeInnings && <div className="cw-panel cw-innings-setup"><div className="cw-panel-title"><span className="cw-icon"><Zap/></span><div><b>Confirm both playing XIs</b><small>Select up to 11 registered players from each saved team before the toss and first ball.</small></div></div><div className="cw-xi-grid">{([{side:"A",name:match.teamA,ids:playingXIA,set:setPlayingXIA,roster:teamMembers[match.teamAId || ""] || []},{side:"B",name:match.teamB,ids:playingXIB,set:setPlayingXIB,roster:teamMembers[match.teamBId || ""] || []}] as const).map(team=><section className="cw-xi-team" key={team.side}><header><b>{team.name}</b><span>{team.ids.length}/11 SELECTED</span></header><div className="cw-xi-list">{team.roster.map(id=>{const player=players.find(p=>p.id===id);if(!player)return null;const checked=team.ids.includes(id);return <label key={id}><input type="checkbox" checked={checked} disabled={!checked && team.ids.length>=11} onChange={e=>team.set(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}/><span>{player.profile_name}</span></label>;})}{team.roster.length===0&&<small>Add players to this team in Teams before creating the match.</small>}</div></section>)}</div><label>Batting first<select value={battingSide} onChange={e=>setBattingSide(e.target.value as "A"|"B")}><option value="A">{match.teamA}</option><option value="B">{match.teamB}</option></select></label><PlayerSelect label="Striker" value={striker} players={battingPlayers} onChange={setStriker}/><PlayerSelect label="Non-striker" value={nonStriker} players={battingPlayers} onChange={setNonStriker}/><PlayerSelect label="Opening bowler" value={bowler} players={bowlingPlayers} onChange={setBowler}/><button className="cw-primary" disabled={saving || playingXIA.length<2 || playingXIB.length<2} onClick={() => startInnings(1)}>START INNINGS →</button></div>}
    {activeInnings && <>
      <div className="cw-innings-strip"><div><small>INNINGS {activeInnings.innings_number} · BATTING</small><b>{battingTeam}</b></div><div className="cw-total"><strong>{activeInnings.total_runs}/{activeInnings.wickets}</strong><small>{oversText(activeInnings.legal_balls)} OVERS</small></div><div><small>RUN RATE</small><b>{activeInnings.legal_balls ? (activeInnings.total_runs / (activeInnings.legal_balls / 6)).toFixed(2) : "0.00"}</b></div></div>
      {innings.length > 1 && <div className="cw-innings-history">{innings.map(i => <button type="button" key={i.id} className={scorecardInningsId === i.id ? "selected" : ""} onClick={() => setScorecardInningsId(i.id)}><small>INNINGS {i.innings_number} · {i.batting_team_side === "A" ? match.teamA : match.teamB}</small><b>{i.total_runs}/{i.wickets}</b><span>{oversText(i.legal_balls)} ov · VIEW SCORECARD</span></button>)}</div>}
      {activeInnings.target_runs && <div className="cw-target">TARGET {activeInnings.target_runs} · {Math.max(0,activeInnings.target_runs-activeInnings.total_runs)} RUNS TO WIN</div>}
      <div className="cw-panel cw-live-batters"><div className="cw-panel-title"><div><b>At the crease</b><small>{bowlingTeam} bowling</small></div><span className="cw-over-pill">{oversText(activeInnings.legal_balls)} OV</span></div><div className="cw-batter-line"><span>✦</span><b>{playerName(activeInnings.striker_id)}</b><strong>{allDeliveries.filter(d=>d.innings_id===activeInnings.id && d.striker_id===activeInnings.striker_id).reduce((n,d)=>n+d.batter_runs,0)}*</strong></div><div className="cw-batter-line"><span> </span><b>{playerName(activeInnings.non_striker_id)}</b><strong>{allDeliveries.filter(d=>d.innings_id===activeInnings.id && d.striker_id===activeInnings.non_striker_id).reduce((n,d)=>n+d.batter_runs,0)}</strong></div><div className="cw-bowler-line"><span>Bowling</span><b>{playerName(activeInnings.bowler_id)}</b></div></div>
      <div className="cw-panel cw-scorecard-panel"><div className="cw-panel-title"><div><b>Batting card</b><small>{displayBattingTeam} · {displayInnings?.total_runs || 0} runs</small></div><span className="cw-over-pill">{displayInnings?.wickets || 0} WKT</span></div><div className="cw-table-scroll"><table className="cw-table"><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>{battingStats.map(x=><tr key={x.p.id}><td><b>{x.p.profile_name}</b><small>{x.out ? "Out" : x.p.id===displayInnings?.striker_id ? "On strike" : "Not out"}</small></td><td>{x.runs}{x.p.id===displayInnings?.striker_id?"*":""}</td><td>{x.balls}</td><td>{x.fours}</td><td>{x.sixes}</td><td>{x.balls ? (x.runs/x.balls*100).toFixed(1) : "—"}</td></tr>)}</tbody></table></div><div className="cw-extras-row"><span>Extras</span><b>{displayDeliveries.reduce((n,d)=>n+d.extra_runs,0)}</b><small> · {displayDeliveries.filter(d=>d.extra_type).length} extra deliveries</small><span className="cw-extras-total">TOTAL <b>{displayInnings?.total_runs || 0}</b></span></div></div>
      <div className="cw-panel cw-scorecard-panel"><div className="cw-panel-title"><div><b>Bowling figures</b><small>{displayInnings?.batting_team_side === "B" ? match.teamA : match.teamB}</small></div></div><div className="cw-table-scroll"><table className="cw-table"><thead><tr><th>Bowler</th><th>O</th><th>R</th><th>W</th><th>ECON</th></tr></thead><tbody>{bowlingStats.map(x=><tr key={x.p.id}><td><b>{x.p.profile_name}</b></td><td>{oversText(x.balls)}</td><td>{x.conceded}</td><td>{x.wickets}</td><td>{x.balls ? (x.conceded/(x.balls/6)).toFixed(2) : "—"}</td></tr>)}</tbody></table></div></div>
      {fallsOfWickets.length > 0 && <div className="cw-panel cw-scorecard-panel"><div className="cw-panel-title"><div><b>Fall of wickets</b><small>Dismissals in this innings</small></div></div><div className="cw-fow-list">{fallsOfWickets.map(f => <div key={`${f.wicket}-${f.over}`}><b>{f.wicket}-{f.score}</b><span>{f.batter}</span><small>{f.over} ov</small></div>)}</div></div>}
      {extrasBreakdown.length > 0 && <div className="cw-extras-breakdown">{extrasBreakdown.map(x => <span key={x.type}>{x.type.replace("_"," ")} <b>{x.runs}</b></span>)}</div>}
      <div className="cw-panel cw-over-panel"><div className="cw-panel-title"><div><b>Ball-by-ball</b><small>Latest deliveries first</small></div><button className="cw-undo" disabled={!canScore || saving || deliveries.length===0} onClick={undoLast}><Undo2 size={14}/> UNDO</button></div><div className="cw-balls">{deliveries.slice(-18).map(d=><span key={d.id} className={d.is_wicket?"wicket-ball":d.batter_runs===6?"six-ball":d.batter_runs===4?"four-ball":""}>{d.is_wicket?"W":d.extra_type==="wide"?"Wd":d.extra_type==="no_ball"?"Nb":d.batter_runs+(d.extra_runs?`+${d.extra_runs}`:"")}</span>)}</div></div>
      {activeInnings.is_completed && activeInnings.innings_number === 1 && canScore && <div className="cw-panel cw-innings-setup"><b>First innings complete</b><p>Set the opening pair and bowler for the chase.</p><PlayerSelect label="Striker" value={striker} players={battingPlayers} onChange={setStriker}/><PlayerSelect label="Non-striker" value={nonStriker} players={battingPlayers} onChange={setNonStriker}/><PlayerSelect label="Opening bowler" value={bowler} players={bowlingPlayers} onChange={setBowler}/><button className="cw-primary" onClick={() => startInnings(2)}>START SECOND INNINGS →</button></div>}
      {canScore && !activeInnings.is_completed && <div className="cw-panel cw-controls"><div className="cw-control-heading"><div><span className="cw-eyebrow">SCORER CONSOLE</span><h2>Every ball <em>counts.</em></h2></div><span className="cw-secure"><ShieldCheck size={14}/> CREATOR ONLY</span></div><div className="cw-run-grid">{[0,1,2,3,4,6].map(n=><motion.button whileTap={{scale:.92}} key={n} disabled={saving} className={n===4?"run-four":n===6?"run-six":""} onClick={() => recordBall(n)}>{n===0?"DOT":n}{n===4&&<small>FOUR</small>}{n===6&&<small>SIX</small>}</motion.button>)}</div><div className="cw-extras-control"><label>Extra type<select value={extraType} onChange={e=>setExtraType(e.target.value as typeof extraType)}><option value="none">No extra</option>{extraTypes.map(x=><option key={x} value={x}>{x.replace("_"," ").toUpperCase()}</option>)}</select></label><label>Extra runs<input type="number" min={1} max={7} value={extraRuns} onChange={e=>setExtraRuns(Number(e.target.value))}/></label><button className="cw-extra-submit" disabled={saving || extraType==="none"} onClick={() => recordBall(0)}>ADD EXTRA</button></div><button className="cw-wicket-trigger" disabled={saving} onClick={()=>setWicketOpen(true)}>✕  WICKET</button><div className="cw-active-selects"><PlayerSelect label="Striker" value={striker} players={battingPlayers} onChange={setStriker}/><PlayerSelect label="Non-striker" value={nonStriker} players={battingPlayers} onChange={setNonStriker}/><PlayerSelect label="Bowler" value={bowler} players={bowlingPlayers} onChange={setBowler}/></div><p className="cw-hint">Wides and no-balls do not consume a legal ball. Strike rotates automatically on odd runs and at the end of an over.</p></div>}
      <AnimatePresence>{wicketOpen && <motion.div className="cw-modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}><motion.div className="cw-modal" initial={{y:16,opacity:0}} animate={{y:0,opacity:1}} exit={{y:12,opacity:0}}><button className="cw-modal-close" onClick={()=>setWicketOpen(false)}><X/></button><span className="cw-eyebrow">THE MOMENT CHANGES</span><h2>WICKET! <em>Next up.</em></h2><label>Dismissal type<select value={wicketType} onChange={e=>setWicketType(e.target.value)}>{wicketTypes.map(x=><option key={x} value={x}>{x.replaceAll("_"," ").toUpperCase()}</option>)}</select></label><label>Dismissed batter<select value={dismissed} onChange={e=>setDismissed(e.target.value)}><option value="">Select batter</option><option value={striker}>{playerName(striker)} (striker)</option><option value={nonStriker}>{playerName(nonStriker)} (non-striker)</option></select></label>{activeInnings.wickets < 9 && <PlayerSelect label="Incoming batter" value={replacement} players={battingPlayers.filter(p=>p.id!==striker&&p.id!==nonStriker)} onChange={setReplacement}/>}<button className="cw-primary" disabled={saving} onClick={()=>recordBall(0,true)}>CONFIRM WICKET →</button></motion.div></motion.div>}</AnimatePresence>
    </>}
  </div>;
}

function PlayerSelect({ label, value, players, onChange }: { label: string; value: string; players: Player[]; onChange: (id: string) => void }) {
  return <label className="cw-field">{label}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">Choose player</option>{players.map(p=><option key={p.id} value={p.id}>{p.profile_name}{p.city?` · ${p.city}`:""}</option>)}</select></label>;
}
