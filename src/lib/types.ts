export type SportId = "cricket" | "football" | "badminton" | "basketball" | "tennis";
export type MatchStatus = "upcoming" | "live" | "completed";

export type UserProfile = {
  id: string;
  phone: string;
  profileName: string;
  fullName: string;
  city: string;
  favouriteSport: SportId;
  playingRole?: string;
  createdAt: string;
};

export type Match = {
  id: string;
  title: string;
  venue: string;
  date: string;
  time: string;
  format: string;
  overs: number;
  host: string;
  hostId?: string;
  sport: SportId;
  status: MatchStatus;
  players: string[];
  maxPlayers: number;
  teamA: string;
  teamB: string;
  teamAId?: string | null;
  teamBId?: string | null;
  scoreA: number;
  wicketsA: number;
  oversA: number;
  scoreB: number;
  wicketsB: number;
  oversB: number;
};