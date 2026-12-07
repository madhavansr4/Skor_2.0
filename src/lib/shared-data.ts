import type { SupabaseClient } from "@supabase/supabase-js";
import type { Match, SportId, UserProfile } from "./types";

type ProfileRow = {
  id: string;
  profile_name: string;
  full_name: string | null;
  city: string | null;
  favourite_sport_id: SportId | null;
  created_at: string;
};

type MatchRow = {
  id: string;
  title: string;
  venue_name: string | null;
  starts_at: string;
  match_format: string | null;
  overs_per_innings: number | null;
  created_by: string;
  sport_id: SportId;
  status: Match["status"] | "cancelled" | "abandoned";
  max_players: number | null;
  team_a_name: string | null;
  team_b_name: string | null;
  team_a_id: string | null;
  team_b_id: string | null;
  score_a: number | null;
  wickets_a: number | null;
  overs_a: number | string | null;
  score_b: number | null;
  wickets_b: number | null;
  overs_b: number | string | null;
};

type ParticipantRow = {
  match_id: string;
  user_id: string;
  status: string;
};

type ActivityRow = {
  id: string;
  actor_id: string;
  event_type: string;
  payload: { message?: string } | null;
  created_at: string;
};

// Convert the normalized PostgreSQL rows into the UI's view model.
export async function loadCommunityData(supabase: SupabaseClient, currentUserId: string) {
  const [profileResult, matchResult, participantResult, activityResult] = await Promise.all([
    supabase.from("user_profiles").select("id, profile_name, full_name, city, favourite_sport_id, created_at"),
    supabase.from("matches").select("*").order("starts_at", { ascending: true }),
    supabase.from("match_participants").select("match_id, user_id, status"),
    supabase.from("activity_events").select("id, actor_id, event_type, payload, created_at").eq("visibility", "public").order("created_at", { ascending: false }).limit(30)
  ]);
  if (profileResult.error) throw profileResult.error;
  if (matchResult.error) throw matchResult.error;
  if (participantResult.error) throw participantResult.error;

  const profiles = (profileResult.data ?? []) as ProfileRow[];
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const participants = (participantResult.data ?? []) as ParticipantRow[];
  const matches: Match[] = ((matchResult.data ?? []) as MatchRow[]).map((row) => {
    const hostProfile = profileById.get(row.created_by);
    const start = new Date(row.starts_at);
    const matchPlayers = participants
      .filter((p) => p.match_id === row.id && p.status === "confirmed")
      .map((p) => profileById.get(p.user_id)?.profile_name)
      .filter((name): name is string => Boolean(name));
    return {
      id: row.id,
      title: row.title,
      venue: row.venue_name || "Venue to be confirmed",
      date: start.toISOString().slice(0, 10),
      time: start.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }),
      format: row.match_format || "T20",
      overs: row.overs_per_innings || 20,
      host: hostProfile?.profile_name || "SKOR Player",
      hostId: row.created_by,
      sport: row.sport_id,
      status: row.status === "cancelled" || row.status === "abandoned" ? "completed" : row.status,
      players: matchPlayers,
      maxPlayers: row.max_players || 22,
      teamA: row.team_a_name || "Team A",
      teamB: row.team_b_name || "Team B",
      teamAId: row.team_a_id || null,
      teamBId: row.team_b_id || null,
      scoreA: row.score_a || 0,
      wicketsA: row.wickets_a || 0,
      oversA: Number(row.overs_a || 0),
      scoreB: row.score_b || 0,
      wicketsB: row.wickets_b || 0,
      oversB: Number(row.overs_b || 0)
    };
  });

  const activity = ((activityResult.data ?? []) as ActivityRow[]).map((event) => ({
    id: event.id,
    message: event.payload?.message || event.event_type.replaceAll("_", " "),
    at: event.created_at
  }));

  const ownRow = profiles.find((p) => p.id === currentUserId);
  const ownProfile: UserProfile | null = ownRow ? {
    id: ownRow.id,
    phone: "",
    profileName: ownRow.profile_name,
    fullName: ownRow.full_name || "",
    city: ownRow.city || "",
    favouriteSport: ownRow.favourite_sport_id || "cricket",
    createdAt: ownRow.created_at
  } : null;

  return { matches, activity, ownProfile };
}
