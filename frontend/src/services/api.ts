import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Token storage helper
const getToken = async (): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') {
      return await AsyncStorage.getItem('session_token');
    }
    return await SecureStore.getItemAsync('session_token');
  } catch {
    return null;
  }
};

const setToken = async (token: string): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem('session_token', token);
    } else {
      await SecureStore.setItemAsync('session_token', token);
    }
  } catch (e) {
    console.error('Failed to save token:', e);
  }
};

const removeToken = async (): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem('session_token');
    } else {
      await SecureStore.deleteItemAsync('session_token');
    }
  } catch (e) {
    console.error('Failed to remove token:', e);
  }
};

// Add auth interceptor
api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth API
export const authAPI = {
  register: async (email: string, password: string, name: string, duprRating?: number) => {
    const response = await api.post('/auth/register', { email, password, name, dupr_rating: duprRating });
    await setToken(response.data.session_token);
    return response.data;
  },
  
  login: async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password });
    await setToken(response.data.session_token);
    return response.data;
  },
  
  googleSession: async (sessionId: string) => {
    const response = await api.post('/auth/google-session', { session_id: sessionId });
    await setToken(response.data.session_token);
    return response.data;
  },
  
  getMe: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },
  
  logout: async () => {
    await api.post('/auth/logout');
    await removeToken();
  },
  
  updatePushToken: async (pushToken: string, tokenType: 'expo' | 'fcm' = 'expo') => {
    return api.post('/auth/update-push-token', { push_token: pushToken, token_type: tokenType });
  },
  
  getToken,
  setToken,
  removeToken,
};

// Teams API
export const teamsAPI = {
  create: async (name: string) => {
    const response = await api.post('/teams', { name });
    return response.data;
  },
  
  getAll: async () => {
    const response = await api.get('/teams');
    return response.data;
  },
  
  get: async (teamId: string) => {
    const response = await api.get(`/teams/${teamId}`);
    return response.data;
  },
  
  joinRequest: async (inviteCode: string) => {
    const response = await api.post('/teams/join-request', { invite_code: inviteCode });
    return response.data;
  },
  
  getJoinRequests: async (teamId: string) => {
    const response = await api.get(`/teams/${teamId}/join-requests`);
    return response.data;
  },
  
  respondJoinRequest: async (teamId: string, requestId: string, action: 'approve' | 'deny') => {
    const response = await api.post(`/teams/${teamId}/join-requests/${requestId}/respond`, { action });
    return response.data;
  },
  
  updateMemberRole: async (teamId: string, userId: string, role: string) => {
    const response = await api.put(`/teams/${teamId}/members/${userId}/role`, { role });
    return response.data;
  },
  
  toggleMemberAdmin: async (teamId: string, userId: string, isAdmin: boolean) => {
    const response = await api.put(`/teams/${teamId}/members/${userId}/admin`, { is_admin: isAdmin });
    return response.data;
  },
  
  removeMember: async (teamId: string, userId: string) => {
    const response = await api.delete(`/teams/${teamId}/members/${userId}`);
    return response.data;
  },
  
  leaveTeam: async (teamId: string) => {
    const response = await api.post(`/teams/${teamId}/leave`);
    return response.data;
  },
  
  deleteTeam: async (teamId: string) => {
    const response = await api.delete(`/teams/${teamId}`);
    return response.data;
  },
  
  getRoster: async (teamId: string) => {
    const response = await api.get(`/teams/${teamId}/roster`);
    return response.data;
  },
  
  getMatchHistory: async (teamId: string, seasonId?: string) => {
    const params = seasonId ? `?season_id=${seasonId}` : '';
    const response = await api.get(`/teams/${teamId}/match-history${params}`);
    return response.data;
  },
};

// Practices API
export const practicesAPI = {
  create: async (teamId: string, data: { 
    date: string; 
    time: string; 
    location: string; 
    location_name?: string;
    location_address?: string;
    max_participants?: number;
    is_league_wide?: boolean;
    league_id?: string;
  }) => {
    const response = await api.post(`/teams/${teamId}/practices`, data);
    return response.data;
  },
  
  getAll: async (teamId: string) => {
    const response = await api.get(`/teams/${teamId}/practices`);
    return response.data;
  },
  
  getLeaguePractices: async (leagueId: string) => {
    const response = await api.get(`/leagues/${leagueId}/practices`);
    return response.data;
  },
  
  rsvp: async (practiceId: string, status: 'going' | 'not_going') => {
    const response = await api.post(`/practices/${practiceId}/rsvp`, { status });
    return response.data;
  },
};

// Chat API
export const chatAPI = {
  get: async (chatType: string, referenceId: string) => {
    const response = await api.get(`/chats/${chatType}/${referenceId}`);
    return response.data;
  },
  
  sendMessage: async (chatType: string, referenceId: string, content: string) => {
    const response = await api.post(`/chats/${chatType}/${referenceId}/messages`, { content });
    return response.data;
  },
  
  clearMessages: async (chatType: string, referenceId: string) => {
    const response = await api.delete(`/chats/${chatType}/${referenceId}/messages`);
    return response.data;
  },
  
  markAsRead: async (chatType: string, referenceId: string) => {
    const response = await api.post(`/chats/${chatType}/${referenceId}/mark-read`);
    return response.data;
  },
  
  getUnreadCounts: async () => {
    const response = await api.get('/chats/unread-counts');
    return response.data;
  },
  
  // Direct message APIs
  getDmChat: async (otherUserId: string) => {
    const response = await api.get(`/chats/dm/${otherUserId}`);
    return response.data;
  },
  
  sendDm: async (otherUserId: string, content: string) => {
    const response = await api.post(`/chats/dm/${otherUserId}/messages`, { content });
    return response.data;
  },
  
  getDmConversations: async () => {
    const response = await api.get('/chats/dm-list');
    return response.data;
  },
  
  // Practice attendee chat APIs
  getPracticeAttendeeChat: async (practiceId: string) => {
    const response = await api.get(`/chats/practice/${practiceId}/attendees`);
    return response.data;
  },
  
  sendPracticeAttendeeMessage: async (practiceId: string, content: string) => {
    const response = await api.post(`/chats/practice/${practiceId}/attendees/messages`, { content });
    return response.data;
  },
};

// Users API for DM selection
export const usersAPI = {
  getTeamUsers: async (teamId: string) => {
    const response = await api.get(`/users/team/${teamId}`);
    return response.data;
  },
  
  getLeagueUsers: async (leagueId: string) => {
    const response = await api.get(`/users/league/${leagueId}`);
    return response.data;
  },
};

// League API
export const leaguesAPI = {
  create: async (name: string, teamId: string) => {
    const response = await api.post('/leagues', { name, team_id: teamId });
    return response.data;
  },
  
  getAll: async () => {
    const response = await api.get('/leagues');
    return response.data;
  },
  
  get: async (leagueId: string) => {
    const response = await api.get(`/leagues/${leagueId}`);
    return response.data;
  },
  
  joinRequest: async (inviteCode: string, teamId: string) => {
    const response = await api.post('/leagues/join-request', { invite_code: inviteCode, team_id: teamId });
    return response.data;
  },
  
  getJoinRequests: async (leagueId: string) => {
    const response = await api.get(`/leagues/${leagueId}/join-requests`);
    return response.data;
  },
  
  respondJoinRequest: async (leagueId: string, requestId: string, action: 'approve' | 'deny') => {
    const response = await api.post(`/leagues/${leagueId}/join-requests/${requestId}/respond`, { action });
    return response.data;
  },
  
  createSeason: async (leagueId: string, data: { name: string; rounds_robin?: number; doubles_per_match: number; singles_per_match: number; points_to_win: number; sets_to_win?: number }) => {
    const response = await api.post(`/leagues/${leagueId}/seasons`, data);
    return response.data;
  },
  
  getSeasons: async (leagueId: string) => {
    const response = await api.get(`/leagues/${leagueId}/seasons`);
    return response.data;
  },
  
  deleteSeason: async (leagueId: string, seasonId: string) => {
    const response = await api.delete(`/leagues/${leagueId}/seasons/${seasonId}`);
    return response.data;
  },
  
  archiveSeason: async (leagueId: string, seasonId: string) => {
    const response = await api.post(`/seasons/${seasonId}/archive`);
    return response.data;
  },
  
  getTeamRoster: async (teamId: string) => {
    const response = await api.get(`/teams/${teamId}/roster`);
    return response.data;
  },
  
  getManagers: async (leagueId: string) => {
    const response = await api.get(`/leagues/${leagueId}/managers`);
    return response.data;
  },
  
  updateManager: async (leagueId: string, userId: string, isManager: boolean) => {
    const response = await api.put(`/leagues/${leagueId}/managers/${userId}`, { is_manager: isManager });
    return response.data;
  },
  
  removeTeam: async (leagueId: string, teamId: string) => {
    const response = await api.delete(`/leagues/${leagueId}/teams/${teamId}`);
    return response.data;
  },
  
  withdrawTeam: async (leagueId: string, teamId: string) => {
    const response = await api.post(`/leagues/${leagueId}/withdraw`, { team_id: teamId });
    return response.data;
  },
  
  // Venues
  getVenues: async (leagueId: string) => {
    const response = await api.get(`/leagues/${leagueId}/venues`);
    return response.data;
  },
  
  saveVenue: async (leagueId: string, data: { name: string; address: string }) => {
    const response = await api.post(`/leagues/${leagueId}/venues`, data);
    return response.data;
  },
  
  deleteVenue: async (leagueId: string, venueId: string) => {
    const response = await api.delete(`/leagues/${leagueId}/venues/${venueId}`);
    return response.data;
  },
  
  deleteLeague: async (leagueId: string) => {
    const response = await api.delete(`/leagues/${leagueId}`);
    return response.data;
  },
};

// Match API
export const matchesAPI = {
  getSeasonMatches: async (seasonId: string) => {
    const response = await api.get(`/seasons/${seasonId}/matches`);
    return response.data;
  },
  
  get: async (matchId: string) => {
    const response = await api.get(`/matches/${matchId}`);
    return response.data;
  },
  
  updateSchedule: async (matchId: string, data: { date?: string; time?: string; location?: string }) => {
    const response = await api.put(`/matches/${matchId}/schedule`, data);
    return response.data;
  },
  
  reschedule: async (matchId: string, data: { date: string; time: string; location?: string; reason?: string }) => {
    const response = await api.post(`/matches/${matchId}/reschedule`, data);
    return response.data;
  },
  
  updateAvailability: async (matchId: string, status: 'available' | 'maybe' | 'unavailable') => {
    const response = await api.post(`/matches/${matchId}/availability`, { status });
    return response.data;
  },
  
  assignPlayer: async (matchId: string, userId: string) => {
    const response = await api.post(`/matches/${matchId}/assign`, { user_id: userId });
    return response.data;
  },
  
  confirmAssignment: async (matchId: string) => {
    const response = await api.post(`/matches/${matchId}/confirm-assignment`);
    return response.data;
  },
  
  declineAssignment: async (matchId: string) => {
    const response = await api.post(`/matches/${matchId}/decline-assignment`);
    return response.data;
  },
  
  submitScore: async (matchId: string, data: { games: any[]; home_final_score: number; away_final_score: number; winner_team_id: string }) => {
    const response = await api.post(`/matches/${matchId}/score`, data);
    return response.data;
  },
  
  confirmScore: async (matchId: string) => {
    const response = await api.post(`/matches/${matchId}/confirm-score`);
    return response.data;
  },
  
  getUserPendingAvailability: async () => {
    const response = await api.get('/matches/pending-availability');
    return response.data;
  },
  
  getMatchResult: async (matchId: string) => {
    const response = await api.get(`/matches/${matchId}/result`);
    return response.data;
  },
};

// Notifications API
export const notificationsAPI = {
  getAll: async () => {
    const response = await api.get('/notifications');
    return response.data;
  },
  
  getUnreadCount: async () => {
    const response = await api.get('/notifications/unread-count');
    return response.data;
  },
  
  markRead: async (notificationId: string) => {
    const response = await api.post(`/notifications/${notificationId}/read`);
    return response.data;
  },
  
  markAllRead: async () => {
    const response = await api.post('/notifications/read-all');
    return response.data;
  },
  
  delete: async (notificationId: string) => {
    const response = await api.delete(`/notifications/${notificationId}`);
    return response.data;
  },
  
  clearRead: async () => {
    const response = await api.delete('/notifications/clear-read');
    return response.data;
  },
  
  clearAll: async () => {
    const response = await api.delete('/notifications/clear-all');
    return response.data;
  },
};

export default api;
