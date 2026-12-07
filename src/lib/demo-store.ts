import type { Match, UserProfile } from "./types";

const PROFILE_KEY = "skor.profile.v1";
const MATCH_KEY = "skor.matches.v2";
const ACTIVITY_KEY = "skor.activity.v1";
const PLAYERS_KEY = "skor.players.v1";
const TEAMS_KEY = "skor.teams.v1";
const TEAM_MEMBERS_KEY = "skor.team_members.v1";
const PLAYING_XI_KEY = "skor.playing_xi.v1";
const INNINGS_KEY = "skor.innings.v1";
const DELIVERIES_KEY = "skor.deliveries.v1";

export type DemoPlayer = {
  id: string;
  profile_name: string;
  full_name: string | null;
  city: string | null;
  avatar_path?: string | null;
  playing_role?: string | null;
  is_manual?: boolean;
  created_by?: string | null;
};

export type DemoTeam = {
  id: string;
  name: string;
  short_name: string | null;
  home_city: string | null;
  created_by: string;
  created_at: string;
};

export type DemoInnings = {
  id: string;
  match_id: string;
  innings_number: number;
  batting_team_side: "A" | "B";
  total_runs: number;
  wickets: number;
  legal_balls: number;
  is_completed: boolean;
  striker_id: string | null;
  non_striker_id: string | null;
  bowler_id: string | null;
  target_runs: number | null;
};

export type DemoDelivery = {
  id: string;
  innings_id: string;
  match_id?: string;
  sequence_number: number;
  over_number: number;
  ball_in_over: number;
  striker_id: string | null;
  non_striker_id?: string | null;
  bowler_id: string | null;
  batter_runs: number;
  extra_type: string | null;
  extra_runs: number;
  is_legal_ball: boolean;
  is_wicket: boolean;
  wicket_type: string | null;
  dismissed_player_id: string | null;
  created_at: string;
};

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(value));
}

const seedPlayers: DemoPlayer[] = [
  { id: "seed-p01", profile_name: "arjun_k", full_name: "Arjun Kumar", city: "Bengaluru", playing_role: "All-rounder" },
  { id: "seed-p02", profile_name: "kiran_v", full_name: "Kiran Verma", city: "Bengaluru", playing_role: "Batter" },
  { id: "seed-p03", profile_name: "rohit_s", full_name: "Rohit Sharma", city: "Bengaluru", playing_role: "Batter" },
  { id: "seed-p04", profile_name: "vikram_r", full_name: "Vikram Rao", city: "Bengaluru", playing_role: "Bowler" },
  { id: "seed-p05", profile_name: "ajay_n", full_name: "Ajay Nair", city: "Kochi", playing_role: "Wicket-keeper" },
  { id: "seed-p06", profile_name: "karthik_m", full_name: "Karthik Menon", city: "Bengaluru", playing_role: "Bowler" },
  { id: "seed-p07", profile_name: "siddharth_d", full_name: "Siddharth Das", city: "Bengaluru", playing_role: "Batter" },
  { id: "seed-p08", profile_name: "pradeep_b", full_name: "Pradeep Bhat", city: "Mysuru", playing_role: "All-rounder" },
  { id: "seed-p09", profile_name: "nihal_g", full_name: "Nihal Gupta", city: "Bengaluru", playing_role: "Bowler" },
  { id: "seed-p10", profile_name: "tarun_c", full_name: "Tarun Choudhary", city: "Bengaluru", playing_role: "Batter" },
  { id: "seed-p11", profile_name: "dev_patel", full_name: "Dev Patel", city: "Bengaluru", playing_role: "Bowler" },
  { id: "seed-p12", profile_name: "rahul_iyer", full_name: "Rahul Iyer", city: "Chennai", playing_role: "Batter" },
  { id: "seed-p13", profile_name: "surya_t", full_name: "Surya Teja", city: "Hyderabad", playing_role: "All-rounder" },
  { id: "seed-p14", profile_name: "manish_p", full_name: "Manish Pandey", city: "Bengaluru", playing_role: "Batter" },
  { id: "seed-p15", profile_name: "varun_h", full_name: "Varun Hegde", city: "Bengaluru", playing_role: "Bowler" },
  { id: "seed-p16", profile_name: "akash_j", full_name: "Akash Joshi", city: "Pune", playing_role: "Wicket-keeper" },
  { id: "seed-p17", profile_name: "deepak_r", full_name: "Deepak Reddy", city: "Hyderabad", playing_role: "Bowler" },
  { id: "seed-p18", profile_name: "harish_s", full_name: "Harish Shetty", city: "Bengaluru", playing_role: "All-rounder" },
  { id: "seed-p19", profile_name: "yash_k", full_name: "Yash Kulkarni", city: "Pune", playing_role: "Batter" },
  { id: "seed-p20", profile_name: "naveen_g", full_name: "Naveen Gowda", city: "Bengaluru", playing_role: "Bowler" },
  { id: "seed-p21", profile_name: "vivek_m", full_name: "Vivek Malhotra", city: "Delhi", playing_role: "Batter" },
  { id: "seed-p22", profile_name: "ishan_b", full_name: "Ishan Bose", city: "Kolkata", playing_role: "All-rounder" }
];

const seedTeams: DemoTeam[] = [
  { id: "seed-team-a", name: "Boundary Kings", short_name: "BK", home_city: "Bengaluru", created_by: "seed-p01", created_at: "2026-12-01T08:00:00.000Z" },
  { id: "seed-team-b", name: "Yorker Squad", short_name: "YS", home_city: "Bengaluru", created_by: "seed-p03", created_at: "2026-12-01T09:00:00.000Z" },
  { id: "seed-team-c", name: "Power Hitters", short_name: "PH", home_city: "HSR Layout", created_by: "seed-p03", created_at: "2026-12-02T08:00:00.000Z" },
  { id: "seed-team-d", name: "The Strikers", short_name: "TS", home_city: "Whitefield", created_by: "seed-p12", created_at: "2026-12-02T09:00:00.000Z" }
];

const seedTeamMembers: Record<string, string[]> = {
  "seed-team-a": ["seed-p01", "seed-p02", "seed-p03", "seed-p04", "seed-p05", "seed-p06", "seed-p07", "seed-p08", "seed-p09", "seed-p10", "seed-p11"],
  "seed-team-b": ["seed-p12", "seed-p13", "seed-p14", "seed-p15", "seed-p16", "seed-p17", "seed-p18", "seed-p19", "seed-p20", "seed-p21", "seed-p22"],
  "seed-team-c": ["seed-p03", "seed-p04", "seed-p07", "seed-p08", "seed-p11", "seed-p14", "seed-p15", "seed-p18", "seed-p19", "seed-p21", "seed-p22"],
  "seed-team-d": ["seed-p01", "seed-p02", "seed-p05", "seed-p06", "seed-p09", "seed-p10", "seed-p12", "seed-p13", "seed-p16", "seed-p17", "seed-p20"]
};

const seedMatches: Match[] = [
  { id: "SKR-2401", title: "Sunday Smashers", venue: "Play Arena, Sarjapur", date: "2026-12-13", time: "07:00", format: "T20", overs: 20, host: "arjun_k", hostId: "seed-p01", sport: "cricket", status: "upcoming", players: ["arjun_k", "kiran_v", "rohit_s"], maxPlayers: 22, teamA: "Boundary Kings", teamB: "Yorker Squad", teamAId: "seed-team-a", teamBId: "seed-team-b", scoreA: 0, wicketsA: 0, oversA: 0, scoreB: 0, wicketsB: 0, oversB: 0 },
  { id: "SKR-2402", title: "Friday Night League", venue: "Namma Turf, HSR", date: "2026-12-11", time: "19:30", format: "10 Overs", overs: 10, host: "rohit_s", hostId: "seed-p03", sport: "cricket", status: "upcoming", players: ["rohit_s", "vikram_r"], maxPlayers: 16, teamA: "Power Hitters", teamB: "The Strikers", teamAId: "seed-team-c", teamBId: "seed-team-d", scoreA: 0, wicketsA: 0, oversA: 0, scoreB: 0, wicketsB: 0, oversB: 0 },
  { id: "SKR-2398", title: "Weekend Warriors", venue: "Decathlon Arena, Whitefield", date: "2026-12-06", time: "08:00", format: "T10", overs: 10, host: "arjun_k", hostId: "seed-p01", sport: "cricket", status: "completed", players: ["arjun_k", "rahul_iyer"], maxPlayers: 22, teamA: "Boundary Kings", teamB: "Yorker Squad", teamAId: "seed-team-a", teamBId: "seed-team-b", scoreA: 24, wicketsA: 1, oversA: 1.0, scoreB: 21, wicketsB: 1, oversB: 1.0 }
];

const seedInnings: DemoInnings[] = [
  { id: "seed-inn-1", match_id: "SKR-2398", innings_number: 1, batting_team_side: "A", total_runs: 24, wickets: 1, legal_balls: 6, is_completed: true, striker_id: "seed-p02", non_striker_id: "seed-p03", bowler_id: "seed-p17", target_runs: null },
  { id: "seed-inn-2", match_id: "SKR-2398", innings_number: 2, batting_team_side: "B", total_runs: 21, wickets: 1, legal_balls: 6, is_completed: true, striker_id: "seed-p13", non_striker_id: "seed-p14", bowler_id: "seed-p04", target_runs: 25 }
];

const seedDeliveries: DemoDelivery[] = [
  { id: "seed-d1", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 1, over_number: 0, ball_in_over: 1, striker_id: "seed-p01", non_striker_id: "seed-p02", bowler_id: "seed-p17", batter_runs: 4, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:05:00.000Z" },
  { id: "seed-d2", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 2, over_number: 0, ball_in_over: 2, striker_id: "seed-p01", non_striker_id: "seed-p02", bowler_id: "seed-p17", batter_runs: 6, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:06:00.000Z" },
  { id: "seed-d3", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 3, over_number: 0, ball_in_over: 3, striker_id: "seed-p01", non_striker_id: "seed-p02", bowler_id: "seed-p17", batter_runs: 1, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:07:00.000Z" },
  { id: "seed-d4", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 4, over_number: 0, ball_in_over: 4, striker_id: "seed-p02", non_striker_id: "seed-p01", bowler_id: "seed-p17", batter_runs: 0, extra_type: "wide", extra_runs: 1, is_legal_ball: false, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:08:00.000Z" },
  { id: "seed-d5", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 5, over_number: 0, ball_in_over: 4, striker_id: "seed-p02", non_striker_id: "seed-p01", bowler_id: "seed-p17", batter_runs: 6, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:09:00.000Z" },
  { id: "seed-d6", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 6, over_number: 0, ball_in_over: 5, striker_id: "seed-p02", non_striker_id: "seed-p01", bowler_id: "seed-p17", batter_runs: 0, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: true, wicket_type: "caught", dismissed_player_id: "seed-p01", created_at: "2026-12-06T08:10:00.000Z" },
  { id: "seed-d7", innings_id: "seed-inn-1", match_id: "SKR-2398", sequence_number: 7, over_number: 0, ball_in_over: 6, striker_id: "seed-p03", non_striker_id: "seed-p02", bowler_id: "seed-p17", batter_runs: 6, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:11:00.000Z" },
  { id: "seed-d8", innings_id: "seed-inn-2", match_id: "SKR-2398", sequence_number: 1, over_number: 0, ball_in_over: 1, striker_id: "seed-p12", non_striker_id: "seed-p13", bowler_id: "seed-p04", batter_runs: 4, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:25:00.000Z" },
  { id: "seed-d9", innings_id: "seed-inn-2", match_id: "SKR-2398", sequence_number: 2, over_number: 0, ball_in_over: 2, striker_id: "seed-p12", non_striker_id: "seed-p13", bowler_id: "seed-p04", batter_runs: 4, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:26:00.000Z" },
  { id: "seed-d10", innings_id: "seed-inn-2", match_id: "SKR-2398", sequence_number: 3, over_number: 0, ball_in_over: 3, striker_id: "seed-p12", non_striker_id: "seed-p13", bowler_id: "seed-p04", batter_runs: 6, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:27:00.000Z" },
  { id: "seed-d11", innings_id: "seed-inn-2", match_id: "SKR-2398", sequence_number: 4, over_number: 0, ball_in_over: 4, striker_id: "seed-p12", non_striker_id: "seed-p13", bowler_id: "seed-p04", batter_runs: 0, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: true, wicket_type: "bowled", dismissed_player_id: "seed-p12", created_at: "2026-12-06T08:28:00.000Z" },
  { id: "seed-d12", innings_id: "seed-inn-2", match_id: "SKR-2398", sequence_number: 5, over_number: 0, ball_in_over: 5, striker_id: "seed-p14", non_striker_id: "seed-p13", bowler_id: "seed-p04", batter_runs: 1, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:29:00.000Z" },
  { id: "seed-d13", innings_id: "seed-inn-2", match_id: "SKR-2398", sequence_number: 6, over_number: 0, ball_in_over: 6, striker_id: "seed-p13", non_striker_id: "seed-p14", bowler_id: "seed-p04", batter_runs: 6, extra_type: null, extra_runs: 0, is_legal_ball: true, is_wicket: false, wicket_type: null, dismissed_player_id: null, created_at: "2026-12-06T08:30:00.000Z" }
];

const seedPlayingXI: Record<string, { A: string[]; B: string[] }> = {
  "SKR-2398": {
    A: seedTeamMembers["seed-team-a"],
    B: seedTeamMembers["seed-team-b"]
  }
};

export function readProfile(): UserProfile | null {
  return safeRead<UserProfile | null>(PROFILE_KEY, null);
}

export function saveProfile(profile: UserProfile) {
  safeWrite(PROFILE_KEY, profile);
  ensureUserInPlayers(profile);
}

export function clearProfile() {
  if (typeof window !== "undefined") localStorage.removeItem(PROFILE_KEY);
}

export function readPlayers(): DemoPlayer[] {
  const list = safeRead<DemoPlayer[]>(PLAYERS_KEY, []);
  if (list.length === 0) {
    safeWrite(PLAYERS_KEY, seedPlayers);
    return seedPlayers;
  }
  return list;
}

export function ensureUserInPlayers(profile: UserProfile) {
  const current = readPlayers();
  const idx = current.findIndex((p) => p.id === profile.id || p.profile_name.toLowerCase() === profile.profileName.toLowerCase());
  const entry: DemoPlayer = {
    id: profile.id,
    profile_name: profile.profileName,
    full_name: profile.fullName || null,
    city: profile.city || null,
    playing_role: profile.playingRole || "All-rounder",
    is_manual: false
  };
  if (idx >= 0) current[idx] = { ...current[idx], ...entry };
  else current.unshift(entry);
  safeWrite(PLAYERS_KEY, current);
}

export function addManualDemoPlayer(input: { profileName: string; fullName?: string; city?: string; playingRole?: string; createdBy: string }): { player?: DemoPlayer; error?: string } {
  const handle = input.profileName.trim().toLowerCase().replace(/\s+/g, "_");
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
    return { error: "Player username must be 3–20 letters, numbers or underscores." };
  }
  const current = readPlayers();
  if (current.some((p) => p.profile_name.toLowerCase() === handle)) {
    return { error: "A player with that username already exists." };
  }
  const player: DemoPlayer = {
    id: crypto.randomUUID(),
    profile_name: handle,
    full_name: input.fullName?.trim() || null,
    city: input.city?.trim() || null,
    playing_role: input.playingRole?.trim() || "All-rounder",
    is_manual: true,
    created_by: input.createdBy
  };
  const next = [player, ...current];
  safeWrite(PLAYERS_KEY, next);
  return { player };
}

export function readTeams(): DemoTeam[] {
  const list = safeRead<DemoTeam[]>(TEAMS_KEY, []);
  if (list.length === 0) {
    safeWrite(TEAMS_KEY, seedTeams);
    return seedTeams;
  }
  return list;
}

export function readTeamMembers(): Record<string, string[]> {
  const map = safeRead<Record<string, string[]> | null>(TEAM_MEMBERS_KEY, null);
  if (!map) {
    safeWrite(TEAM_MEMBERS_KEY, seedTeamMembers);
    return seedTeamMembers;
  }
  return map;
}

export function createDemoTeam(input: { name: string; city?: string; createdBy: string }): DemoTeam {
  const teams = readTeams();
  const team: DemoTeam = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    short_name: input.name.trim().slice(0, 8).toUpperCase(),
    home_city: input.city?.trim() || null,
    created_by: input.createdBy,
    created_at: new Date().toISOString()
  };
  safeWrite(TEAMS_KEY, [team, ...teams]);
  const members = readTeamMembers();
  members[team.id] = [input.createdBy];
  safeWrite(TEAM_MEMBERS_KEY, members);
  return team;
}

export function addDemoTeamMembers(teamId: string, userIds: string[]) {
  const members = readTeamMembers();
  const existing = members[teamId] || [];
  members[teamId] = Array.from(new Set([...existing, ...userIds]));
  safeWrite(TEAM_MEMBERS_KEY, members);
}

export function readMatches(): Match[] {
  const stored = safeRead<Match[] | null>(MATCH_KEY, null);
  if (!stored) {
    safeWrite(MATCH_KEY, seedMatches);
    return seedMatches;
  }
  return stored;
}

export function saveMatches(matches: Match[]) {
  safeWrite(MATCH_KEY, matches);
}

export function deleteDemoMatch(matchId: string, userId: string): boolean {
  const matches = readMatches();
  const target = matches.find((m) => m.id === matchId);
  if (!target || target.hostId !== userId) return false;
  saveMatches(matches.filter((m) => m.id !== matchId));
  const xi = safeRead<Record<string, { A: string[]; B: string[] }>>(PLAYING_XI_KEY, seedPlayingXI);
  delete xi[matchId];
  safeWrite(PLAYING_XI_KEY, xi);
  const innings = readAllDemoInnings();
  const removedInningsIds = new Set(innings.filter((i) => i.match_id === matchId).map((i) => i.id));
  safeWrite(INNINGS_KEY, innings.filter((i) => i.match_id !== matchId));
  const deliveries = readAllDemoDeliveries();
  safeWrite(DELIVERIES_KEY, deliveries.filter((d) => !removedInningsIds.has(d.innings_id)));
  return true;
}

export function readDemoPlayingXI(matchId: string): { A: string[]; B: string[] } | null {
  const all = safeRead<Record<string, { A: string[]; B: string[] }>>(PLAYING_XI_KEY, seedPlayingXI);
  return all[matchId] || null;
}

export function saveDemoPlayingXI(matchId: string, A: string[], B: string[]) {
  const all = safeRead<Record<string, { A: string[]; B: string[] }>>(PLAYING_XI_KEY, seedPlayingXI);
  all[matchId] = { A, B };
  safeWrite(PLAYING_XI_KEY, all);
}

export function readAllDemoInnings(): DemoInnings[] {
  const list = safeRead<DemoInnings[] | null>(INNINGS_KEY, null);
  if (!list) {
    safeWrite(INNINGS_KEY, seedInnings);
    return seedInnings;
  }
  return list;
}

export function readAllDemoDeliveries(): DemoDelivery[] {
  const list = safeRead<DemoDelivery[] | null>(DELIVERIES_KEY, null);
  if (!list) {
    safeWrite(DELIVERIES_KEY, seedDeliveries);
    return seedDeliveries;
  }
  return list;
}

export function startDemoInnings(params: {
  matchId: string;
  userId: string;
  battingSide: "A" | "B";
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  inningsNumber: 1 | 2;
}): { error?: string } {
  const matches = readMatches();
  const match = matches.find((m) => m.id === params.matchId);
  if (!match) return { error: "Match not found." };
  if (match.hostId !== params.userId) return { error: "Only the match creator can start or manage scoring." };
  if (match.status === "completed") return { error: "This match is already completed." };
  if (!params.strikerId || !params.nonStrikerId || !params.bowlerId || params.strikerId === params.nonStrikerId) {
    return { error: "Choose two different opening batters and an opening bowler." };
  }
  const allInnings = readAllDemoInnings();
  const matchInnings = allInnings.filter((i) => i.match_id === params.matchId);
  if (matchInnings.some((i) => i.innings_number === params.inningsNumber)) {
    return { error: "This innings already exists." };
  }
  const inn1 = matchInnings.find((i) => i.innings_number === 1);
  if (params.inningsNumber === 2 && !inn1?.is_completed) {
    return { error: "Complete the first innings before starting the chase." };
  }
  const newInn: DemoInnings = {
    id: crypto.randomUUID(),
    match_id: params.matchId,
    innings_number: params.inningsNumber,
    batting_team_side: params.battingSide,
    total_runs: 0,
    wickets: 0,
    legal_balls: 0,
    is_completed: false,
    striker_id: params.strikerId,
    non_striker_id: params.nonStrikerId,
    bowler_id: params.bowlerId,
    target_runs: params.inningsNumber === 2 && inn1 ? inn1.total_runs + 1 : null
  };
  safeWrite(INNINGS_KEY, [...allInnings, newInn]);
  saveMatches(matches.map((m) => (m.id === params.matchId ? { ...m, status: "live" } : m)));
  return {};
}

export function recordDemoDelivery(params: {
  matchId: string;
  inningsId: string;
  userId: string;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  batterRuns: number;
  extraType: string | null;
  extraRuns: number;
  isWicket: boolean;
  wicketType: string | null;
  dismissedPlayerId: string | null;
  nextBatterId: string | null;
  maxWickets: number;
}): { error?: string } {
  const matches = readMatches();
  const match = matches.find((m) => m.id === params.matchId);
  if (!match) return { error: "Match not found." };
  if (match.hostId !== params.userId) return { error: "Read-only scorecard: only the match creator can score." };

  const allInnings = readAllDemoInnings();
  const innIdx = allInnings.findIndex((i) => i.id === params.inningsId && i.match_id === params.matchId);
  if (innIdx < 0) return { error: "Innings not found." };
  const inn = allInnings[innIdx];
  if (inn.is_completed) return { error: "This innings is already complete." };

  const isLegal = !["wide", "no_ball"].includes(params.extraType || "");
  const runs = params.batterRuns + params.extraRuns;
  const physicalRuns =
    params.batterRuns +
    (["wide", "no_ball"].includes(params.extraType || "")
      ? Math.max(0, params.extraRuns - 1)
      : params.extraRuns);
  const allDeliveries = readAllDemoDeliveries();
  const innDeliveries = allDeliveries.filter((d) => d.innings_id === params.inningsId);
  const seq = innDeliveries.length ? Math.max(...innDeliveries.map((d) => d.sequence_number)) + 1 : 1;
  const overNumber = Math.floor(inn.legal_balls / 6);
  const ballInOver = (inn.legal_balls % 6) + 1;

  const delivery: DemoDelivery = {
    id: crypto.randomUUID(),
    innings_id: params.inningsId,
    match_id: params.matchId,
    sequence_number: seq,
    over_number: overNumber,
    ball_in_over: ballInOver,
    striker_id: params.strikerId,
    non_striker_id: params.nonStrikerId,
    bowler_id: params.bowlerId,
    batter_runs: params.batterRuns,
    extra_type: params.extraType,
    extra_runs: params.extraRuns,
    is_legal_ball: isLegal,
    is_wicket: params.isWicket,
    wicket_type: params.wicketType,
    dismissed_player_id: params.dismissedPlayerId,
    created_at: new Date().toISOString()
  };

  let striker: string | null = params.strikerId;
  let nonStriker: string | null = params.nonStrikerId;
  if (physicalRuns % 2 === 1) {
    const tmp = striker;
    striker = nonStriker;
    nonStriker = tmp;
  }
  if (params.isWicket) {
    if (params.dismissedPlayerId === striker) striker = params.nextBatterId;
    else nonStriker = params.nextBatterId;
  }
  const newLegalBalls = inn.legal_balls + (isLegal ? 1 : 0);
  if (isLegal && newLegalBalls % 6 === 0) {
    const tmp = striker;
    striker = nonStriker;
    nonStriker = tmp;
  }

  const newTotal = inn.total_runs + runs;
  const newWickets = inn.wickets + (params.isWicket ? 1 : 0);
  const maxBalls = (match.overs || 20) * 6;
  const isCompleted =
    newWickets >= params.maxWickets ||
    (params.isWicket && !params.nextBatterId) ||
    newLegalBalls >= maxBalls ||
    (inn.innings_number === 2 && inn.target_runs !== null && newTotal >= inn.target_runs);

  allInnings[innIdx] = {
    ...inn,
    total_runs: newTotal,
    wickets: newWickets,
    legal_balls: newLegalBalls,
    striker_id: striker,
    non_striker_id: nonStriker,
    bowler_id: params.bowlerId,
    is_completed: isCompleted
  };

  safeWrite(DELIVERIES_KEY, [...allDeliveries, delivery]);
  safeWrite(INNINGS_KEY, allInnings);

  const oversNum = Math.floor(newLegalBalls / 6) + (newLegalBalls % 6) / 10;
  saveMatches(
    matches.map((m) => {
      if (m.id !== params.matchId) return m;
      const nextStatus = isCompleted && inn.innings_number === 2 ? "completed" : "live";
      if (inn.batting_team_side === "A") {
        return { ...m, scoreA: newTotal, wicketsA: newWickets, oversA: oversNum, status: nextStatus };
      }
      return { ...m, scoreB: newTotal, wicketsB: newWickets, oversB: oversNum, status: nextStatus };
    })
  );
  return {};
}

export function setDemoActivePlayers(
  matchId: string,
  inningsId: string,
  userId: string,
  players: { strikerId?: string; nonStrikerId?: string; bowlerId?: string }
): { error?: string } {
  const matches = readMatches();
  const match = matches.find((m) => m.id === matchId);
  if (!match || match.hostId !== userId) return { error: "Only the match creator can update active players." };
  const allInnings = readAllDemoInnings();
  const idx = allInnings.findIndex((i) => i.id === inningsId && i.match_id === matchId);
  if (idx < 0) return { error: "Innings not found." };
  allInnings[idx] = {
    ...allInnings[idx],
    striker_id: players.strikerId || allInnings[idx].striker_id,
    non_striker_id: players.nonStrikerId || allInnings[idx].non_striker_id,
    bowler_id: players.bowlerId || allInnings[idx].bowler_id
  };
  safeWrite(INNINGS_KEY, allInnings);
  return {};
}

export function undoDemoLastDelivery(matchId: string, inningsId: string, userId: string): { error?: string } {
  const matches = readMatches();
  const match = matches.find((m) => m.id === matchId);
  if (!match || match.hostId !== userId) return { error: "Only the match creator can undo scoring." };

  const allDeliveries = readAllDemoDeliveries();
  const innDeliveries = allDeliveries.filter((d) => d.innings_id === inningsId).sort((a, b) => a.sequence_number - b.sequence_number);
  const last = innDeliveries[innDeliveries.length - 1];
  if (!last) return { error: "There is no delivery to undo." };

  const remaining = innDeliveries.slice(0, -1);
  safeWrite(DELIVERIES_KEY, allDeliveries.filter((d) => d.id !== last.id));

  const runs = remaining.reduce((n, d) => n + d.batter_runs + d.extra_runs, 0);
  const wickets = remaining.filter((d) => d.is_wicket).length;
  const legalBalls = remaining.filter((d) => d.is_legal_ball).length;

  const allInnings = readAllDemoInnings();
  const innIdx = allInnings.findIndex((i) => i.id === inningsId);
  if (innIdx >= 0) {
    allInnings[innIdx] = {
      ...allInnings[innIdx],
      total_runs: runs,
      wickets,
      legal_balls: legalBalls,
      is_completed: false,
      striker_id: last.striker_id,
      non_striker_id: last.non_striker_id || allInnings[innIdx].non_striker_id,
      bowler_id: last.bowler_id || allInnings[innIdx].bowler_id
    };
    safeWrite(INNINGS_KEY, allInnings);
    const oversNum = Math.floor(legalBalls / 6) + (legalBalls % 6) / 10;
    saveMatches(
      matches.map((m) => {
        if (m.id !== matchId) return m;
        if (allInnings[innIdx].batting_team_side === "A") {
          return { ...m, scoreA: runs, wicketsA: wickets, oversA: oversNum, status: "live" };
        }
        return { ...m, scoreB: runs, wicketsB: wickets, oversB: oversNum, status: "live" };
      })
    );
  }
  return {};
}

export function addActivity(message: string) {
  const current = safeRead<{ id: string; message: string; at: string }[]>(ACTIVITY_KEY, []);
  current.unshift({ id: crypto.randomUUID(), message, at: new Date().toISOString() });
  safeWrite(ACTIVITY_KEY, current.slice(0, 30));
}

export function readActivity(): { id: string; message: string; at: string }[] {
  return safeRead<{ id: string; message: string; at: string }[]>(ACTIVITY_KEY, []);
}