export interface User {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  dupr_rating?: number | null;
  phone?: string | null;
}

export interface TeamMember {
  user_id: string;
  name: string;
  picture?: string | null;
  role: 'Captain' | 'Co-Captain' | 'Coach' | 'Player' | 'Coordinator';
  is_admin: boolean;
  joined_at: string;
  dupr_rating?: number | null;
  phone?: string | null;
}

export interface Team {
  team_id: string;
  name: string;
  invite_code: string;
  created_at: string;
  created_by: string;
  members: TeamMember[];
  league_id?: string | null;
}

export interface JoinRequest {
  request_id: string;
  team_id: string;
  user_id: string;
  user_name: string;
  user_picture?: string | null;
  status: 'pending' | 'approved' | 'denied';
  created_at: string;
}

export interface LeagueJoinRequest {
  request_id: string;
  league_id: string;
  team_id: string;
  team_name: string;
  admin_user_id: string;
  status: 'pending' | 'approved' | 'denied';
  created_at: string;
}

export interface PracticeAttendee {
  user_id: string;
  name: string;
  status: 'going' | 'not_going';
  team_id?: string;
  team_name?: string;
}

export interface Practice {
  practice_id: string;
  team_id: string;
  date: string;
  time: string;
  location: string;
  location_name?: string | null;
  location_address?: string | null;
  max_participants?: number | null;
  created_by: string;
  created_at: string;
  attendees: PracticeAttendee[];
  is_league_wide?: boolean;
  league_id?: string | null;
}

export interface ChatMessage {
  message_id: string;
  chat_id: string;
  sender_id: string;
  sender_name: string;
  sender_picture?: string | null;
  content: string;
  created_at: string;
}

export interface Chat {
  chat_id: string;
  chat_type: 'team' | 'practice' | 'match' | 'league' | 'interteam';
  reference_id: string;
  team_ids: string[];
  messages: ChatMessage[];
}

export interface LeagueTeam {
  team_id: string;
  team_name: string;
  joined_at: string;
  wins: number;
  losses: number;
  points_for: number;
  points_against: number;
}

export interface League {
  league_id: string;
  name: string;
  invite_code: string;
  manager_id: string;
  manager_user_ids: string[];
  created_at: string;
  teams: LeagueTeam[];
  active_season_id?: string | null;
}

export interface Season {
  season_id: string;
  league_id: string;
  name: string;
  scoring_type: 'set_based' | 'head_to_head';  // set_based = games/sets scoring, head_to_head = single final score
  doubles_per_match: number;
  singles_per_match: number;
  points_to_win: number;
  sets_to_win?: number;
  status: 'active' | 'archived';
  created_at: string;
  matches: string[];
}

export interface PlayerAvailability {
  user_id: string;
  status: 'available' | 'maybe' | 'unavailable';
}

export interface MatchAssignment {
  user_id: string;
  name: string;
  confirmed: boolean;
}

export interface GameScore {
  game_id: string;
  game_type: 'doubles' | 'singles';
  home_players: string[];
  away_players: string[];
  home_score: number;
  away_score: number;
  sets: { home: number; away: number }[];
}

export interface Match {
  match_id: string;
  season_id: string;
  league_id: string;
  home_team_id: string;
  away_team_id: string;
  home_team_name: string;
  away_team_name: string;
  date?: string | null;
  time?: string | null;
  location?: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'confirmed';
  home_availability: PlayerAvailability[];
  away_availability: PlayerAvailability[];
  home_assignments: MatchAssignment[];
  away_assignments: MatchAssignment[];
  games: GameScore[];
  home_final_score: number;
  away_final_score: number;
  winner_team_id?: string | null;
  score_submitted_by?: string | null;
  score_confirmed: boolean;
}

export interface Notification {
  notification_id: string;
  user_id: string;
  type: 'join_request' | 'practice' | 'chat' | 'match_assignment' | 'match_result' | 'league_join' | 'team';
  title: string;
  body: string;
  data: Record<string, any>;
  read: boolean;
  created_at: string;
}

export interface MatchResultPlayer {
  user_id: string;
  name: string;
  picture?: string | null;
  dupr_rating?: number | null;
}

export interface MatchResultGame {
  game_id: string;
  game_type: 'doubles' | 'singles';
  home_players: MatchResultPlayer[];
  away_players: MatchResultPlayer[];
  home_score: number;
  away_score: number;
  sets: { home: number; away: number }[];
}

export interface MatchResult {
  match_id: string;
  home_team_id: string;
  away_team_id: string;
  home_team_name: string;
  away_team_name: string;
  date?: string | null;
  time?: string | null;
  location?: string | null;
  status: string;
  home_final_score: number;
  away_final_score: number;
  winner_team_id?: string | null;
  score_confirmed: boolean;
  games: MatchResultGame[];
  season_name?: string | null;
  sets_to_win: number;
  points_to_win: number;
}

export interface TeamMatchHistory {
  match_id: string;
  date?: string | null;
  time?: string | null;
  opponent_id: string;
  opponent_name: string;
  team_score: number;
  opponent_score: number;
  result: 'W' | 'L' | 'T';  // Win, Loss, Tie
  location?: string | null;
  location_name?: string | null;
  season_id?: string | null;
}
