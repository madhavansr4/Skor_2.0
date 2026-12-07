"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, ArrowLeftRight, Award, ChevronDown, Crown, Plus,
  RefreshCw, Search, ShieldCheck, Undo2, UserPlus, Users, X, Zap
} from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import {
  addDemoTeamMembers, addManualDemoPlayer, createDemoTeam, deleteDemoMatch,
  readAllDemoDeliveries, readAllDemoInnings, readDemoPlayingXI, readPlayers,
  readTeamMembers, readTeams, recordDemoDelivery, saveDemoPlayingXI,
  setDemoActivePlayers, startDemoInnings, undoDemoLastDelivery
} from "@/lib/demo-store";
import type { Match } from "@/lib/types";

type Mode = "score" | "teams" | "community" | "players";
type ScorecardTab = "scorecard" | "overs" | "xi";
type ExtraQuickPanel = "wide" | "no_ball" | "bye" | "leg_bye" | null;
type Player = {
  id: string;
  profile_name: string;
  full_name: string | null;
  city: string | null;
  avatar_path?: string | null;
  playing_role?: string | null;
  is_manual?: boolean;
};
type Team = { id: string; name: string; short_name: string | null; home_city: string | null; created_by: string; created_at: string };
type Innings = { id: string; match_id: string; innings_number: number; batting_team_side: "A" | "B"; total_runs: number; wickets: number; legal_balls: number; is_completed: boolean; striker_id: string | null; non_striker_id: string | null; bowler_id: string | null; target_runs: number | null };
type Delivery = { id: string; innings_id: string; sequence_number: number; over_number: number; ball_in_over: number; striker_id: string | null; non_striker_id?: string | null; bowler_id: string | null; batter_runs: number; extra_type: string | null; extra_runs: number; is_legal_ball: boolean; is_wicket: boolean; wicket_type: string | null; dismissed_player_id: string | null; created_at: string };

const wicketTypes = ["bowled", "caught", "lbw", "run_out", "stumped", "hit_wicket", "retired_out"];
const playerRoles = ["All-rounder", "Batter", "Bowler", "Wicket-keeper"] as const;
const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

function formatDeliveryChip(d: Delivery) {
  if (d.is_wicket) {
    const total = d.batter_runs + d.extra_runs;
    return total > 0 ? `W+${total}` : "W";
  }
  if (d.extra_type === "wide") return d.extra_runs > 1 ? `Wd+${d.extra_runs - 1}` : "Wd";
  if (d.extra_type === "no_ball") return d.batter_runs > 0 ? `Nb+${d.batter_runs}` : "Nb";
  if (d.extra_type === "bye") return `B${d.extra_runs}`;
  if (d.extra_type === "leg_bye") return `LB${d.extra_runs}`;
  if (d.extra_type === "penalty") return `P${d.extra_runs}`;
  return String(d.batter_runs);
}

export default function CricketWorkspace({
  mode, match, userId, onBack, onToast, onNavigate, onMatchesChanged
}: {
  mode: Mode;
  match: Match | null;
  userId: string;
  onBack?: () => void;
  onToast: (message: string) => void;
  onNavigate?: (page: "players" | "teams" | "matches") => void;
  onMatchesChanged?: () => void;
}) {
  const supabase = getSupabase();
  const toastRef = useRef(onToast);
  const matchesChangedRef = useRef(onMatchesChanged);
  useEffect(() => { toastRef.current = onToast; }, [onToast]);
  useEffect(() => { matchesChangedRef.current = onMatchesChanged; }, [onMatchesChanged]);
  const report = useCallback((message: string) => toastRef.current(message), []);
  const notifyMatchUpdate = useCallback(() => matchesChangedRef.current?.(), []);

  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamMembers, setTeamMembers] = useState<Record<string, string[]>>({});
  const [query, setQuery] = useState("");
  const [newPlayerHandle, setNewPlayerHandle] = useState("");
  const [newPlayerFullName, setNewPlayerFullName] = useState("");
  const [newPlayerCity, setNewPlayerCity] = useState("");
  const [newPlayerRole, setNewPlayerRole] = useState<string>("All-rounder");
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
  const [extraPanel, setExtraPanel] = useState<ExtraQuickPanel>(null);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [wicketType, setWicketType] = useState("bowled");
  const [wicketRuns, setWicketRuns] = useState(0);
  const [dismissed, setDismissed] = useState("");
  const [replacement, setReplacement] = useState("");
  const [bowlerModalOpen, setBowlerModalOpen] = useState(false);
  const [overPromptRequired, setOverPromptRequired] = useState(false);
  const [scoreTab, setScoreTab] = useState<ScorecardTab>("scorecard");
  const [saving, setSaving] = useState(false);
  const [moment, setMoment] = useState("");

  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [playingXIA, setPlayingXIA] = useState<string[]>([]);
  const [playingXIB, setPlayingXIB] = useState<string[]>([]);
  const [xiInitialized, setXiInitialized] = useState(false);
  const [playerDeliveries, setPlayerDeliveries] = useState<Delivery[]>([]);
  const [playerInningsMap, setPlayerInningsMap] = useState<Record<string, string>>({});

  // Match creator ownership check in both Supabase and local demo mode.
  const canScore = supabase
    ? Boolean(match && authUserId && creatorId && creatorId === authUserId)
    : Boolean(match && match.hostId && match.hostId === userId);

  const loadDirectory = useCallback(async () => {
    if (!supabase) {
      setPlayers(readPlayers());
      setTeams(readTeams());
      setTeamMembers(readTeamMembers());
      return;
    }
    const [p, t, tm] = await Promise.all([
      supabase.from("user_profiles").select("id,profile_name,full_name,city,avatar_path").order("profile_name"),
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
  }, [supabase, report]);

  const loadScorecard = useCallback(async () => {
    if (!match?.id) return;
    if (!supabase) {
      setCreatorId(match.hostId || null);
      setAuthUserId(userId);
      const savedXI = readDemoPlayingXI(match.id);
      if (savedXI) {
        setPlayingXIA(savedXI.A);
        setPlayingXIB(savedXI.B);
        setXiInitialized(true);
      }
      const inningsRows = readAllDemoInnings().filter((x) => x.match_id === match.id).sort((a, b) => a.innings_number - b.innings_number);
      setInnings(inningsRows);
      const active = [...inningsRows].reverse().find(x => !x.is_completed) || inningsRows[inningsRows.length - 1] || null;
      setActiveInnings(active);
      if (active) {
        setScorecardInningsId((prev) => (prev && inningsRows.some(x => x.id === prev) ? prev : active.id));
        setStriker(active.striker_id || "");
        setNonStriker(active.non_striker_id || "");
        setBowler(active.bowler_id || "");
        const innIds = new Set(inningsRows.map((x) => x.id));
        const rows = readAllDemoDeliveries()
          .filter((d) => innIds.has(d.innings_id))
          .sort((a, b) => a.sequence_number - b.sequence_number);
        setAllDeliveries(rows);
        setDeliveries(rows.filter((x) => x.innings_id === active.id));
      } else {
        setDeliveries([]);
        setAllDeliveries([]);
        setScorecardInningsId(null);
      }
      return;
    }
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
    const { data: xiRows, error: xiError } = await supabase.from("match_playing_xi").select("team_side,user_id").eq("match_id", match.id).order("batting_order");
    if (xiError && !xiError.message.toLowerCase().includes("match_playing_xi")) report(`Playing XI: ${xiError.message}`);
    if (xiRows && xiRows.length > 0) {
      const typedXiRows = xiRows as { team_side: string; user_id: string }[];
      setPlayingXIA(typedXiRows.filter((x) => x.team_side === "A").map((x) => x.user_id));
      setPlayingXIB(typedXiRows.filter((x) => x.team_side === "B").map((x) => x.user_id));
      setXiInitialized(true);
    }
    const inningsRows = (i.data || []) as Innings[];
    setInnings(inningsRows);
    const active = [...inningsRows].reverse().find(x => !x.is_completed) || inningsRows[inningsRows.length - 1] || null;
    setActiveInnings(active);
    if (active) {
      setScorecardInningsId((prev) => (prev && inningsRows.some(x => x.id === prev) ? prev : active.id));
      setStriker(active.striker_id || ""); setNonStriker(active.non_striker_id || ""); setBowler(active.bowler_id || "");
      const d = await supabase.from("cricket_deliveries").select("*").in("innings_id", inningsRows.map(x => x.id)).order("sequence_number", { ascending: true });
      if (d.error) report(d.error.message); else {
        const rows = (d.data || []) as Delivery[];
        setAllDeliveries(rows);
        setDeliveries(rows.filter(x => x.innings_id === active.id));
      }
    } else { setDeliveries([]); setAllDeliveries([]); setScorecardInningsId(null); }
  }, [supabase, match?.id, match?.hostId, userId, report]);

  useEffect(() => { void loadDirectory(); }, [loadDirectory]);
  useEffect(() => { setXiInitialized(false); setPlayingXIA([]); setPlayingXIB([]); setScorecardInningsId(null); setExtraPanel(null); }, [match?.id]);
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
    if (mode !== "score" || !match?.id) return;
    if (!supabase) {
      const onStorage = () => { void loadDirectory(); void loadScorecard(); };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    }
    const channel = supabase.channel(`skor-score-${match.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "matches", filter: `id=eq.${match.id}` }, () => { void loadScorecard(); notifyMatchUpdate(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_innings", filter: `match_id=eq.${match.id}` }, () => { void loadScorecard(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "cricket_deliveries" }, () => { void loadScorecard(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_playing_xi", filter: `match_id=eq.${match.id}` }, () => { void loadScorecard(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, match?.id, mode, loadScorecard, loadDirectory, notifyMatchUpdate]);

  useEffect(() => {
    if (mode !== "teams" && mode !== "community" && mode !== "players") return;
    if (!supabase) {
      const onStorage = () => { void loadDirectory(); };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    }
    const channel = supabase.channel("skor-directory-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, () => { void loadDirectory(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "team_members" }, () => { void loadDirectory(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_profiles" }, () => { void loadDirectory(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [supabase, mode, loadDirectory]);

  const filteredPlayers = useMemo(() => players.filter(p => `${p.profile_name} ${p.full_name || ""} ${p.city || ""} ${p.playing_role || ""}`.toLowerCase().includes(query.toLowerCase())), [players, query]);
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

  // Detect whether an over just completed and needs a new bowler selected.
  const prevCompletedOverBowlerId = useMemo(() => {
    if (!activeInnings || activeInnings.is_completed || activeInnings.legal_balls === 0 || activeInnings.legal_balls % 6 !== 0) return null;
    const completedOverIdx = Math.floor(activeInnings.legal_balls / 6) - 1;
    const lastOverDeliveries = deliveries.filter(d => d.over_number === completedOverIdx && d.is_legal_ball);
    return lastOverDeliveries[lastOverDeliveries.length - 1]?.bowler_id || null;
  }, [activeInnings, deliveries]);

  const needsNewBowlerForOver = Boolean(
    canScore &&
    activeInnings &&
    !activeInnings.is_completed &&
    prevCompletedOverBowlerId &&
    bowler === prevCompletedOverBowlerId &&
    bowlingPlayers.length > 1
  );

  useEffect(() => {
    if (needsNewBowlerForOver) {
      setOverPromptRequired(true);
      setBowlerModalOpen(true);
    } else {
      setOverPromptRequired(false);
    }
  }, [needsNewBowlerForOver]);

  // Free Hit applies if the latest delivery was a no-ball, or was an illegal ball following a no-ball.
  const isFreeHit = useMemo(() => {
    if (!deliveries.length || activeInnings?.is_completed) return false;
    for (let idx = deliveries.length - 1; idx >= 0; idx--) {
      const d = deliveries[idx];
      if (d.extra_type === "no_ball") return true;
      if (d.is_legal_ball) return false;
    }
    return false;
  }, [deliveries, activeInnings?.is_completed]);

  async function addManualPlayer(e: React.FormEvent) {
    e.preventDefault();
    const handle = newPlayerHandle.trim().toLowerCase().replace(/\s+/g, "_");
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
      report("Player username must be 3–20 letters, numbers or underscores.");
      return;
    }
    setSaving(true);
    if (!supabase) {
      const res = addManualDemoPlayer({
        profileName: handle,
        fullName: newPlayerFullName,
        city: newPlayerCity,
        playingRole: newPlayerRole,
        createdBy: userId
      });
      if (res.error) report(res.error);
      else {
        setNewPlayerHandle(""); setNewPlayerFullName(""); setNewPlayerCity("");
        await loadDirectory();
        report(`${handle} added to SKOR Players.`);
      }
      setSaving(false);
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { report("Please sign in again to add a player."); setSaving(false); return; }
    const { error } = await supabase.from("user_profiles").insert({
      profile_name: handle,
      full_name: newPlayerFullName.trim() || null,
      city: newPlayerCity.trim() || null,
      playing_role: newPlayerRole,
      favourite_sport_id: "cricket",
      is_public: true,
      is_manual: true,
      created_by: user.id
    });
    if (error) {
      if (error.code === "23505") report("A player with that username already exists.");
      else if (/foreign key|row-level security|column/i.test(error.message)) {
        report("Apply supabase/migrations/005_manual_players.sql in Supabase SQL Editor to add manual players.");
      } else report(error.message);
    } else {
      setNewPlayerHandle(""); setNewPlayerFullName(""); setNewPlayerCity("");
      await loadDirectory();
      report(`${handle} added to SKOR Players.`);
    }
    setSaving(false);
  }

  async function createTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!teamName.trim()) return;
    setSaving(true);
    if (!supabase) {
      const created = createDemoTeam({ name: teamName, city: teamCity, createdBy: userId });
      setTeamName(""); setTeamCity("");
      await loadDirectory();
      setSelectedTeam(created.id);
      report("Your team is on the SKOR roster.");
      setSaving(false);
      return;
    }
    const { data, error } = await supabase.from("teams").insert({ sport_id: "cricket", name: teamName.trim(), short_name: teamName.trim().slice(0, 8).toUpperCase(), home_city: teamCity.trim() || null, created_by: userId, is_public: true }).select("id").single();
    if (error || !data) { report(error?.message || "Could not create team"); setSaving(false); return; }
    const { error: memberError } = await supabase.from("team_members").insert({ team_id: data.id, user_id: userId, member_role: "owner" });
    if (memberError) { report(`Team created, but owner membership failed: ${memberError.message}`); }
    setTeamName(""); setTeamCity(""); await loadDirectory(); setSelectedTeam(data.id); report("Your team is on the SKOR roster."); setSaving(false);
  }

  async function addPlayersToTeam() {
    if (!selectedTeam || selectedPlayers.length === 0) return;
    setSaving(true);
    if (!supabase) {
      addDemoTeamMembers(selectedTeam, selectedPlayers);
      report(`${selectedPlayers.length} player${selectedPlayers.length === 1 ? "" : "s"} added to the squad.`);
      setSelectedPlayers([]); await loadDirectory(); setSaving(false);
      return;
    }
    const rows = selectedPlayers.map(user_id => ({ team_id: selectedTeam, user_id, member_role: "player" }));
    const { error } = await supabase.from("team_members").upsert(rows, { onConflict: "team_id,user_id", ignoreDuplicates: true });
    if (error) report(error.message); else report(`${selectedPlayers.length} player${selectedPlayers.length === 1 ? "" : "s"} added to the squad.`);
    setSelectedPlayers([]); await loadDirectory(); setSaving(false);
  }

  async function savePlayingXI() {
    if (!match || !match.teamAId || !match.teamBId) {
      report("Both teams must be selected from the saved Teams directory."); return false;
    }
    if (playingXIA.length < 2 || playingXIB.length < 2 || playingXIA.length > 11 || playingXIB.length > 11) {
      report("Select 2–11 players for each team before starting the match."); return false;
    }
    if (!supabase) {
      saveDemoPlayingXI(match.id, playingXIA, playingXIB);
      return true;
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
    if (!match || !canScore) return;
    if (!striker || !nonStriker || !bowler || striker === nonStriker) { report("Choose two different opening batters and a bowler."); return; }
    setSaving(true);
    if (number === 1 && !(await savePlayingXI())) { setSaving(false); return; }
    const side = number === 1 ? battingSide : (innings[0]?.batting_team_side === "A" ? "B" : "A");
    if (!supabase) {
      const res = startDemoInnings({
        matchId: match.id,
        userId,
        battingSide: side,
        strikerId: striker,
        nonStrikerId: nonStriker,
        bowlerId: bowler,
        inningsNumber: number
      });
      if (res.error) report(res.error);
      else {
        report(`Innings ${number} is ready. Play ball!`);
        await loadScorecard();
        notifyMatchUpdate();
      }
      setSaving(false);
      return;
    }
    const { error } = await supabase.rpc("skor_start_innings", { p_match_id: match.id, p_batting_side: side, p_striker_id: striker, p_non_striker_id: nonStriker, p_bowler_id: bowler, p_innings_number: number });
    if (error) report(error.message); else { report(`Innings ${number} is ready. Play ball!`); await loadScorecard(); notifyMatchUpdate(); }
    setSaving(false);
  }

  async function persistActivePlayers(nextStriker: string, nextNonStriker: string, nextBowler: string, toastMessage?: string) {
    if (!match || !activeInnings || !canScore) return;
    setStriker(nextStriker);
    setNonStriker(nextNonStriker);
    setBowler(nextBowler);
    if (!supabase) {
      const res = setDemoActivePlayers(match.id, activeInnings.id, userId, {
        strikerId: nextStriker,
        nonStrikerId: nextNonStriker,
        bowlerId: nextBowler
      });
      if (res.error) report(res.error);
      else {
        await loadScorecard();
        if (toastMessage) report(toastMessage);
      }
      return;
    }
    const { error } = await supabase.rpc("skor_set_active_players", {
      p_match_id: match.id,
      p_innings_id: activeInnings.id,
      p_striker_id: nextStriker,
      p_non_striker_id: nextNonStriker,
      p_bowler_id: nextBowler
    });
    if (!error) {
      await loadScorecard();
      if (toastMessage) report(toastMessage);
    } else {
      // Fallback if 006 RPC hasn't been applied yet: keep local state updated for the next delivery
      if (toastMessage) report(toastMessage);
    }
  }

  async function recordDelivery(options: {
    batterRuns: number;
    extraType: "wide" | "no_ball" | "bye" | "leg_bye" | "penalty" | null;
    extraRuns: number;
    wicket?: boolean;
  }) {
    if (!match || !activeInnings || !canScore) return;
    if (needsNewBowlerForOver) {
      setBowlerModalOpen(true);
      report("Over complete — select the next bowler first.");
      return;
    }
    if (!striker || !nonStriker || !bowler) { report("Select the active batters and bowler first."); return; }
    const isWicket = Boolean(options.wicket);
    const maxWickets = Math.min(10, Math.max(1, (battingXI.length || 11) - 1));
    if (isWicket && !dismissed) { report("Select the dismissed batter."); return; }
    if (isWicket && activeInnings.wickets < maxWickets - 1 && !replacement) { report("Select the incoming batter."); return; }
    if (isWicket && isFreeHit && !["run_out", "retired_out", "obstructing_field"].includes(wicketType)) {
      report("On a Free Hit, a batter can only be out via Run Out or Retired Out.");
      return;
    }
    setSaving(true);
    if (!supabase) {
      const res = recordDemoDelivery({
        matchId: match.id,
        inningsId: activeInnings.id,
        userId,
        strikerId: striker,
        nonStrikerId: nonStriker,
        bowlerId: bowler,
        batterRuns: options.batterRuns,
        extraType: options.extraType,
        extraRuns: options.extraRuns,
        isWicket,
        wicketType: isWicket ? wicketType : null,
        dismissedPlayerId: isWicket ? dismissed : null,
        nextBatterId: isWicket ? (replacement || null) : null,
        maxWickets
      });
      if (res.error) report(res.error);
      else {
        const event = isWicket
          ? "WICKET!"
          : options.batterRuns === 6
          ? "SIX!"
          : options.batterRuns === 4
          ? "FOUR!"
          : options.extraType === "wide"
          ? `WIDE (${options.extraRuns})`
          : options.extraType === "no_ball"
          ? `NO BALL${options.batterRuns ? ` +${options.batterRuns}` : ""}`
          : options.extraType
          ? `${options.extraType.replace("_", " ").toUpperCase()} ${options.extraRuns}`
          : options.batterRuns === 0
          ? "DOT BALL"
          : `+${options.batterRuns}`;
        report(event);
        setMoment(isWicket ? "WICKET!" : options.batterRuns === 6 ? "SIX!" : options.batterRuns === 4 ? "FOUR!" : "");
        setExtraPanel(null); setWicketOpen(false); setDismissed(""); setReplacement(""); setWicketRuns(0);
        await loadScorecard();
        notifyMatchUpdate();
      }
      setSaving(false);
      return;
    }
    const { error } = await supabase.rpc("skor_record_delivery", {
      p_match_id: match.id, p_innings_id: activeInnings.id,
      p_striker_id: striker, p_non_striker_id: nonStriker, p_bowler_id: bowler,
      p_batter_runs: options.batterRuns,
      p_extra_type: options.extraType,
      p_extra_runs: options.extraRuns,
      p_is_wicket: isWicket, p_wicket_type: isWicket ? wicketType : null,
      p_dismissed_player_id: isWicket ? dismissed : null,
      p_next_batter_id: isWicket ? (replacement || null) : null,
      p_commentary: isWicket ? `${wicketType.replaceAll("_", " ")} — ${playerName(dismissed)}` : null
    });
    if (error) report(error.message);
    else {
      const event = isWicket
        ? "WICKET!"
        : options.batterRuns === 6
        ? "SIX!"
        : options.batterRuns === 4
        ? "FOUR!"
        : options.extraType === "wide"
        ? `WIDE (${options.extraRuns})`
        : options.extraType === "no_ball"
        ? `NO BALL${options.batterRuns ? ` +${options.batterRuns}` : ""}`
        : options.extraType
        ? `${options.extraType.replace("_", " ").toUpperCase()} ${options.extraRuns}`
        : options.batterRuns === 0
        ? "DOT BALL"
        : `+${options.batterRuns}`;
      report(event);
      setMoment(isWicket ? "WICKET!" : options.batterRuns === 6 ? "SIX!" : options.batterRuns === 4 ? "FOUR!" : "");
      setExtraPanel(null); setWicketOpen(false); setDismissed(""); setReplacement(""); setWicketRuns(0);
      await loadScorecard();
      notifyMatchUpdate();
    }
    setSaving(false);
  }

  async function deleteMatch() {
    if (!match || !canScore) return;
    if (!window.confirm(`Delete “${match.title}”? This permanently removes its innings and ball-by-ball scorecard.`)) return;
    setSaving(true);
    if (!supabase) {
      if (deleteDemoMatch(match.id, userId)) {
        report("Match deleted.");
        notifyMatchUpdate();
        onBack?.();
      } else {
        report("Only the match creator can delete this match.");
      }
      setSaving(false);
      return;
    }
    const { error } = await supabase.from("matches").delete().eq("id", match.id).eq("created_by", authUserId!);
    if (error) report(`Could not delete match: ${error.message}`);
    else { report("Match deleted."); notifyMatchUpdate(); onBack?.(); }
    setSaving(false);
  }

  async function undoLast() {
    if (!match || !activeInnings || !canScore) return;
    setSaving(true);
    if (!supabase) {
      const res = undoDemoLastDelivery(match.id, activeInnings.id, userId);
      if (res.error) report(res.error);
      else { report("Last delivery removed."); await loadScorecard(); notifyMatchUpdate(); }
      setSaving(false);
      return;
    }
    const { error } = await supabase.rpc("skor_undo_last_delivery", { p_match_id: match.id, p_innings_id: activeInnings.id });
    if (error) report(error.message); else { report("Last delivery removed."); await loadScorecard(); notifyMatchUpdate(); }
    setSaving(false);
  }

  async function openPlayerStats(player: Player) {
    setSelectedPlayer(player);
    setPlayerDeliveries([]);
    setPlayerInningsMap({});
    if (!supabase) {
      const allDel = readAllDemoDeliveries().filter(
        (d) => d.striker_id === player.id || d.non_striker_id === player.id || d.bowler_id === player.id || d.dismissed_player_id === player.id
      );
      const map: Record<string, string> = {};
      readAllDemoInnings().forEach((inn) => { map[inn.id] = inn.match_id; });
      setPlayerInningsMap(map);
      setPlayerDeliveries(allDel);
      return;
    }
    const [delRes, innRes] = await Promise.all([
      supabase.from("cricket_deliveries").select("*").or(`striker_id.eq.${player.id},non_striker_id.eq.${player.id},bowler_id.eq.${player.id},dismissed_player_id.eq.${player.id}`),
      supabase.from("match_innings").select("id,match_id")
    ]);
    if (delRes.error) { report(`Could not load player statistics: ${delRes.error.message}`); return; }
    const map: Record<string, string> = {};
    (innRes.data || []).forEach((inn: { id: string; match_id: string }) => { map[inn.id] = inn.match_id; });
    setPlayerInningsMap(map);
    setPlayerDeliveries((delRes.data || []) as Delivery[]);
  }

  const playerBatting = playerDeliveries.filter(d => d.striker_id === selectedPlayer?.id);
  const playerCreaseInnings = new Set(
    playerDeliveries
      .filter(d => d.striker_id === selectedPlayer?.id || d.non_striker_id === selectedPlayer?.id || d.dismissed_player_id === selectedPlayer?.id)
      .map(d => d.innings_id)
  );
  const playerBowling = playerDeliveries.filter(d => d.bowler_id === selectedPlayer?.id);
  const playerRuns = playerBatting.reduce((n, d) => n + d.batter_runs, 0);
  const playerBalls = playerBatting.filter(d => d.extra_type !== "wide").length;
  const playerDotBalls = playerBatting.filter(d => d.extra_type !== "wide" && d.batter_runs === 0 && !d.is_wicket).length;
  const playerOuts = new Set(playerDeliveries.filter(d => d.is_wicket && d.dismissed_player_id === selectedPlayer?.id).map(d => d.innings_id)).size;
  const playerInnings = playerCreaseInnings.size;
  const playerNotOuts = Math.max(0, playerInnings - playerOuts);
  const playerScores = [...playerCreaseInnings].map(id => playerBatting.filter(d => d.innings_id === id).reduce((n, d) => n + d.batter_runs, 0));
  const playerHighest = playerScores.length ? Math.max(...playerScores) : 0;
  const playerFifties = playerScores.filter(n => n >= 50 && n < 100).length;
  const playerHundreds = playerScores.filter(n => n >= 100).length;
  const playerAverage = playerOuts ? (playerRuns / playerOuts).toFixed(2) : playerRuns.toFixed(2);
  const playerWickets = playerBowling.filter(d => d.is_wicket && !["run_out", "retired_out", "obstructing_field"].includes(d.wicket_type || "")).length;
  const playerConceded = playerBowling.reduce((n, d) => n + d.batter_runs + (["wide", "no_ball"].includes(d.extra_type || "") ? d.extra_runs : 0), 0);
  const playerOvers = playerBowling.filter(d => d.is_legal_ball).length;
  const playerBowlingInningsIds = [...new Set(playerBowling.map(d => d.innings_id))];
  const playerMatches = new Set([
    ...[...playerCreaseInnings].map(id => playerInningsMap[id] || id),
    ...playerBowlingInningsIds.map(id => playerInningsMap[id] || id)
  ]).size;
  const bowlingSpellStats = playerBowlingInningsIds.map(innId => {
    const balls = playerBowling.filter(d => d.innings_id === innId);
    const w = balls.filter(d => d.is_wicket && !["run_out", "retired_out", "obstructing_field"].includes(d.wicket_type || "")).length;
    const r = balls.reduce((n, d) => n + d.batter_runs + (["wide", "no_ball"].includes(d.extra_type || "") ? d.extra_runs : 0), 0);
    const byOver = new Map<number, { legal: number; conceded: number }>();
    balls.forEach(d => {
      const cur = byOver.get(d.over_number) || { legal: 0, conceded: 0 };
      if (d.is_legal_ball) cur.legal += 1;
      cur.conceded += d.batter_runs + (["wide", "no_ball"].includes(d.extra_type || "") ? d.extra_runs : 0);
      byOver.set(d.over_number, cur);
    });
    const maidens = [...byOver.values()].filter(o => o.legal >= 6 && o.conceded === 0).length;
    return { w, r, maidens };
  });
  const playerMaidens = bowlingSpellStats.reduce((n, s) => n + s.maidens, 0);
  const playerThreeWickets = bowlingSpellStats.filter(s => s.w >= 3).length;
  const bestSpell = bowlingSpellStats.sort((a, b) => b.w - a.w || a.r - b.r)[0];
  const playerBestBowling = bestSpell ? `${bestSpell.w}/${bestSpell.r}` : "—";
  const playerBowlingAvg = playerWickets ? (playerConceded / playerWickets).toFixed(2) : "—";
  const playerBowlingSR = playerWickets ? (playerOvers / playerWickets).toFixed(1) : "—";

  const statsModal = (
    <AnimatePresence>{selectedPlayer && <motion.div className="cw-modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={() => setSelectedPlayer(null)}><motion.div className="cw-modal cw-player-stats-modal" initial={{y:18,opacity:0}} animate={{y:0,opacity:1}} exit={{y:12,opacity:0}} onClick={e => e.stopPropagation()}><button className="cw-modal-close" onClick={() => setSelectedPlayer(null)}><X/></button><span className="cw-eyebrow">FULL CAREER STATS · SKOR PLAYER CARD</span><h2>{selectedPlayer.profile_name}</h2><p>{selectedPlayer.full_name || "SKOR player"} · {selectedPlayer.city || "City not added"}{selectedPlayer.playing_role ? ` · ${selectedPlayer.playing_role}` : ""}</p>
      <div className="cw-stats-section-title">BATTING CAREER</div>
      <div className="cw-player-stat-grid">
        <div><b>{playerMatches}</b><small>MATCHES</small></div>
        <div><b>{playerInnings}</b><small>INNINGS</small></div>
        <div><b>{playerNotOuts}</b><small>NOT OUTS</small></div>
        <div><b>{playerRuns}</b><small>RUNS</small></div>
        <div><b>{playerHighest}</b><small>HIGH SCORE</small></div>
        <div><b>{playerAverage}</b><small>BATTING AVG</small></div>
        <div><b>{playerBalls ? (playerRuns/playerBalls*100).toFixed(1) : "0.0"}</b><small>STRIKE RATE</small></div>
        <div><b>{playerFifties}/{playerHundreds}</b><small>50s / 100s</small></div>
        <div><b>{playerBatting.filter(d=>d.batter_runs===4).length}/{playerBatting.filter(d=>d.batter_runs===6).length}</b><small>4s / 6s</small></div>
      </div>
      <div className="cw-stats-section-title">BOWLING CAREER</div>
      <div className="cw-player-stat-grid">
        <div><b>{playerBowlingInningsIds.length}</b><small>BOWL INNINGS</small></div>
        <div><b>{oversText(playerOvers)}</b><small>OVERS</small></div>
        <div><b>{playerMaidens}</b><small>MAIDENS</small></div>
        <div><b>{playerConceded}</b><small>RUNS CONCEDED</small></div>
        <div><b>{playerWickets}</b><small>WICKETS</small></div>
        <div><b>{playerBestBowling}</b><small>BEST BOWLING</small></div>
        <div><b>{playerOvers ? (playerConceded/(playerOvers/6)).toFixed(2) : "0.00"}</b><small>ECONOMY</small></div>
        <div><b>{playerBowlingAvg}</b><small>BOWL AVG</small></div>
        <div><b>{playerBowlingSR}</b><small>BOWL SR</small></div>
      </div>
      <div className="cw-player-stat-footer">
        <span>Balls faced <b>{playerBalls}</b></span>
        <span>Dot balls faced <b>{playerDotBalls}</b></span>
        <span>3W+ hauls <b>{playerThreeWickets}</b></span>
        <span>Times out <b>{playerOuts}</b></span>
      </div></motion.div></motion.div>}</AnimatePresence>
  );

  if (mode === "players") return <div className="cricket-workspace">
    <div className="cw-heading"><div><span className="cw-eyebrow">STEP 01 · BUILD YOUR PLAYER ROSTER</span><h1>Players <em>directory.</em></h1><p>Add players manually here first, then assign them to teams. Select any player to inspect their full career statistics.</p></div><div className="cw-count"><Users/><b>{players.length}</b><small>PLAYERS</small></div></div>
    <form className="cw-panel cw-add-player-form" onSubmit={addManualPlayer}>
      <div className="cw-panel-title"><span className="cw-icon"><UserPlus/></span><div><b>Add a player manually</b><small>Register players here before adding them to teams</small></div></div>
      <div className="cw-add-player-grid">
        <label>Username <input required value={newPlayerHandle} onChange={e => setNewPlayerHandle(e.target.value)} placeholder="e.g. virat_18" maxLength={20}/></label>
        <label>Full name <input value={newPlayerFullName} onChange={e => setNewPlayerFullName(e.target.value)} placeholder="Full name (optional)" maxLength={60}/></label>
        <label>City <input value={newPlayerCity} onChange={e => setNewPlayerCity(e.target.value)} placeholder="City (optional)" maxLength={50}/></label>
        <label>Role <select value={newPlayerRole} onChange={e => setNewPlayerRole(e.target.value)}>{playerRoles.map(r => <option key={r} value={r}>{r}</option>)}</select></label>
      </div>
      <div className="cw-add-player-actions">
        <button className="cw-primary" disabled={saving}>{saving ? "ADDING..." : "ADD PLAYER →"}</button>
        {onNavigate && <button type="button" className="cw-secondary-link" onClick={() => onNavigate("teams")}>NEXT: ASSIGN TO TEAMS →</button>}
      </div>
    </form>
    <div className="cw-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search players by name, city or role..."/></div>
    <div className="cw-player-grid">{filteredPlayers.map(p => <motion.article layout key={p.id} role="button" tabIndex={0} onClick={() => void openPlayerStats(p)} onKeyDown={e => { if (e.key === "Enter") void openPlayerStats(p); }} className="cw-player-card cw-player-clickable"><div className="cw-avatar">{p.profile_name.slice(0,1).toUpperCase()}</div><div><b>{p.profile_name}</b><small>{p.full_name || "SKOR player"}{p.playing_role ? ` · ${p.playing_role}` : ""}</small><span>{p.city || "City not added"}</span></div><span className="cw-member"><ShieldCheck size={13}/> VIEW STATS</span></motion.article>)}</div>
    {!filteredPlayers.length && <div className="cw-empty">No players found. Add a player above or try another search.</div>}
    {statsModal}
  </div>;

  if (mode === "community") return <div className="cricket-workspace">
    <div className="cw-heading"><div><span className="cw-eyebrow">ALL PLAYERS IN THE DATABASE</span><h1>Meet the <em>community.</em></h1><p>Every registered SKOR member and added player across the database. Select any player to view full batting and bowling stats.</p></div><div className="cw-count"><Users/><b>{players.length}</b><small>ALL PLAYERS</small></div></div>
    <div className="cw-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search all players by name, city or role..."/></div>
    <div className="cw-player-grid">{filteredPlayers.map(p => <motion.article layout key={p.id} role="button" tabIndex={0} onClick={() => void openPlayerStats(p)} onKeyDown={e => { if (e.key === "Enter") void openPlayerStats(p); }} className="cw-player-card cw-player-clickable"><div className="cw-avatar">{p.profile_name.slice(0,1).toUpperCase()}</div><div><b>{p.profile_name}</b><small>{p.full_name || "SKOR player"}{p.playing_role ? ` · ${p.playing_role}` : ""}</small><span>{p.city || "City not added"}</span></div><span className="cw-member"><ShieldCheck size={13}/> VIEW STATS</span></motion.article>)}</div>
    {!filteredPlayers.length && <div className="cw-empty">No players in the database yet.</div>}
    {statsModal}
  </div>;

  if (mode === "teams") return <div className="cricket-workspace">
    <div className="cw-heading"><div><span className="cw-eyebrow">STEP 02 · BUILD YOUR SQUAD</span><h1>Teams that <em>rise together.</em></h1><p>Create your cricket team and add players from the Players directory. Teams created here power match creation and Playing XIs.</p></div><div className="cw-count"><Award/><b>{teams.length}</b><small>TEAMS</small></div></div>
    <div className="cw-team-layout">
      <form className="cw-panel cw-create-team" onSubmit={createTeam}><div className="cw-panel-title"><span className="cw-icon"><Plus/></span><div><b>Create a team</b><small>Start your own cricket unit</small></div></div><label>Team name<input required value={teamName} onChange={e => setTeamName(e.target.value)} placeholder="e.g. Bengaluru Blazers" maxLength={50}/></label><label>Home city <span>OPTIONAL</span><input value={teamCity} onChange={e => setTeamCity(e.target.value)} placeholder="e.g. Bengaluru" maxLength={60}/></label><button className="cw-primary" disabled={saving}>{saving ? "CREATING..." : "CREATE TEAM  →"}</button></form>
      <div className="cw-panel cw-roster-panel"><div className="cw-panel-title"><span className="cw-icon"><Users/></span><div><b>Team directory</b><small>{teams.length} public cricket teams</small></div></div>
        {teams.map(t => <button key={t.id} className={`cw-team-row ${selectedTeam === t.id ? "selected" : ""}`} onClick={() => { setSelectedTeam(t.id); setSelectedPlayers([]); }}><span className="cw-team-mark">{(t.short_name || t.name).slice(0,2)}</span><span><b>{t.name}</b><small>{t.home_city || "SKOR cricket team"} · {teamMembers[t.id]?.length || 0} players</small></span>{t.created_by === userId && <span className="cw-owner"><Crown size={13}/> OWNER</span>}<ChevronDown size={16}/></button>)}
        {!teams.length && <div className="cw-empty">No teams yet. Create the first SKOR cricket team.</div>}
      </div>
    </div>
    {selectedTeam && <div className="cw-panel cw-add-players">
      <div className="cw-panel-title">
        <span className="cw-icon"><Plus/></span>
        <div><b>Add players to {teams.find(t => t.id === selectedTeam)?.name}</b><small>Select players from the Players module ({players.length} available)</small></div>
        {onNavigate && <button type="button" className="cw-secondary-link cw-right-link" onClick={() => onNavigate("players")}>+ ADD IN PLAYERS</button>}
      </div>
      <div className="cw-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a player from Players directory..."/></div>
      <div className="cw-select-grid">{filteredPlayers.map(p => <label key={p.id} className="cw-select-player"><input type="checkbox" checked={selectedPlayers.includes(p.id)} disabled={p.id === userId || (teamMembers[selectedTeam] || []).includes(p.id)} onChange={e => setSelectedPlayers(old => e.target.checked ? [...old,p.id] : old.filter(x => x !== p.id))}/><span className="cw-avatar small">{p.profile_name.slice(0,1).toUpperCase()}</span><span><b>{p.profile_name}</b><small>{(teamMembers[selectedTeam] || []).includes(p.id) ? "Already in squad" : p.city || p.playing_role || "SKOR player"}</small></span></label>)}</div>
      <div className="cw-current-squad"><b>Current squad ({(teamMembers[selectedTeam] || []).length})</b><div>{(teamMembers[selectedTeam] || []).map(id => <span key={id}>{players.find(p=>p.id===id)?.profile_name || "SKOR Player"}</span>)}</div></div>
      <button className="cw-primary" disabled={saving || selectedPlayers.length === 0 || teams.find(t => t.id === selectedTeam)?.created_by !== userId} onClick={addPlayersToTeam}>ADD {selectedPlayers.length || "SELECTED"} PLAYERS  →</button>
      {teams.find(t => t.id === selectedTeam)?.created_by !== userId && <small className="cw-hint">Only the team creator can manage its roster.</small>}
    </div>}
    <div className="cw-footnote">Add new players in Players first, then assign them to teams here.</div>
  </div>;

  if (!match) return <div className="cricket-workspace"><div className="cw-empty">Choose a cricket match to open its scorecard.</div>{onBack && <button className="cw-back" onClick={onBack}><ArrowLeft size={15}/> Back to matches</button>}</div>;

  const displayInnings = innings.find(x => x.id === scorecardInningsId) || activeInnings;
  const displayDeliveries = allDeliveries.filter(d => d.innings_id === displayInnings?.id);
  const displayBattingTeam = displayInnings?.batting_team_side === "B" ? match.teamB : match.teamA;
  const dismissedIds = new Set(displayDeliveries.filter(d => d.is_wicket && d.dismissed_player_id).map(d => d.dismissed_player_id as string));
  const activeDismissedIds = new Set(deliveries.filter(d => d.is_wicket && d.dismissed_player_id).map(d => d.dismissed_player_id as string));
  const maxWicketsInInnings = Math.min(10, Math.max(1, (battingXI.length || 11) - 1));
  const displayXiA = playingXIA.length ? playingXIA : (match.teamAId ? (teamMembers[match.teamAId] || []).slice(0, 11) : []);
  const displayXiB = playingXIB.length ? playingXIB : (match.teamBId ? (teamMembers[match.teamBId] || []).slice(0, 11) : []);

  // Helper to compute live batter stats for any batter in a given delivery stream
  const batterLine = (id: string | null, stream: Delivery[]) => {
    if (!id) return { runs: 0, balls: 0, fours: 0, sixes: 0, sr: "0.0" };
    const faced = stream.filter(d => d.striker_id === id);
    const runs = faced.reduce((s, d) => s + d.batter_runs, 0);
    const balls = faced.filter(d => d.extra_type !== "wide").length;
    const fours = faced.filter(d => d.batter_runs === 4).length;
    const sixes = faced.filter(d => d.batter_runs === 6).length;
    return { runs, balls, fours, sixes, sr: balls ? (runs / balls * 100).toFixed(1) : "0.0" };
  };

  // Helper to compute bowler stats (with Maidens) for a given bowler in a delivery stream
  const bowlerLine = (id: string | null, stream: Delivery[]) => {
    if (!id) return { balls: 0, maidens: 0, conceded: 0, wickets: 0, econ: "0.00" };
    const bowled = stream.filter(d => d.bowler_id === id);
    const balls = bowled.filter(d => d.is_legal_ball).length;
    const conceded = bowled.reduce((s, d) => s + d.batter_runs + (d.extra_type === "wide" || d.extra_type === "no_ball" ? d.extra_runs : 0), 0);
    const wickets = bowled.filter(d => d.is_wicket && !["run_out", "retired_out", "obstructing_field"].includes(d.wicket_type || "")).length;
    const byOver = new Map<number, { legal: number; conceded: number }>();
    bowled.forEach(d => {
      const cur = byOver.get(d.over_number) || { legal: 0, conceded: 0 };
      if (d.is_legal_ball) cur.legal += 1;
      cur.conceded += d.batter_runs + (d.extra_type === "wide" || d.extra_type === "no_ball" ? d.extra_runs : 0);
      byOver.set(d.over_number, cur);
    });
    const maidens = [...byOver.values()].filter(o => o.legal >= 6 && o.conceded === 0).length;
    return { balls, maidens, conceded, wickets, econ: balls ? (conceded / (balls / 6)).toFixed(2) : "0.00" };
  };

  const battingStats = players.map(p => {
    const line = batterLine(p.id, displayDeliveries);
    const out = dismissedIds.has(p.id);
    const wicketDel = displayDeliveries.find(d => d.is_wicket && d.dismissed_player_id === p.id);
    return { p, ...line, out, dismissalText: wicketDel ? `${(wicketDel.wicket_type || "out").replaceAll("_", " ")}${wicketDel.bowler_id && wicketDel.wicket_type !== "run_out" ? ` b ${playerName(wicketDel.bowler_id)}` : ""}` : "" };
  }).filter(x => x.balls || x.runs || x.out || x.p.id === displayInnings?.striker_id || x.p.id === displayInnings?.non_striker_id);

  const bowlingStats = players.map(p => {
    const line = bowlerLine(p.id, displayDeliveries);
    return { p, ...line };
  }).filter(x => x.balls || x.conceded || x.wickets || x.p.id === displayInnings?.bowler_id);

  let fallRuns = 0;
  let fallWickets = 0;
  const fallsOfWickets = displayDeliveries.map(d => {
    fallRuns += d.batter_runs + d.extra_runs;
    if (!d.is_wicket) return null;
    fallWickets += 1;
    return { wicket: fallWickets, score: fallRuns, over: `${d.over_number}.${d.ball_in_over}`, batter: playerName(d.dismissed_player_id) };
  }).filter(Boolean) as { wicket: number; score: number; over: string; batter: string }[];
  const extrasBreakdown = ["wide", "no_ball", "bye", "leg_bye", "penalty"].map(type => ({ type, runs: displayDeliveries.filter(d => d.extra_type === type).reduce((n,d) => n + d.extra_runs, 0) })).filter(x => x.runs > 0);

  // Group deliveries by over for clean current-over & OVERS tab rendering
  const activeOverNumber = activeInnings ? Math.floor(activeInnings.legal_balls / 6) : 0;
  const currentOverDeliveries = activeInnings && !activeInnings.is_completed
    ? deliveries.filter(d => d.over_number === activeOverNumber)
    : [];
  const oversGrouped = [...new Set(displayDeliveries.map(d => d.over_number))].sort((a, b) => b - a).map(overNo => {
    const balls = displayDeliveries.filter(d => d.over_number === overNo);
    const overRuns = balls.reduce((s, d) => s + d.batter_runs + d.extra_runs, 0);
    const bowlerIds = [...new Set(balls.map(d => d.bowler_id).filter(Boolean))] as string[];
    return { overNo, balls, overRuns, bowlers: bowlerIds.map(id => playerName(id)).join(", ") };
  });

  // Chase / match result status line
  const maxBallsInMatch = (match.overs || 20) * 6;
  const ballsRemaining = activeInnings ? Math.max(0, maxBallsInMatch - activeInnings.legal_balls) : 0;
  const runsNeeded = activeInnings?.target_runs ? Math.max(0, activeInnings.target_runs - activeInnings.total_runs) : 0;
  const requiredRunRate = ballsRemaining > 0 && runsNeeded > 0 ? (runsNeeded / (ballsRemaining / 6)).toFixed(2) : "0.00";

  let matchStatusBanner = "";
  if (match.status === "completed" && innings.length === 2) {
    const inn1 = innings.find(x => x.innings_number === 1);
    const inn2 = innings.find(x => x.innings_number === 2);
    if (inn1 && inn2) {
      const team1Name = inn1.batting_team_side === "A" ? match.teamA : match.teamB;
      const team2Name = inn2.batting_team_side === "A" ? match.teamA : match.teamB;
      if (inn2.total_runs >= (inn1.total_runs + 1)) {
        const wicketsLeft = Math.max(1, (inn2.batting_team_side === "A" ? displayXiA.length || 11 : displayXiB.length || 11) - 1 - inn2.wickets);
        matchStatusBanner = `${team2Name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`;
      } else if (inn1.total_runs > inn2.total_runs) {
        const diff = inn1.total_runs - inn2.total_runs;
        matchStatusBanner = `${team1Name} won by ${diff} run${diff === 1 ? "" : "s"}`;
      } else {
        matchStatusBanner = "Match tied";
      }
    }
  } else if (activeInnings?.innings_number === 2 && activeInnings.target_runs) {
    matchStatusBanner = `${battingTeam} need ${runsNeeded} run${runsNeeded === 1 ? "" : "s"} in ${ballsRemaining} ball${ballsRemaining === 1 ? "" : "s"} · RRR ${requiredRunRate}`;
  }

  const liveStrikerStats = batterLine(activeInnings?.striker_id || null, deliveries);
  const liveNonStrikerStats = batterLine(activeInnings?.non_striker_id || null, deliveries);
  const liveBowlerStats = bowlerLine(activeInnings?.bowler_id || null, deliveries);

  return <div className="cricket-workspace">
    <AnimatePresence>{moment && <motion.div className={`cw-moment ${moment === "WICKET!" ? "is-wicket" : moment === "SIX!" ? "is-six" : "is-four"}`} initial={{opacity:0,scale:.65,rotate:-8}} animate={{opacity:1,scale:1,rotate:0}} exit={{opacity:0,scale:1.25,y:-25}} transition={{type:"spring",stiffness:240,damping:16}}><span>{moment === "WICKET!" ? "✕" : moment === "SIX!" ? "✦" : "➜"}</span><b>{moment}</b><small>{moment === "WICKET!" ? "THE GAME JUST SHIFTED" : "THAT'S A BIG ONE"}</small></motion.div>}</AnimatePresence>
    <button className="cw-back" onClick={onBack}><ArrowLeft size={15}/> All matches</button>

    <div className="cw-score-hero">
      <div className="cw-score-top">
        <span className="cw-live"><i/> {match.status === "completed" ? "MATCH COMPLETE" : "LIVE SCORECARD"}</span>
        <span>{match.format} ({match.overs} ov) · {match.venue}</span>
      </div>
      <h1>{match.title}</h1>
      <div className="cw-score-versus">
        <div><small>{match.teamA}</small><strong>{match.scoreA}/{match.wicketsA}</strong><span>{match.oversA.toFixed(1)} overs</span></div>
        <b>VS</b>
        <div><small>{match.teamB}</small><strong>{match.scoreB}/{match.wicketsB}</strong><span>{match.oversB.toFixed(1)} overs</span></div>
      </div>
      {matchStatusBanner && <div className="cw-hero-status">{matchStatusBanner}</div>}
      <div className="cw-score-footer"><span>{match.date}</span><span>{match.host === "SKOR Player" ? "SKOR Community" : `Created by ${match.host}`}</span></div>
    </div>

    {canScore && <div className="cw-owner-actions"><span><Crown size={14}/> MATCH CREATOR CONTROLS · SCORING &amp; MANAGEMENT</span><button type="button" className="cw-delete-match" disabled={saving} onClick={deleteMatch}><X size={14}/> DELETE MATCH</button></div>}
    {!canScore && <div className="cw-readonly"><ShieldCheck size={17}/> Spectator mode · Only the match creator can update or delete this match.</div>}

    {canScore && !activeInnings && <div className="cw-panel cw-innings-setup"><div className="cw-panel-title"><span className="cw-icon"><Zap/></span><div><b>Confirm both playing XIs</b><small>Select 2–11 players from each saved team roster before starting live scoring.</small></div></div>
      <div className="cw-xi-grid">{([{side:"A",name:match.teamA,ids:playingXIA,set:setPlayingXIA,roster:match.teamAId ? (teamMembers[match.teamAId] || []) : []},{side:"B",name:match.teamB,ids:playingXIB,set:setPlayingXIB,roster:match.teamBId ? (teamMembers[match.teamBId] || []) : []}] as const).map(team=><section className="cw-xi-team" key={team.side}><header><b>{team.name}</b><span>{team.ids.length}/11 SELECTED</span></header><div className="cw-xi-list">{team.roster.map(id=>{const player=players.find(p=>p.id===id);if(!player)return null;const checked=team.ids.includes(id);return <label key={id}><input type="checkbox" checked={checked} disabled={!checked && team.ids.length>=11} onChange={e=>team.set(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}/><span>{player.profile_name}</span></label>;})}{team.roster.length===0&&<small>Add players to this team in Teams first.</small>}</div></section>)}</div>
      <div className="cw-xi-preview">
        <div><b>{match.teamA} Playing XI ({playingXIA.length})</b><div className="cw-xi-chips">{playingXIA.length ? playingXIA.map((id, idx) => <span key={id}>{idx + 1}. {playerName(id)}</span>) : <small>No players selected</small>}</div></div>
        <div><b>{match.teamB} Playing XI ({playingXIB.length})</b><div className="cw-xi-chips">{playingXIB.length ? playingXIB.map((id, idx) => <span key={id}>{idx + 1}. {playerName(id)}</span>) : <small>No players selected</small>}</div></div>
      </div>
      <label>Batting first<select value={battingSide} onChange={e=>{setBattingSide(e.target.value as "A"|"B");setStriker("");setNonStriker("");setBowler("");}}><option value="A">{match.teamA}</option><option value="B">{match.teamB}</option></select></label>
      <PlayerSelect label="Striker" value={striker} players={battingPlayers} onChange={setStriker}/>
      <PlayerSelect label="Non-striker" value={nonStriker} players={battingPlayers} onChange={setNonStriker}/>
      <PlayerSelect label="Opening bowler" value={bowler} players={bowlingPlayers} onChange={setBowler}/>
      <button className="cw-primary" disabled={saving || playingXIA.length<2 || playingXIB.length<2} onClick={() => startInnings(1)}>START INNINGS →</button>
    </div>}

    {activeInnings && <>
      <div className="cw-innings-strip">
        <div><small>INNINGS {activeInnings.innings_number} · BATTING</small><b>{battingTeam}</b></div>
        <div className="cw-total"><strong>{activeInnings.total_runs}/{activeInnings.wickets}</strong><small>{oversText(activeInnings.legal_balls)} / {match.overs} OVERS</small></div>
        <div><small>CRR{activeInnings.target_runs ? " · RRR" : ""}</small><b>{activeInnings.legal_balls ? (activeInnings.total_runs / (activeInnings.legal_balls / 6)).toFixed(2) : "0.00"}{activeInnings.target_runs ? ` · ${requiredRunRate}` : ""}</b></div>
      </div>

      {/* Live At the Crease card (CricHeroes style) */}
      <div className="cw-panel cw-live-crease">
        <div className="cw-panel-title">
          <div><b>At the crease</b><small>{bowlingTeam} bowling</small></div>
          <div className="cw-crease-badges">
            {isFreeHit && <span className="cw-free-hit-pill">FREE HIT</span>}
            <span className="cw-over-pill">{oversText(activeInnings.legal_balls)} OV</span>
          </div>
        </div>
        <div className="cw-crease-grid">
          <div className="cw-crease-row is-striker">
            <span><b className="cw-star">✦</b> {playerName(activeInnings.striker_id)}</span>
            <strong>{liveStrikerStats.runs}* <small>({liveStrikerStats.balls}) · {liveStrikerStats.fours}×4 {liveStrikerStats.sixes}×6 · SR {liveStrikerStats.sr}</small></strong>
          </div>
          <div className="cw-crease-row">
            <span><b className="cw-star muted">•</b> {playerName(activeInnings.non_striker_id)}</span>
            <strong>{liveNonStrikerStats.runs} <small>({liveNonStrikerStats.balls}) · {liveNonStrikerStats.fours}×4 {liveNonStrikerStats.sixes}×6 · SR {liveNonStrikerStats.sr}</small></strong>
          </div>
          <div className="cw-crease-bowler">
            <span>Bowler: <b>{playerName(activeInnings.bowler_id)}</b></span>
            <span>{oversText(liveBowlerStats.balls)}-{liveBowlerStats.maidens}-{liveBowlerStats.conceded}-{liveBowlerStats.wickets} <small>(ECON {liveBowlerStats.econ})</small></span>
          </div>
        </div>
        {canScore && !activeInnings.is_completed && (
          <div className="cw-crease-actions">
            <button type="button" className="cw-mini-btn" disabled={saving || !striker || !nonStriker} onClick={() => void persistActivePlayers(nonStriker, striker, bowler, "Strike swapped.")}>
              <ArrowLeftRight size={13}/> SWAP STRIKE
            </button>
            <button type="button" className="cw-mini-btn" disabled={saving} onClick={() => { setOverPromptRequired(false); setBowlerModalOpen(true); }}>
              <RefreshCw size={13}/> CHANGE BOWLER
            </button>
          </div>
        )}
      </div>

      {/* Current over balls + Undo */}
      <div className="cw-panel cw-over-panel">
        <div className="cw-panel-title">
          <div><b>Over {activeOverNumber + 1}</b><small>{currentOverDeliveries.length ? `${currentOverDeliveries.reduce((s, d) => s + d.batter_runs + d.extra_runs, 0)} runs in this over` : "New over ready"}</small></div>
          {canScore && <button className="cw-undo" disabled={saving || deliveries.length === 0} onClick={undoLast}><Undo2 size={14}/> UNDO</button>}
        </div>
        <div className="cw-balls">
          {currentOverDeliveries.map(d => (
            <span key={d.id} className={d.is_wicket ? "wicket-ball" : d.batter_runs === 6 ? "six-ball" : d.batter_runs === 4 ? "four-ball" : d.extra_type ? "extra-ball" : ""}>
              {formatDeliveryChip(d)}
            </span>
          ))}
          {!currentOverDeliveries.length && <small className="cw-hint">First ball of Over {activeOverNumber + 1} awaits.</small>}
        </div>
      </div>

      {/* Second innings prompt */}
      {activeInnings.is_completed && activeInnings.innings_number === 1 && canScore && (
        <div className="cw-panel cw-innings-setup">
          <b>First innings complete</b>
          <p>Target: {(activeInnings.total_runs || 0) + 1} runs. Select opening batters and bowler for {innings[0]?.batting_team_side === "A" ? match.teamB : match.teamA}.</p>
          <PlayerSelect label="Striker" value={striker} players={battingPlayers} onChange={setStriker}/>
          <PlayerSelect label="Non-striker" value={nonStriker} players={battingPlayers} onChange={setNonStriker}/>
          <PlayerSelect label="Opening bowler" value={bowler} players={bowlingPlayers} onChange={setBowler}/>
          <button className="cw-primary" disabled={saving} onClick={() => startInnings(2)}>START SECOND INNINGS →</button>
        </div>
      )}

      {/* Clean CricHeroes-style Scorer Keypad (creator only) */}
      {canScore && !activeInnings.is_completed && (
        <div className="cw-panel cw-controls">
          <div className="cw-control-heading">
            <div><span className="cw-eyebrow">SCORER CONSOLE</span><h2>Every ball <em>counts.</em></h2></div>
            <span className="cw-secure"><ShieldCheck size={14}/> CREATOR ONLY</span>
          </div>

          {needsNewBowlerForOver && (
            <div className="cw-over-alert">
              <span>Over {activeOverNumber} complete · Select a new bowler to continue.</span>
              <button type="button" onClick={() => setBowlerModalOpen(true)}>SELECT BOWLER →</button>
            </div>
          )}

          <div className="cw-run-grid">
            {[0, 1, 2, 3, 4, 6].map(n => (
              <motion.button whileTap={{ scale: .92 }} key={n} disabled={saving} className={n === 4 ? "run-four" : n === 6 ? "run-six" : ""} onClick={() => void recordDelivery({ batterRuns: n, extraType: null, extraRuns: 0 })}>
                {n === 0 ? "DOT" : n}{n === 4 && <small>FOUR</small>}{n === 6 && <small>SIX</small>}
              </motion.button>
            ))}
          </div>

          <div className="cw-action-keypad">
            <button type="button" disabled={saving} className={extraPanel === "wide" ? "active" : ""} onClick={() => setExtraPanel(p => p === "wide" ? null : "wide")}>WD</button>
            <button type="button" disabled={saving} className={extraPanel === "no_ball" ? "active" : ""} onClick={() => setExtraPanel(p => p === "no_ball" ? null : "no_ball")}>NB</button>
            <button type="button" disabled={saving} className={extraPanel === "bye" ? "active" : ""} onClick={() => setExtraPanel(p => p === "bye" ? null : "bye")}>BYE</button>
            <button type="button" disabled={saving} className={extraPanel === "leg_bye" ? "active" : ""} onClick={() => setExtraPanel(p => p === "leg_bye" ? null : "leg_bye")}>LB</button>
            <button type="button" disabled={saving} className="cw-wicket-key" onClick={() => { setWicketType(isFreeHit ? "run_out" : "bowled"); setWicketOpen(true); }}>✕ WICKET</button>
          </div>

          {extraPanel === "wide" && (
            <div className="cw-extra-picker">
              <span>Wide ball (+1 penalty + runs run):</span>
              <div>
                {[0, 1, 2, 3, 4].map(r => (
                  <button key={r} type="button" disabled={saving} onClick={() => void recordDelivery({ batterRuns: 0, extraType: "wide", extraRuns: 1 + r })}>
                    {r === 0 ? "Wd (1)" : `Wd+${r} (${1 + r})`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {extraPanel === "no_ball" && (
            <div className="cw-extra-picker">
              <span>No-ball (+1 penalty + runs off bat · Free Hit next):</span>
              <div>
                {[0, 1, 2, 3, 4, 6].map(r => (
                  <button key={r} type="button" disabled={saving} onClick={() => void recordDelivery({ batterRuns: r, extraType: "no_ball", extraRuns: 1 })}>
                    {r === 0 ? "Nb (1)" : `Nb+${r}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(extraPanel === "bye" || extraPanel === "leg_bye") && (
            <div className="cw-extra-picker">
              <span>{extraPanel === "bye" ? "Byes" : "Leg Byes"} (legal ball, not charged to bowler):</span>
              <div>
                {[1, 2, 3, 4].map(r => (
                  <button key={r} type="button" disabled={saving} onClick={() => void recordDelivery({ batterRuns: 0, extraType: extraPanel, extraRuns: r })}>
                    {extraPanel === "bye" ? `B ${r}` : `LB ${r}`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Innings selector + Clean Tabbed Scorecard */}
      {innings.length > 1 && (
        <div className="cw-innings-history">
          {innings.map(i => (
            <button type="button" key={i.id} className={scorecardInningsId === i.id ? "selected" : ""} onClick={() => setScorecardInningsId(i.id)}>
              <small>INNINGS {i.innings_number} · {i.batting_team_side === "A" ? match.teamA : match.teamB}</small>
              <b>{i.total_runs}/{i.wickets}</b>
              <span>{oversText(i.legal_balls)} ov · VIEW SCORECARD</span>
            </button>
          ))}
        </div>
      )}

      <div className="cw-score-tabs">
        <button type="button" className={scoreTab === "scorecard" ? "active" : ""} onClick={() => setScoreTab("scorecard")}>SCORECARD</button>
        <button type="button" className={scoreTab === "overs" ? "active" : ""} onClick={() => setScoreTab("overs")}>OVERS ({oversGrouped.length})</button>
        <button type="button" className={scoreTab === "xi" ? "active" : ""} onClick={() => setScoreTab("xi")}>PLAYING XI</button>
      </div>

      {scoreTab === "scorecard" && <>
        <div className="cw-panel cw-scorecard-panel">
          <div className="cw-panel-title"><div><b>Batting card</b><small>{displayBattingTeam} · {displayInnings?.total_runs || 0}/{displayInnings?.wickets || 0} ({oversText(displayInnings?.legal_balls || 0)} ov)</small></div><span className="cw-over-pill">{displayInnings?.wickets || 0} WKT</span></div>
          <div className="cw-table-scroll"><table className="cw-table"><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>{battingStats.map(x=><tr key={x.p.id}><td><b>{x.p.profile_name}</b><small>{x.out ? x.dismissalText : x.p.id===displayInnings?.striker_id ? "Batting *" : "Not out"}</small></td><td>{x.runs}{x.p.id===displayInnings?.striker_id?"*":""}</td><td>{x.balls}</td><td>{x.fours}</td><td>{x.sixes}</td><td>{x.balls ? (x.runs/x.balls*100).toFixed(1) : "—"}</td></tr>)}</tbody></table></div>
          <div className="cw-extras-row"><span>Extras</span><b>{displayDeliveries.reduce((n,d)=>n+d.extra_runs,0)}</b><small>{extrasBreakdown.length ? `(${extrasBreakdown.map(x => `${x.type.replace("_"," ")} ${x.runs}`).join(", ")})` : ""}</small><span className="cw-extras-total">TOTAL <b>{displayInnings?.total_runs || 0}</b></span></div>
        </div>
        <div className="cw-panel cw-scorecard-panel">
          <div className="cw-panel-title"><div><b>Bowling figures</b><small>{displayInnings?.batting_team_side === "B" ? match.teamA : match.teamB}</small></div></div>
          <div className="cw-table-scroll"><table className="cw-table"><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>ECON</th></tr></thead><tbody>{bowlingStats.map(x=><tr key={x.p.id}><td><b>{x.p.profile_name}</b></td><td>{oversText(x.balls)}</td><td>{x.maidens}</td><td>{x.conceded}</td><td>{x.wickets}</td><td>{x.econ}</td></tr>)}</tbody></table></div>
        </div>
        {fallsOfWickets.length > 0 && <div className="cw-panel cw-scorecard-panel"><div className="cw-panel-title"><div><b>Fall of wickets</b><small>Dismissals in this innings</small></div></div><div className="cw-fow-list">{fallsOfWickets.map(f => <div key={`${f.wicket}-${f.over}`}><b>{f.wicket}-{f.score}</b><span>{f.batter}</span><small>{f.over} ov</small></div>)}</div></div>}
      </>}

      {scoreTab === "overs" && (
        <div className="cw-panel cw-scorecard-panel">
          <div className="cw-panel-title"><div><b>Over-by-over summary</b><small>{displayBattingTeam} innings</small></div></div>
          {oversGrouped.length ? (
            <div className="cw-overs-list">
              {oversGrouped.map(ov => (
                <div key={ov.overNo} className="cw-over-row">
                  <div className="cw-over-meta"><b>Over {ov.overNo + 1}</b><small>{ov.bowlers || "Bowler"} · {ov.overRuns} runs</small></div>
                  <div className="cw-balls">{ov.balls.map(d => <span key={d.id} className={d.is_wicket ? "wicket-ball" : d.batter_runs === 6 ? "six-ball" : d.batter_runs === 4 ? "four-ball" : d.extra_type ? "extra-ball" : ""}>{formatDeliveryChip(d)}</span>)}</div>
                </div>
              ))}
            </div>
          ) : <div className="cw-empty">No deliveries bowled yet in this innings.</div>}
        </div>
      )}

      {scoreTab === "xi" && (
        <div className="cw-panel cw-xi-display-panel">
          <div className="cw-panel-title"><div><b>Playing XI</b><small>Confirmed lineups for {match.teamA} vs {match.teamB}</small></div></div>
          <div className="cw-xi-preview">
            <div><b>{match.teamA} ({displayXiA.length})</b><div className="cw-xi-chips">{displayXiA.map((id, idx) => <span key={id}>{idx + 1}. {playerName(id)}</span>)}</div></div>
            <div><b>{match.teamB} ({displayXiB.length})</b><div className="cw-xi-chips">{displayXiB.map((id, idx) => <span key={id}>{idx + 1}. {playerName(id)}</span>)}</div></div>
          </div>
        </div>
      )}

      {/* Bowler Change Modal (Over End or Manual Change) */}
      <AnimatePresence>{bowlerModalOpen && canScore && !activeInnings.is_completed && (
        <motion.div className="cw-modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={() => { if (!overPromptRequired) setBowlerModalOpen(false); }}>
          <motion.div className="cw-modal cw-bowler-modal" initial={{y:16,opacity:0}} animate={{y:0,opacity:1}} exit={{y:12,opacity:0}} onClick={e => e.stopPropagation()}>
            {!overPromptRequired && <button className="cw-modal-close" onClick={() => setBowlerModalOpen(false)}><X/></button>}
            <span className="cw-eyebrow">{overPromptRequired ? `OVER ${activeOverNumber} COMPLETE` : "CHANGE BOWLER"}</span>
            <h2>{overPromptRequired ? <>Next <em>bowler.</em></> : <>Select <em>bowler.</em></>}</h2>
            <p className="cw-hint">{overPromptRequired ? "Per cricket rules, the same bowler cannot bowl consecutive overs. Choose the next bowler." : `Pick a bowler from ${bowlingTeam}.`}</p>
            <div className="cw-bowler-pick-list">
              {bowlingPlayers.map(p => {
                const blocked = Boolean(overPromptRequired && prevCompletedOverBowlerId === p.id && bowlingPlayers.length > 1);
                const fig = bowlerLine(p.id, deliveries);
                return (
                  <button key={p.id} type="button" disabled={blocked || saving} className={bowler === p.id ? "selected" : ""} onClick={async () => {
                    await persistActivePlayers(striker, nonStriker, p.id, `${p.profile_name} is now bowling.`);
                    setBowlerModalOpen(false);
                    setOverPromptRequired(false);
                  }}>
                    <span><b>{p.profile_name}</b><small>{blocked ? "Bowled previous over" : `${oversText(fig.balls)}-${fig.maidens}-${fig.conceded}-${fig.wickets} · ECON ${fig.econ}`}</small></span>
                    <span>{blocked ? "RESTED" : "BOWL →"}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}</AnimatePresence>

      {/* Wicket Modal */}
      <AnimatePresence>{wicketOpen && <motion.div className="cw-modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}><motion.div className="cw-modal" initial={{y:16,opacity:0}} animate={{y:0,opacity:1}} exit={{y:12,opacity:0}}><button className="cw-modal-close" onClick={()=>setWicketOpen(false)}><X/></button><span className="cw-eyebrow">THE MOMENT CHANGES</span><h2>WICKET! <em>Next up.</em></h2>{isFreeHit && <p className="cw-free-hit-note">FREE HIT ACTIVE: Only Run Out or Retired Out dismissals apply.</p>}<label>Dismissal type<select value={wicketType} onChange={e=>setWicketType(e.target.value)}>{wicketTypes.filter(x => !isFreeHit || ["run_out", "retired_out"].includes(x)).map(x=><option key={x} value={x}>{x.replaceAll("_"," ").toUpperCase()}</option>)}</select></label><label>Dismissed batter<select value={dismissed} onChange={e=>setDismissed(e.target.value)}><option value="">Select batter</option><option value={striker}>{playerName(striker)} (striker)</option><option value={nonStriker}>{playerName(nonStriker)} (non-striker)</option></select></label>{wicketType === "run_out" && <label>Completed runs before wicket<select value={wicketRuns} onChange={e => setWicketRuns(Number(e.target.value))}>{[0, 1, 2, 3].map(r => <option key={r} value={r}>{r} run{r === 1 ? "" : "s"}</option>)}</select></label>}{activeInnings.wickets < maxWicketsInInnings - 1 && <PlayerSelect label="Incoming batter" value={replacement} players={battingPlayers.filter(p=>p.id!==striker&&p.id!==nonStriker&&!activeDismissedIds.has(p.id))} onChange={setReplacement}/>}<button className="cw-primary" disabled={saving} onClick={()=>void recordDelivery({ batterRuns: wicketType === "run_out" ? wicketRuns : 0, extraType: null, extraRuns: 0, wicket: true })}>CONFIRM WICKET →</button></motion.div></motion.div>}</AnimatePresence>
    </>}
  </div>;
}

function PlayerSelect({ label, value, players, onChange }: { label: string; value: string; players: Player[]; onChange: (id: string) => void }) {
  return <label className="cw-field">{label}<select value={value} onChange={e=>onChange(e.target.value)}><option value="">Choose player</option>{players.map(p=><option key={p.id} value={p.id}>{p.profile_name}{p.city?` · ${p.city}`:""}</option>)}</select></label>;
}
