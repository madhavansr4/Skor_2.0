import type { Match, UserProfile } from "./types";

const PROFILE_KEY = "skor.profile.v1";
const MATCH_KEY = "skor.matches.v1";
const ACTIVITY_KEY = "skor.activity.v1";

// Demo data is intentionally local-only. Replace this adapter with Supabase
// queries once the project environment and phone provider are configured.
export function readProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); } catch { return null; }
}
export function saveProfile(profile: UserProfile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}
export function clearProfile() {
  localStorage.removeItem(PROFILE_KEY);
}

const seedMatches: Match[] = [
  { id: "SKR-2401", title: "Sunday Smashers", venue: "Play Arena, Sarjapur", date: "2026-12-13", time: "07:00", format: "T20", overs: 20, host: "Arjun", sport: "cricket", status: "upcoming", players: ["Arjun", "Kiran", "Maddy"], maxPlayers: 22, teamA: "Boundary Kings", teamB: "Yorker Squad", scoreA: 0, wicketsA: 0, oversA: 0, scoreB: 0, wicketsB: 0, oversB: 0 },
  { id: "SKR-2402", title: "Friday Night League", venue: "Namma Turf, HSR", date: "2026-12-11", time: "19:30", format: "10 Overs", overs: 10, host: "Rohit", sport: "cricket", status: "upcoming", players: ["Rohit", "Vikram"], maxPlayers: 16, teamA: "Power Hitters", teamB: "The Strikers", scoreA: 0, wicketsA: 0, oversA: 0, scoreB: 0, wicketsB: 0, oversB: 0 },
  { id: "SKR-2398", title: "Weekend Warriors", venue: "Decathlon Arena, Whitefield", date: "2026-12-06", time: "08:00", format: "T10", overs: 10, host: "Maddy", sport: "cricket", status: "completed", players: ["Maddy", "Ajay"], maxPlayers: 14, teamA: "Warriors", teamB: "Champions", scoreA: 112, wicketsA: 4, oversA: 10, scoreB: 96, wicketsB: 8, oversB: 10 }
];

export function readMatches(): Match[] {
  if (typeof window === "undefined") return seedMatches;
  try {
    const stored = localStorage.getItem(MATCH_KEY);
    return stored ? JSON.parse(stored) : seedMatches;
  } catch { return seedMatches; }
}
export function saveMatches(matches: Match[]) {
  localStorage.setItem(MATCH_KEY, JSON.stringify(matches));
}
export function addActivity(message: string) {
  const current = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "[]");
  current.unshift({ id: crypto.randomUUID(), message, at: new Date().toISOString() });
  localStorage.setItem(ACTIVITY_KEY, JSON.stringify(current.slice(0, 30)));
}
export function readActivity(): {id:string;message:string;at:string}[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(ACTIVITY_KEY) || "[]"); } catch { return []; }
}