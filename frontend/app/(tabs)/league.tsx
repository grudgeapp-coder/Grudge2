import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
  RefreshControl,
  ScrollView,
  TextInput,
  FlatList,
  Clipboard,
  Image,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as Calendar from 'expo-calendar';
import * as Linking from 'expo-linking';
import { COLORS, SHADOWS } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { leaguesAPI, matchesAPI, teamsAPI } from '../../src/services/api';
import { League, Season, Match, LeagueTeam, TeamMember, PlayerAvailability, MatchAssignment, TeamMatchHistory } from '../../src/types';
import Button from '../../src/components/Button';
import Input from '../../src/components/Input';

// Generate date options for the next 90 days (3 months)
const generateDateOptions = () => {
  const options = [];
  const today = new Date();
  for (let i = 0; i < 90; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    options.push({
      value: date.toISOString().split('T')[0],
      label: date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    });
  }
  return options;
};

// Generate time options in 30-minute increments (12am to 11:30pm - full 24 hours)
const generateTimeOptions = () => {
  const options = [];
  for (let hour = 0; hour < 24; hour++) {
    for (let min = 0; min < 60; min += 30) {
      const hour12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const minStr = min.toString().padStart(2, '0');
      options.push({
        value: `${hour12}:${minStr} ${ampm}`,
        label: `${hour12}:${minStr} ${ampm}`,
      });
    }
  }
  return options;
};

const DATE_OPTIONS = generateDateOptions();
const TIME_OPTIONS = generateTimeOptions();

export default function LeagueScreen() {
  const { user } = useAuth();
  const { selectedTeam, refreshTeams } = useTeam();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedLeague, setSelectedLeague] = useState<League | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [managerNames, setManagerNames] = useState<string[]>([]);
  const [showArchivedSeasons, setShowArchivedSeasons] = useState(false);
  const [viewingTeamRoster, setViewingTeamRoster] = useState<{team_id: string; name: string; members: TeamMember[]} | null>(null);
  const [viewingTeamDetails, setViewingTeamDetails] = useState<{team_id: string; team_name: string} | null>(null);
  const [teamMatchHistory, setTeamMatchHistory] = useState<TeamMatchHistory[]>([]);
  const [showTeamHistoryModal, setShowTeamHistoryModal] = useState(false);
  const [historyTeamName, setHistoryTeamName] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  
  // Modal states
  const [showCreateLeagueModal, setShowCreateLeagueModal] = useState(false);
  const [showJoinLeagueModal, setShowJoinLeagueModal] = useState(false);
  const [showCreateSeasonModal, setShowCreateSeasonModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showTeamsModal, setShowTeamsModal] = useState(false);
  const [showMatchScoreModal, setShowMatchScoreModal] = useState(false);
  const [showSeasonMatches, setShowSeasonMatches] = useState(false);
  const [showTeamRosterModal, setShowTeamRosterModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showLeagueJoinRequestsModal, setShowLeagueJoinRequestsModal] = useState(false);
  const [showTeamDetailsModal, setShowTeamDetailsModal] = useState(false);
  const [leagueJoinRequests, setLeagueJoinRequests] = useState<any[]>([]);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showLeagueInviteModal, setShowLeagueInviteModal] = useState(false);
  
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'standings' | 'matches' | 'teams'>('standings');

  // Form state
  const [leagueName, setLeagueName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [seasonName, setSeasonName] = useState('');
  const [scoringType, setScoringType] = useState<'set_based' | 'head_to_head'>('set_based');
  const [roundsRobin, setRoundsRobin] = useState('1');
  const [doublesPerMatch, setDoublesPerMatch] = useState('3');
  const [singlesPerMatch, setSinglesPerMatch] = useState('2');
  const [pointsToWin, setPointsToWin] = useState('11');
  const [setsToWin, setSetsToWin] = useState('1');
  
  // Schedule form state
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleLocation, setScheduleLocation] = useState('');
  const [scheduleLocationName, setScheduleLocationName] = useState('');
  const [scheduleLocationAddress, setScheduleLocationAddress] = useState('');
  const [showMatchDatePicker, setShowMatchDatePicker] = useState(false);
  const [showMatchTimePicker, setShowMatchTimePicker] = useState(false);
  
  // Reschedule state
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [showRescheduleDatePicker, setShowRescheduleDatePicker] = useState(false);
  const [showRescheduleTimePicker, setShowRescheduleTimePicker] = useState(false);

  // Match score state
  const [games, setGames] = useState<Array<{
    game_type: 'doubles' | 'singles';
    game_number: number;
    home_players: string[];
    away_players: string[];
    sets: Array<{ home_score: number; away_score: number }>;
    winner: 'home' | 'away' | null;
  }>>([]);
  const [headToHeadScore, setHeadToHeadScore] = useState<{ home: number; away: number }>({ home: 0, away: 0 });
  const [opposingTeamMembers, setOpposingTeamMembers] = useState<TeamMember[]>([]);
  const [homeTeamRoster, setHomeTeamRoster] = useState<TeamMember[]>([]);
  const [awayTeamRoster, setAwayTeamRoster] = useState<TeamMember[]>([]);
  const [isUserTeamHome, setIsUserTeamHome] = useState<boolean>(true);
  
  // Score entry dropdowns
  const [showScoreDropdown, setShowScoreDropdown] = useState<{gameIndex: number; setIndex: number; side: 'home' | 'away'} | null>(null);
  const [showPlayerDropdown, setShowPlayerDropdown] = useState<{gameIndex: number; side: 'home' | 'away'; playerIndex: number} | null>(null);
  
  // Saved venues
  const [savedVenues, setSavedVenues] = useState<Array<{ venue_id: string; name: string; address: string }>>([]);

  const isAdmin = selectedTeam?.members.find(m => m.user_id === user?.user_id)?.is_admin ?? false;
  const isLeagueManager = selectedLeague?.manager_user_ids.includes(user?.user_id || '') ?? false;

  // Fetch saved venues
  const fetchSavedVenues = useCallback(async () => {
    if (!selectedLeague?.league_id) {
      setSavedVenues([]);
      return;
    }
    try {
      const venues = await leaguesAPI.getVenues(selectedLeague.league_id);
      setSavedVenues(venues);
    } catch (error) {
      console.error('Failed to fetch saved venues:', error);
      setSavedVenues([]);
    }
  }, [selectedLeague?.league_id]);

  const fetchLeagues = useCallback(async () => {
    if (!selectedTeam) {
      setLeagues([]);
      setSelectedLeague(null);
      return;
    }
    
    try {
      const data = await leaguesAPI.getAll();
      // Filter leagues to only show the one the selected team is in
      const teamLeague = data.find((league: League) => 
        league.teams?.some((t: any) => t.team_id === selectedTeam.team_id)
      );
      
      if (teamLeague) {
        setLeagues([teamLeague]);
        setSelectedLeague(teamLeague);
      } else {
        setLeagues([]);
        setSelectedLeague(null);
      }
    } catch (error) {
      console.error('Failed to fetch leagues:', error);
      setLeagues([]);
      setSelectedLeague(null);
    }
  }, [selectedTeam]);

  const fetchSeasons = useCallback(async () => {
    if (!selectedLeague) return;
    try {
      const data = await leaguesAPI.getSeasons(selectedLeague.league_id);
      setSeasons(data);
      
      const activeSeason = data.find((s: Season) => s.status === 'active');
      if (activeSeason) {
        const matchesData = await matchesAPI.getSeasonMatches(activeSeason.season_id);
        setMatches(matchesData);
      } else {
        setMatches([]);
      }
    } catch (error) {
      console.error('Failed to fetch seasons:', error);
    }
  }, [selectedLeague]);

  const fetchManagerNames = useCallback(async () => {
    if (!selectedLeague) {
      setManagerNames([]);
      return;
    }
    try {
      const managers = await leaguesAPI.getManagers(selectedLeague.league_id);
      setManagerNames(managers.map((m: any) => m.name));
    } catch (error) {
      console.error('Failed to fetch manager names:', error);
    }
  }, [selectedLeague]);

  const fetchTeamMembers = useCallback(async () => {
    if (!selectedTeam) {
      setTeamMembers([]);
      return;
    }
    try {
      const team = await teamsAPI.get(selectedTeam.team_id);
      setTeamMembers(team.members);
    } catch (error) {
      console.error('Failed to fetch team members:', error);
      setTeamMembers([]);
    }
  }, [selectedTeam]);

  // Clear state and refetch when team changes
  useEffect(() => {
    // Immediately clear all league-related state to prevent stale data
    setLeagues([]);
    setSelectedLeague(null);
    setSeasons([]);
    setMatches([]);
    setTeamMembers([]);
    setManagerNames([]);
    setLeagueJoinRequests([]);
    setSelectedMatch(null);
    setShowMatchScoreModal(false);
    setShowScheduleModal(false);
    setShowRescheduleModal(false);
    setShowCreateSeasonModal(false);
    setShowArchivedSeasons(false);
    setShowAssignModal(false);
    setShowTeamsModal(false);
    setShowSeasonMatches(false);
    setShowTeamRosterModal(false);
    setShowLeagueJoinRequestsModal(false);
    setShowArchiveConfirm(false);
    setShowDeleteConfirm(false);
    
    // Then fetch new data
    fetchLeagues();
    fetchTeamMembers();
  }, [selectedTeam?.team_id]); // Only trigger on team_id change

  useEffect(() => {
    if (selectedLeague) {
      fetchSeasons();
      fetchManagerNames();
      // Also fetch join requests to know if button should be shown
      if (isLeagueManager) {
        fetchLeagueJoinRequests();
      }
    }
  }, [selectedLeague, fetchSeasons, fetchManagerNames, isLeagueManager]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchLeagues(), fetchSeasons(), fetchTeamMembers(), fetchManagerNames()]);
    setRefreshing(false);
  };

  // Refresh data when screen gains focus (e.g., after setting availability from notifications)
  useFocusEffect(
    useCallback(() => {
      if (selectedLeague) {
        fetchSeasons();
        fetchSavedVenues();
      }
    }, [selectedLeague, fetchSeasons, fetchSavedVenues])
  );

  // Fetch league join requests (for league managers)
  const fetchLeagueJoinRequests = useCallback(async () => {
    if (!selectedLeague || !isLeagueManager) return;
    try {
      const requests = await leaguesAPI.getJoinRequests(selectedLeague.league_id);
      setLeagueJoinRequests(requests.filter((r: any) => r.status === 'pending'));
    } catch (error) {
      console.error('Failed to fetch league join requests:', error);
    }
  }, [selectedLeague, isLeagueManager]);

  // Handle responding to league join request
  const handleRespondToLeagueJoinRequest = async (requestId: string, action: 'approve' | 'deny') => {
    if (!selectedLeague) return;
    
    setLoading(true);
    try {
      await leaguesAPI.respondToJoinRequest(selectedLeague.league_id, requestId, action);
      await fetchLeagueJoinRequests();
      await fetchLeagues();
      Alert.alert('Success', action === 'approve' ? 'Team has been added to the league!' : 'Request denied');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to process request');
    } finally {
      setLoading(false);
    }
  };

  // Open league join requests modal
  const openLeagueJoinRequestsModal = async () => {
    await fetchLeagueJoinRequests();
    setShowLeagueJoinRequestsModal(true);
  };

  const handleCreateLeague = async () => {
    if (!leagueName.trim()) {
      Alert.alert('Error', 'Please enter a league name');
      return;
    }
    
    if (!selectedTeam) {
      Alert.alert('Error', 'No team selected');
      return;
    }
    
    setLoading(true);
    try {
      const league = await leaguesAPI.create(leagueName.trim(), selectedTeam.team_id);
      await fetchLeagues();
      await refreshTeams();
      setSelectedLeague(league);
      setShowCreateLeagueModal(false);
      setLeagueName('');
      Alert.alert('Success', 'League created!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create league');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinLeague = async () => {
    if (!inviteCode.trim() || !selectedTeam) {
      Alert.alert('Error', 'Please enter an invite code');
      return;
    }
    
    setLoading(true);
    try {
      const result = await leaguesAPI.joinRequest(inviteCode.trim().toUpperCase(), selectedTeam.team_id);
      setShowJoinLeagueModal(false);
      setInviteCode('');
      Alert.alert('Success', `Request sent to join ${result.league_name}`);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to join league');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSeason = async () => {
    if (!selectedLeague || !seasonName.trim()) {
      Alert.alert('Error', 'Please enter a season name');
      return;
    }
    
    setLoading(true);
    try {
      const doublesValue = parseInt(doublesPerMatch);
      const singlesValue = parseInt(singlesPerMatch);
      
      await leaguesAPI.createSeason(selectedLeague.league_id, {
        name: seasonName.trim(),
        scoring_type: scoringType,
        rounds_robin: parseInt(roundsRobin) || 1,
        doubles_per_match: scoringType === 'set_based' ? (isNaN(doublesValue) ? 3 : doublesValue) : 0,
        singles_per_match: scoringType === 'set_based' ? (isNaN(singlesValue) ? 2 : singlesValue) : 0,
        points_to_win: scoringType === 'set_based' ? (parseInt(pointsToWin) || 11) : 0,
        sets_to_win: scoringType === 'set_based' ? (parseInt(setsToWin) || 1) : 1,
      });
      
      await Promise.all([fetchLeagues(), fetchSeasons()]);
      setShowCreateSeasonModal(false);
      resetSeasonForm();
      Alert.alert('Success', 'Season created! Matches have been generated.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create season');
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleMatch = async () => {
    if (!selectedMatch) return;
    
    setLoading(true);
    try {
      // Combine location fields into a readable format
      let locationDisplay = '';
      if (scheduleLocationName) {
        locationDisplay = scheduleLocationName;
        if (scheduleLocationAddress) {
          locationDisplay += ` - ${scheduleLocationAddress}`;
        }
        if (scheduleLocation) {
          locationDisplay += ` (${scheduleLocation})`;
        }
      } else if (scheduleLocationAddress) {
        locationDisplay = scheduleLocationAddress;
        if (scheduleLocation) {
          locationDisplay += ` (${scheduleLocation})`;
        }
      } else {
        locationDisplay = scheduleLocation;
      }
      
      await matchesAPI.updateSchedule(selectedMatch.match_id, {
        date: scheduleDate || undefined,
        time: scheduleTime || undefined,
        location: locationDisplay || undefined,
        location_name: scheduleLocationName || undefined,
        location_address: scheduleLocationAddress || undefined,
      });
      
      // Save venue to league's saved venues if it has a name
      if (scheduleLocationName && selectedMatch.league_id) {
        try {
          await leaguesAPI.saveVenue(selectedMatch.league_id, {
            name: scheduleLocationName,
            address: scheduleLocationAddress || '',
          });
        } catch (e) {
          // Silently fail venue save - it's not critical
        }
      }
      
      await fetchSeasons();
      setShowScheduleModal(false);
      resetScheduleForm();
      Alert.alert('Success', 'Match scheduled! Team members have been notified.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to schedule match');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAvailability = async (matchId: string, status: 'available' | 'maybe' | 'unavailable') => {
    try {
      await matchesAPI.updateAvailability(matchId, status);
      await fetchSeasons();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update availability');
    }
  };

  const handleAssignPlayer = async (playerId: string) => {
    if (!selectedMatch) return;
    
    try {
      await matchesAPI.assignPlayer(selectedMatch.match_id, playerId);
      await fetchSeasons();
      
      // Update selected match
      const updatedMatch = await matchesAPI.get(selectedMatch.match_id);
      setSelectedMatch(updatedMatch);
      
      Alert.alert('Success', 'Player assigned! They will be notified to confirm.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to assign player');
    }
  };

  const handleConfirmAssignment = async (matchId: string) => {
    try {
      await matchesAPI.confirmAssignment(matchId);
      await fetchSeasons();
      Alert.alert('Success', 'Assignment confirmed!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to confirm assignment');
    }
  };

  const handleRemoveTeam = async (teamId: string, teamName: string) => {
    if (!selectedLeague) return;
    
    Alert.alert(
      'Remove Team',
      `Are you sure you want to remove "${teamName}" from the league?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await leaguesAPI.removeTeam(selectedLeague.league_id, teamId);
              await fetchLeagues();
              Alert.alert('Success', 'Team removed from league');
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to remove team');
            }
          },
        },
      ]
    );
  };

  const handleWithdrawTeam = async () => {
    if (!selectedLeague || !selectedTeam) return;
    
    Alert.alert(
      'Withdraw from League',
      `Are you sure you want to withdraw "${selectedTeam.name}" from "${selectedLeague.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: async () => {
            try {
              await leaguesAPI.withdrawTeam(selectedLeague.league_id, selectedTeam.team_id);
              await Promise.all([fetchLeagues(), refreshTeams()]);
              setSelectedLeague(null);
              Alert.alert('Success', 'Team has withdrawn from the league');
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to withdraw');
            }
          },
        },
      ]
    );
  };

  const handleDeleteLeague = async () => {
    if (!selectedLeague || !isLeagueManager) return;
    
    Alert.alert(
      'Delete League',
      `Are you sure you want to permanently delete "${selectedLeague.name}"?\n\nThis will delete:\n• All seasons and matches\n• All league chats\n• All saved venues\n\nThis action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete League',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await leaguesAPI.deleteLeague(selectedLeague.league_id);
              await Promise.all([fetchLeagues(), refreshTeams()]);
              setSelectedLeague(null);
              Alert.alert('Success', 'League has been permanently deleted');
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to delete league');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const initializeScoreEntry = async (match: Match) => {
    if (!selectedLeague) return;
    
    // Determine if user's team is home or away
    const isHome = selectedTeam?.team_id === match.home_team_id;
    setIsUserTeamHome(isHome);
    
    // Get both teams' rosters for the match
    const homeTeamId = match.home_team_id;
    const awayTeamId = match.away_team_id;
    
    try {
      // Fetch both team rosters (roster endpoint allows same-league access)
      const [homeRoster, awayRoster] = await Promise.all([
        teamsAPI.getRoster(homeTeamId),
        teamsAPI.getRoster(awayTeamId)
      ]);
      
      // Store both rosters for dropdown selection
      setHomeTeamRoster(homeRoster.members || []);
      setAwayTeamRoster(awayRoster.members || []);
      
      // Keep opposingTeamMembers for backward compatibility
      if (isHome) {
        setOpposingTeamMembers(awayRoster.members || []);
      } else {
        setOpposingTeamMembers(homeRoster.members || []);
      }
    } catch (error) {
      console.error('Failed to fetch team rosters:', error);
    }
    
    // Get active season for game counts
    const activeSeason = seasons.find(s => s.status === 'active');
    const doublesCount = activeSeason?.doubles_per_match ?? 3;
    const singlesCount = activeSeason?.singles_per_match ?? 2;
    const setsToWin = activeSeason?.sets_to_win ?? 1;
    const totalSets = setsToWin * 2 - 1; // Best of 1=1 set, 2=3 sets, 3=5 sets
    
    // Initialize games array
    const initialGames = [];
    
    // Add doubles games (only if count > 0)
    for (let i = 1; i <= doublesCount; i++) {
      initialGames.push({
        game_type: 'doubles' as const,
        game_number: i,
        home_players: [] as string[],
        away_players: [] as string[],
        sets: Array(totalSets).fill(null).map(() => ({ home_score: 0, away_score: 0 })),
        winner: null as 'home' | 'away' | null,
      });
    }
    
    // Add singles games (only if count > 0)
    for (let i = 1; i <= singlesCount; i++) {
      initialGames.push({
        game_type: 'singles' as const,
        game_number: i,
        home_players: [] as string[],
        away_players: [] as string[],
        sets: Array(totalSets).fill(null).map(() => ({ home_score: 0, away_score: 0 })),
        winner: null as 'home' | 'away' | null,
      });
    }
    
    setGames(initialGames);
    setSelectedMatch(match);
    setShowMatchScoreModal(true);
  };

  const updateGamePlayer = (gameIndex: number, team: 'home' | 'away', playerIndex: number, playerId: string) => {
    const newGames = [...games];
    const players = team === 'home' ? newGames[gameIndex].home_players : newGames[gameIndex].away_players;
    
    if (playerIndex < players.length) {
      players[playerIndex] = playerId;
    } else {
      players.push(playerId);
    }
    
    if (team === 'home') {
      newGames[gameIndex].home_players = players;
    } else {
      newGames[gameIndex].away_players = players;
    }
    
    setGames(newGames);
  };

  const updateSetScore = (gameIndex: number, setIndex: number, team: 'home' | 'away', score: number) => {
    const newGames = [...games];
    if (team === 'home') {
      newGames[gameIndex].sets[setIndex].home_score = score;
    } else {
      newGames[gameIndex].sets[setIndex].away_score = score;
    }
    
    // Determine game winner based on sets won
    const homeWins = newGames[gameIndex].sets.filter(s => s.home_score > s.away_score).length;
    const awayWins = newGames[gameIndex].sets.filter(s => s.away_score > s.home_score).length;
    const setsNeeded = Math.ceil(newGames[gameIndex].sets.length / 2);
    
    if (homeWins >= setsNeeded) {
      newGames[gameIndex].winner = 'home';
    } else if (awayWins >= setsNeeded) {
      newGames[gameIndex].winner = 'away';
    } else {
      newGames[gameIndex].winner = null;
    }
    
    setGames(newGames);
  };

  const calculateMatchScore = () => {
    const homeWins = games.filter(g => g.winner === 'home').length;
    const awayWins = games.filter(g => g.winner === 'away').length;
    return { homeWins, awayWins };
  };

  const handleSubmitScore = async () => {
    if (!selectedMatch) return;
    
    const activeSeason = seasons.find(s => s.status === 'active');
    const isHeadToHead = activeSeason?.scoring_type === 'head_to_head';
    
    if (isHeadToHead) {
      // Head-to-head scoring - just submit final scores
      if (headToHeadScore.home === headToHeadScore.away) {
        Alert.alert('Error', 'Scores cannot be tied. Please enter the final score.');
        return;
      }
      
      setLoading(true);
      try {
        await matchesAPI.submitScore(selectedMatch.match_id, {
          games: [],
          home_final_score: headToHeadScore.home,
          away_final_score: headToHeadScore.away,
          winner_team_id: headToHeadScore.home > headToHeadScore.away ? selectedMatch.home_team_id : selectedMatch.away_team_id,
        });
        
        await fetchSeasons();
        setShowMatchScoreModal(false);
        setHeadToHeadScore({ home: 0, away: 0 });
        Alert.alert('Success', 'Score submitted! The opposing team will be notified to confirm.');
      } catch (error: any) {
        Alert.alert('Error', error.response?.data?.detail || 'Failed to submit score');
      } finally {
        setLoading(false);
      }
      return;
    }
    
    // Set-based scoring
    const { homeWins, awayWins } = calculateMatchScore();
    
    // Validate all games have winners
    const incompleteGames = games.filter(g => g.winner === null);
    if (incompleteGames.length > 0) {
      Alert.alert('Error', 'Please complete all game scores');
      return;
    }
    
    setLoading(true);
    try {
      // Transform games to the backend format with game_id and calculated scores
      const formattedGames = games.map((game, index) => {
        // Calculate game-level home/away scores (sum of set scores or sets won)
        const homeSetWins = game.sets.filter(s => s.home_score > s.away_score).length;
        const awaySetWins = game.sets.filter(s => s.away_score > s.home_score).length;
        
        return {
          game_id: `game_${selectedMatch.match_id}_${index + 1}`,
          game_type: game.game_type,
          home_players: game.home_players,
          away_players: game.away_players,
          home_score: homeSetWins,  // Number of sets won by home
          away_score: awaySetWins,  // Number of sets won by away
          sets: game.sets.map(s => ({
            home: s.home_score,
            away: s.away_score
          }))
        };
      });
      
      await matchesAPI.submitScore(selectedMatch.match_id, {
        games: formattedGames,
        home_final_score: homeWins,
        away_final_score: awayWins,
        winner_team_id: homeWins > awayWins ? selectedMatch.home_team_id : selectedMatch.away_team_id,
      });
      
      await fetchSeasons();
      setShowMatchScoreModal(false);
      setGames([]);
      Alert.alert('Success', 'Score submitted! The opposing team will be notified to confirm.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to submit score');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmScore = async (matchId: string) => {
    setLoading(true);
    try {
      await matchesAPI.confirmScore(matchId);
      await fetchSeasons();
      await fetchLeagues(); // Refresh standings
      Alert.alert('Success', 'Score confirmed! Standings have been updated.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to confirm score');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      // Use web API for web platform, React Native Clipboard for native
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(text);
      } else {
        Clipboard.setString(text);
      }
      Alert.alert('Copied!', `${label} copied to clipboard: ${text}`);
    } catch (error) {
      // Fallback: show the code in an alert so user can manually copy
      Alert.alert(label, `${text}\n\n(Long press to copy)`);
    }
  };

  const handleArchiveSeason = async () => {
    if (!selectedLeague) return;
    
    // Find active season from current seasons list
    const currentActiveSeason = seasons.find(s => s.status === 'active');
    if (!currentActiveSeason) {
      Alert.alert('Error', 'No active season found');
      return;
    }
    
    // Show custom confirm modal
    setShowArchiveConfirm(true);
  };

  const confirmArchiveSeason = async () => {
    if (!selectedLeague) return;
    
    const currentActiveSeason = seasons.find(s => s.status === 'active');
    if (!currentActiveSeason) return;
    
    setLoading(true);
    try {
      await leaguesAPI.archiveSeason(selectedLeague.league_id, currentActiveSeason.season_id);
      await Promise.all([fetchLeagues(), fetchSeasons()]);
      setShowArchiveConfirm(false);
      Alert.alert('Success', 'Season archived successfully');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to archive season');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSeason = async () => {
    if (!selectedLeague) return;
    
    // Find active season from current seasons list
    const currentActiveSeason = seasons.find(s => s.status === 'active');
    if (!currentActiveSeason) {
      Alert.alert('Error', 'No active season found');
      return;
    }
    
    // Show custom confirm modal
    setShowDeleteConfirm(true);
  };

  const confirmDeleteSeason = async () => {
    if (!selectedLeague) return;
    
    const currentActiveSeason = seasons.find(s => s.status === 'active');
    if (!currentActiveSeason) return;
    
    setLoading(true);
    try {
      await leaguesAPI.deleteSeason(selectedLeague.league_id, currentActiveSeason.season_id);
      await Promise.all([fetchLeagues(), fetchSeasons()]);
      setShowDeleteConfirm(false);
      Alert.alert('Success', 'Season deleted successfully');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to delete season');
    } finally {
      setLoading(false);
    }
  };

  const handleViewTeamRoster = async (teamId: string, teamName: string) => {
    try {
      const roster = await leaguesAPI.getTeamRoster(teamId);
      setViewingTeamRoster(roster);
      setShowTeamRosterModal(true);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to load team roster');
    }
  };

  const handleViewTeamHistory = async (teamId: string, teamName: string) => {
    try {
      setLoadingHistory(true);
      setHistoryTeamName(teamName);
      setShowTeamHistoryModal(true);
      
      // Get the active season ID if available
      const seasonId = selectedLeague?.active_season_id;
      const history = await teamsAPI.getMatchHistory(teamId, seasonId || undefined);
      setTeamMatchHistory(history);
    } catch (error: any) {
      console.error('Error fetching team history:', error);
      Alert.alert('Error', error.response?.data?.detail || 'Failed to load match history');
    } finally {
      setLoadingHistory(false);
    }
  };

  const canCreateSeason = () => {
    if (!selectedLeague) return false;
    if (selectedLeague.active_season_id) return false;
    return (selectedLeague.teams?.length || 0) >= 2;
  };

  const resetSeasonForm = () => {
    setSeasonName('');
    setScoringType('set_based');
    setRoundsRobin('1');
    setDoublesPerMatch('3');
    setSinglesPerMatch('2');
    setPointsToWin('11');
    setSetsToWin('1');
  };

  const resetScheduleForm = () => {
    setScheduleDate('');
    setScheduleTime('');
    setScheduleLocation('');
    setScheduleLocationName('');
    setScheduleLocationAddress('');
  };

  // Open location in maps
  const openMatchInMaps = (address: string) => {
    const encodedAddress = encodeURIComponent(address);
    const url = Platform.select({
      ios: `maps:0,0?q=${encodedAddress}`,
      android: `geo:0,0?q=${encodedAddress}`,
      default: `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`,
    });
    if (url) Linking.openURL(url);
  };

  // Add match to calendar
  const addMatchToCalendar = async (match: Match) => {
    try {
      const { status } = await Calendar.requestCalendarPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Calendar access is needed to add events');
        return;
      }

      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const defaultCalendar = calendars.find(c => c.allowsModifications) || calendars[0];
      
      if (!defaultCalendar) {
        Alert.alert('Error', 'No calendar found on this device');
        return;
      }

      // Parse match date and time
      const [datePart] = (match.date || '').split('T');
      const [year, month, day] = datePart.split('-').map(Number);
      
      // Parse time like "6:00 PM"
      const timeMatch = (match.time || '').match(/(\d+):(\d+)\s*(AM|PM)/i);
      let hours = 18, minutes = 0;
      if (timeMatch) {
        hours = parseInt(timeMatch[1]);
        minutes = parseInt(timeMatch[2]);
        if (timeMatch[3].toUpperCase() === 'PM' && hours !== 12) hours += 12;
        if (timeMatch[3].toUpperCase() === 'AM' && hours === 12) hours = 0;
      }

      const startDate = new Date(year, month - 1, day, hours, minutes);
      const endDate = new Date(startDate.getTime() + 120 * 60 * 1000); // 2 hours

      await Calendar.createEventAsync(defaultCalendar.id, {
        title: `League Match: ${match.home_team_name} vs ${match.away_team_name}`,
        startDate,
        endDate,
        location: match.location || '',
        notes: `${selectedLeague?.name || 'League'} Match`,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });

      Alert.alert('Success', 'Match added to your calendar!');
    } catch (error) {
      console.error('Calendar error:', error);
      Alert.alert('Error', 'Failed to add event to calendar');
    }
  };

  // Check if match date/time has passed
  const hasMatchTimePassed = (match: Match) => {
    if (!match.date) return false;
    
    try {
      // Extract date part (handle ISO format if present)
      const datePart = match.date.includes('T') ? match.date.split('T')[0] : match.date;
      
      // Parse time - convert 12-hour to 24-hour format
      let hours24 = 0;
      let minutes = 0;
      
      if (match.time) {
        // Match formats like "9:30 AM", "12:00 PM", "2:30 PM"
        const timeMatch = match.time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (timeMatch) {
          let hour = parseInt(timeMatch[1], 10);
          minutes = parseInt(timeMatch[2], 10);
          const period = timeMatch[3].toUpperCase();
          
          // Convert to 24-hour format
          if (period === 'AM') {
            hours24 = hour === 12 ? 0 : hour;
          } else { // PM
            hours24 = hour === 12 ? 12 : hour + 12;
          }
        } else {
          // Try 24-hour format "14:30" or "9:30" (without AM/PM)
          const time24Match = match.time.match(/^(\d{1,2}):(\d{2})$/);
          if (time24Match) {
            hours24 = parseInt(time24Match[1], 10);
            minutes = parseInt(time24Match[2], 10);
          }
        }
      }
      
      // Build ISO string: "2026-02-15T09:30:00"
      const hoursStr = hours24.toString().padStart(2, '0');
      const minsStr = minutes.toString().padStart(2, '0');
      const isoString = `${datePart}T${hoursStr}:${minsStr}:00`;
      
      const matchDateTime = new Date(isoString);
      const now = new Date();
      
      // Check if date parsed correctly
      if (isNaN(matchDateTime.getTime())) {
        console.error('[hasMatchTimePassed] Invalid date:', isoString);
        return true; // Allow score entry if we can't parse
      }
      
      const hasPassed = now.getTime() > matchDateTime.getTime();
      
      // Debug logging
      console.log(`[hasMatchTimePassed] Match ${match.match_id}: date="${match.date}", time="${match.time}"`);
      console.log(`[hasMatchTimePassed] Parsed ISO: ${isoString}`);
      console.log(`[hasMatchTimePassed] matchDateTime: ${matchDateTime.toISOString()} (${matchDateTime.getTime()})`);
      console.log(`[hasMatchTimePassed] now: ${now.toISOString()} (${now.getTime()})`);
      console.log(`[hasMatchTimePassed] Result: ${hasPassed}`);
      
      return hasPassed;
    } catch (error) {
      console.error('[hasMatchTimePassed] Error:', error);
      // If there's an error, allow score entry for matches with a date set
      return true;
    }
  };

  // Handle reschedule match
  const handleRescheduleMatch = async () => {
    if (!selectedMatch || !rescheduleDate || !rescheduleTime) {
      Alert.alert('Error', 'Please select a new date and time');
      return;
    }
    
    setLoading(true);
    try {
      await matchesAPI.reschedule(selectedMatch.match_id, {
        date: rescheduleDate,
        time: rescheduleTime,
        location: selectedMatch.location,
        reason: rescheduleReason.trim() || undefined,
      });
      
      await fetchSeasons();
      setShowRescheduleModal(false);
      setRescheduleDate('');
      setRescheduleTime('');
      setRescheduleReason('');
      Alert.alert('Success', 'Match rescheduled. All players have been notified to update their availability.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to reschedule match');
    } finally {
      setLoading(false);
    }
  };

  const getFormattedDate = (dateStr: string | undefined) => {
    if (!dateStr) return '';
    const dateOption = DATE_OPTIONS.find(d => d.value === dateStr);
    return dateOption?.label || dateStr;
  };

  const getMyAvailability = (match: Match) => {
    const isHome = selectedTeam?.team_id === match.home_team_id;
    const availabilities = isHome ? match.home_availability : match.away_availability;
    return availabilities?.find(a => a.user_id === user?.user_id)?.status;
  };

  const getMyAssignment = (match: Match) => {
    const isHome = selectedTeam?.team_id === match.home_team_id;
    const assignments = isHome ? match.home_assignments : match.away_assignments;
    return assignments?.find(a => a.user_id === user?.user_id);
  };

  const getAvailablePlayers = (match: Match) => {
    const isHome = selectedTeam?.team_id === match.home_team_id;
    const availabilities = isHome ? match.home_availability : match.away_availability;
    const assignments = isHome ? match.home_assignments : match.away_assignments;
    
    // Get players who are available and not already assigned
    const assignedIds = (assignments || []).map(a => a.user_id);
    const availablePlayers = (availabilities || [])
      .filter(a => a.status === 'available' && !assignedIds.includes(a.user_id))
      .map(a => {
        const member = teamMembers.find(m => m.user_id === a.user_id);
        return member ? { ...a, name: member.name } : null;
      })
      .filter(Boolean);
    
    return availablePlayers;
  };

  const sortedTeams = selectedLeague?.teams
    .slice()
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      return (b.points_for - b.points_against) - (a.points_for - a.points_against);
    }) ?? [];

  const renderMatch = (match: Match) => {
    const myAvailability = getMyAvailability(match);
    const myAssignment = getMyAssignment(match);
    const isMyMatch = selectedTeam?.team_id === match.home_team_id || selectedTeam?.team_id === match.away_team_id;
    const isHome = selectedTeam?.team_id === match.home_team_id;
    const confirmedPlayers = isHome 
      ? (match.home_assignments || []).filter(a => a.confirmed).length
      : (match.away_assignments || []).filter(a => a.confirmed).length;
    
    return (
      <TouchableOpacity
        key={match.match_id}
        style={styles.matchCard}
        onPress={() => setSelectedMatch(match)}
      >
        <View style={styles.matchTeams}>
          <Text style={[
            styles.matchTeamName,
            match.winner_team_id === match.home_team_id && styles.matchWinner,
          ]}>
            {match.home_team_name}
          </Text>
          <View style={styles.matchScore}>
            {match.status === 'confirmed' || match.status === 'completed' ? (
              <Text style={styles.matchScoreText}>
                {match.home_final_score} - {match.away_final_score}
              </Text>
            ) : (
              <Text style={styles.matchVs}>vs</Text>
            )}
          </View>
          <Text style={[
            styles.matchTeamName,
            match.winner_team_id === match.away_team_id && styles.matchWinner,
          ]}>
            {match.away_team_name}
          </Text>
        </View>
        
        {match.date && (
          <View style={styles.matchInfo}>
            <MaterialCommunityIcons name="calendar" size={14} color={COLORS.textMuted} />
            <Text style={styles.matchInfoText}>{match.date}</Text>
            {match.time && (
              <>
                <MaterialCommunityIcons name="clock" size={14} color={COLORS.textMuted} />
                <Text style={styles.matchInfoText}>{match.time}</Text>
              </>
            )}
            {match.location && (
              <View style={styles.matchLocationRow}>
                <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.textMuted} style={{ marginRight: 4 }} />
                <Text style={styles.matchLocationText} numberOfLines={1}>{match.location}</Text>
                <TouchableOpacity 
                  style={styles.matchLocationLink}
                  onPress={() => openMatchInMaps(match.location || '')}
                >
                  <Text style={styles.matchOpenMapsHint}>→ Maps</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
        
        {/* Add to Calendar Button - for scheduled matches with date */}
        {isMyMatch && match.date && match.time && (
          <TouchableOpacity
            style={styles.addToCalendarMatchButton}
            onPress={() => addMatchToCalendar(match)}
          >
            <MaterialCommunityIcons name="calendar-plus" size={16} color={COLORS.accent} />
            <Text style={styles.addToCalendarMatchText}>Add to Calendar</Text>
          </TouchableOpacity>
        )}
        
        {/* League Manager: Schedule Button */}
        {isLeagueManager && match.status === 'scheduled' && !match.date && (
          <TouchableOpacity
            style={styles.scheduleButton}
            onPress={() => {
              setSelectedMatch(match);
              setShowScheduleModal(true);
            }}
          >
            <MaterialCommunityIcons name="calendar-edit" size={16} color={COLORS.accent} />
            <Text style={styles.scheduleButtonText}>Schedule Match</Text>
          </TouchableOpacity>
        )}
        
        {/* Player Availability Buttons */}
        {isMyMatch && match.status === 'scheduled' && match.date && (
          <View style={styles.availabilitySection}>
            <Text style={styles.availabilityLabel}>Your availability:</Text>
            <View style={styles.availabilityButtons}>
              {(['available', 'maybe', 'unavailable'] as const).map((status) => (
                <TouchableOpacity
                  key={status}
                  style={[
                    styles.availabilityButton,
                    myAvailability === status && styles.availabilityButtonActive,
                    status === 'available' && myAvailability === status && styles.availabilityButtonGreen,
                    status === 'maybe' && myAvailability === status && styles.availabilityButtonYellow,
                    status === 'unavailable' && myAvailability === status && styles.availabilityButtonRed,
                  ]}
                  onPress={() => handleUpdateAvailability(match.match_id, status)}
                >
                  <Text style={[
                    styles.availabilityButtonText,
                    myAvailability === status && styles.availabilityButtonTextActive,
                  ]}>
                    {status === 'available' ? '✓' : status === 'maybe' ? '?' : '✗'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
        
        {/* Assignment Confirmation */}
        {myAssignment && !myAssignment.confirmed && (
          <TouchableOpacity
            style={styles.confirmAssignmentButton}
            onPress={() => handleConfirmAssignment(match.match_id)}
          >
            <MaterialCommunityIcons name="check-circle" size={20} color={COLORS.white} />
            <Text style={styles.confirmAssignmentText}>Confirm Your Attendance</Text>
          </TouchableOpacity>
        )}
        
        {/* Assignment Status */}
        {myAssignment?.confirmed && (
          <View style={styles.assignedBadge}>
            <MaterialCommunityIcons name="check-decagram" size={16} color={COLORS.success} />
            <Text style={styles.assignedBadgeText}>You're confirmed for this match</Text>
          </View>
        )}
        
        {/* Admin: Assign Players Button */}
        {isAdmin && isMyMatch && match.status === 'scheduled' && match.date && (
          <TouchableOpacity
            style={styles.assignPlayersButton}
            onPress={() => {
              setSelectedMatch(match);
              setShowAssignModal(true);
            }}
          >
            <MaterialCommunityIcons name="account-plus" size={16} color={COLORS.accent} />
            <Text style={styles.assignPlayersText}>
              Manage Players ({confirmedPlayers} confirmed)
            </Text>
          </TouchableOpacity>
        )}
        
        {/* Admin: Enter Score Button - only enabled after match date/time has passed */}
        {isAdmin && isMyMatch && match.status === 'scheduled' && match.date && !match.score_submitted_by && (
          <TouchableOpacity
            style={[
              styles.enterScoreButton,
              !hasMatchTimePassed(match) && styles.enterScoreButtonDisabled
            ]}
            onPress={() => {
              if (!hasMatchTimePassed(match)) {
                Alert.alert('Not Yet', 'Match scores can only be entered after the scheduled match time has passed.');
                return;
              }
              initializeScoreEntry(match);
            }}
          >
            <MaterialCommunityIcons 
              name="scoreboard" 
              size={16} 
              color={hasMatchTimePassed(match) ? COLORS.white : COLORS.textMuted} 
            />
            <Text style={[
              styles.enterScoreText,
              !hasMatchTimePassed(match) && styles.enterScoreTextDisabled
            ]}>
              {hasMatchTimePassed(match) ? 'Enter Match Score' : 'Score Entry (After Match)'}
            </Text>
          </TouchableOpacity>
        )}
        
        {/* League Manager: Reschedule Match Button */}
        {isLeagueManager && match.date && match.status === 'scheduled' && !match.score_submitted_by && (
          <TouchableOpacity
            style={styles.rescheduleButton}
            onPress={() => {
              setSelectedMatch(match);
              setShowRescheduleModal(true);
            }}
          >
            <MaterialCommunityIcons name="calendar-refresh" size={16} color={COLORS.warning} />
            <Text style={styles.rescheduleButtonText}>Reschedule/Postpone</Text>
          </TouchableOpacity>
        )}
        
        {/* Score Submitted - Waiting for Confirmation */}
        {match.status === 'completed' && !match.score_confirmed && (
          <View style={styles.scoreSubmittedBadge}>
            <MaterialCommunityIcons name="clock" size={16} color={COLORS.warning} />
            <Text style={styles.scoreSubmittedText}>Score submitted - awaiting confirmation</Text>
          </View>
        )}
        
        {/* Opposing Admin: Confirm Score Button */}
        {isAdmin && isMyMatch && match.status === 'completed' && !match.score_confirmed && match.score_submitted_by !== user?.user_id && (
          <TouchableOpacity
            style={styles.confirmScoreButton}
            onPress={() => handleConfirmScore(match.match_id)}
          >
            <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.white} />
            <Text style={styles.confirmScoreText}>Confirm Score</Text>
          </TouchableOpacity>
        )}
        
        {/* Score Confirmed Badge */}
        {match.score_confirmed && (
          <View style={styles.scoreConfirmedBadge}>
            <MaterialCommunityIcons name="check-decagram" size={16} color={COLORS.success} />
            <Text style={styles.scoreConfirmedText}>Score confirmed</Text>
          </View>
        )}
        
        <View style={styles.matchStatusBadge}>
          <Text style={styles.matchStatusText}>
            {match.status?.charAt(0)?.toUpperCase() + (match.status?.slice(1) || '') || 'Unknown'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="trophy" size={80} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No Team Selected</Text>
          <Text style={styles.emptyText}>Join or create a team to participate in leagues</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!selectedTeam.league_id && leagues.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="trophy" size={80} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No League Yet</Text>
          <Text style={styles.emptyText}>
            {isAdmin ? 'Create a league or join an existing one' : 'Ask your team admin to join a league'}
          </Text>
          {isAdmin && (
            <View style={styles.emptyActions}>
              <Button
                title="Create League"
                onPress={() => setShowCreateLeagueModal(true)}
                style={styles.emptyButton}
              />
              <Button
                title="Join League"
                onPress={() => setShowJoinLeagueModal(true)}
                variant="outline"
                style={styles.emptyButton}
              />
            </View>
          )}
        </View>

        {/* Modals for empty state */}
        <Modal visible={showCreateLeagueModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Create League</Text>
              <Input
                label="League Name"
                placeholder="Enter league name"
                value={leagueName}
                onChangeText={setLeagueName}
              />
              <View style={styles.modalButtons}>
                <Button
                  title="Cancel"
                  onPress={() => setShowCreateLeagueModal(false)}
                  variant="secondary"
                  style={{ flex: 1, marginRight: 8 }}
                />
                <Button
                  title="Create"
                  onPress={handleCreateLeague}
                  loading={loading}
                  style={{ flex: 1, marginLeft: 8 }}
                />
              </View>
            </View>
          </View>
        </Modal>

        <Modal visible={showJoinLeagueModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Join League</Text>
              <Input
                label="Invite Code"
                placeholder="Enter invite code"
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
              />
              <View style={styles.modalButtons}>
                <Button
                  title="Cancel"
                  onPress={() => setShowJoinLeagueModal(false)}
                  variant="secondary"
                  style={{ flex: 1, marginRight: 8 }}
                />
                <Button
                  title="Join"
                  onPress={handleJoinLeague}
                  loading={loading}
                  style={{ flex: 1, marginLeft: 8 }}
                />
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  const activeSeason = seasons.find(s => s.status === 'active');

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.accent}
          />
        }
      >
        {/* League Header */}
        <View style={styles.leagueHeader}>
          <View style={styles.leagueHeaderTop}>
            <View>
              <Text style={styles.leagueName}>{selectedLeague?.name || 'League'}</Text>
              <Text style={styles.leagueTeams}>
                {selectedLeague?.teams.length || 0} teams
              </Text>
              {managerNames.length > 0 && (
                <View style={styles.managerRow}>
                  <MaterialCommunityIcons name="shield-crown" size={14} color={COLORS.accent} />
                  <Text style={styles.managerText}>
                    Managed by: {managerNames.join(', ')}
                  </Text>
                </View>
              )}
            </View>
            {isAdmin && !isLeagueManager && (
              <TouchableOpacity
                style={styles.withdrawButton}
                onPress={handleWithdrawTeam}
              >
                <MaterialCommunityIcons name="exit-run" size={20} color={COLORS.error} />
              </TouchableOpacity>
            )}
          </View>
          {isLeagueManager && (
            <TouchableOpacity 
              style={styles.inviteTeamButton}
              onPress={() => setShowLeagueInviteModal(true)}
            >
              <MaterialCommunityIcons name="account-multiple-plus" size={20} color={COLORS.white} />
              <Text style={styles.inviteTeamButtonText}>Invite Team to League</Text>
            </TouchableOpacity>
          )}
          {isLeagueManager && leagueJoinRequests.length > 0 && (
            <TouchableOpacity 
              style={styles.joinRequestsButton}
              onPress={openLeagueJoinRequestsModal}
            >
              <MaterialCommunityIcons name="account-clock" size={20} color={COLORS.warning} />
              <Text style={styles.joinRequestsButtonText}>Pending Join Requests</Text>
              <View style={styles.requestsBadge}>
                <Text style={styles.requestsBadgeText}>{leagueJoinRequests.length}</Text>
              </View>
            </TouchableOpacity>
          )}
          {isLeagueManager && (
            <TouchableOpacity 
              style={styles.deleteLeagueButton}
              onPress={handleDeleteLeague}
            >
              <MaterialCommunityIcons name="delete-forever" size={20} color={COLORS.error} />
              <Text style={styles.deleteLeagueButtonText}>Delete League</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Season Info */}
        {activeSeason ? (
          <TouchableOpacity
            style={styles.seasonCard}
            onPress={() => isLeagueManager ? setShowSeasonMatches(true) : null}
            activeOpacity={isLeagueManager ? 0.7 : 1}
          >
            <View style={styles.seasonHeader}>
              <Text style={styles.seasonName}>{activeSeason.name}</Text>
              <View style={styles.seasonHeaderActions}>
                <View style={styles.seasonBadge}>
                  <Text style={styles.seasonBadgeText}>Active</Text>
                </View>
                {isLeagueManager && (
                  <View style={styles.seasonActionButtons}>
                    <TouchableOpacity
                      style={styles.archiveSeasonButton}
                      onPress={handleArchiveSeason}
                    >
                      <MaterialCommunityIcons name="archive" size={14} color={COLORS.warning} />
                      <Text style={styles.archiveSeasonButtonText}>Archive</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.deleteSeasonButton}
                      onPress={handleDeleteSeason}
                    >
                      <MaterialCommunityIcons name="delete" size={14} color={COLORS.error} />
                      <Text style={styles.deleteSeasonButtonText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
            <Text style={styles.seasonInfo}>
              {activeSeason.scoring_type === 'head_to_head' 
                ? 'Head-to-head scoring'
                : activeSeason.doubles_per_match > 0 && activeSeason.singles_per_match > 0 
                  ? `${activeSeason.doubles_per_match} doubles + ${activeSeason.singles_per_match} singles per match`
                  : activeSeason.doubles_per_match > 0 
                    ? `${activeSeason.doubles_per_match} doubles per match`
                    : activeSeason.singles_per_match > 0
                      ? `${activeSeason.singles_per_match} singles per match`
                      : 'No games configured'}
              {activeSeason.scoring_type === 'set_based' && activeSeason.points_to_win > 0
                ? ` | Games to ${activeSeason.points_to_win}` 
                : ''}
              {activeSeason.scoring_type === 'set_based' && activeSeason.sets_to_win && activeSeason.sets_to_win > 1 
                ? ` | Best of ${activeSeason.sets_to_win * 2 - 1} sets` 
                : ''}
            </Text>
            <Text style={styles.seasonMatchCount}>
              {matches.length} matches • {matches.filter(m => m.status === 'confirmed').length} completed
            </Text>
            {isLeagueManager && (
              <View style={styles.seasonClickHint}>
                <MaterialCommunityIcons name="calendar-edit" size={16} color={COLORS.accent} />
                <Text style={styles.seasonClickHintText}>Tap to manage matches</Text>
              </View>
            )}
          </TouchableOpacity>
        ) : isLeagueManager && canCreateSeason() ? (
          <TouchableOpacity
            style={styles.createSeasonButton}
            onPress={() => setShowCreateSeasonModal(true)}
          >
            <MaterialCommunityIcons name="plus" size={24} color={COLORS.accent} />
            <Text style={styles.createSeasonText}>Create Season</Text>
          </TouchableOpacity>
        ) : isLeagueManager && !canCreateSeason() ? (
          <View style={styles.needMoreTeamsCard}>
            <MaterialCommunityIcons name="information" size={24} color={COLORS.warning} />
            <Text style={styles.needMoreTeamsText}>
              You need at least 2 teams to create a season
            </Text>
            <Text style={styles.needMoreTeamsSubtext}>
              Share your invite code to add more teams
            </Text>
          </View>
        ) : (
          <View style={styles.noSeasonCard}>
            <Text style={styles.noSeasonText}>No active season</Text>
          </View>
        )}

        {/* Archived Seasons Toggle */}
        {seasons.filter(s => s.status === 'archived').length > 0 && (
          <TouchableOpacity
            style={styles.archivedSeasonsToggle}
            onPress={() => setShowArchivedSeasons(!showArchivedSeasons)}
          >
            <MaterialCommunityIcons 
              name={showArchivedSeasons ? 'chevron-up' : 'chevron-down'} 
              size={20} 
              color={COLORS.textSecondary} 
            />
            <Text style={styles.archivedSeasonsToggleText}>
              {showArchivedSeasons ? 'Hide' : 'Show'} Archived Seasons ({seasons.filter(s => s.status === 'archived').length})
            </Text>
          </TouchableOpacity>
        )}

        {/* Archived Seasons List */}
        {showArchivedSeasons && seasons.filter(s => s.status === 'archived').length > 0 && (
          <View style={styles.archivedSeasonsList}>
            {seasons.filter(s => s.status === 'archived').map(archivedSeason => (
              <View key={archivedSeason.season_id} style={styles.archivedSeasonCard}>
                <View style={styles.archivedSeasonHeader}>
                  <Text style={styles.archivedSeasonName}>{archivedSeason.name}</Text>
                  <View style={styles.archivedBadge}>
                    <Text style={styles.archivedBadgeText}>Archived</Text>
                  </View>
                </View>
                <Text style={styles.archivedSeasonInfo}>
                  {archivedSeason.scoring_type === 'head_to_head' 
                    ? 'Head-to-head scoring'
                    : archivedSeason.doubles_per_match > 0 && archivedSeason.singles_per_match > 0 
                      ? `${archivedSeason.doubles_per_match} doubles + ${archivedSeason.singles_per_match} singles`
                      : archivedSeason.doubles_per_match > 0 
                        ? `${archivedSeason.doubles_per_match} doubles`
                        : archivedSeason.singles_per_match > 0
                          ? `${archivedSeason.singles_per_match} singles`
                          : 'No games configured'}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Tabs */}
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'standings' && styles.tabActive]}
            onPress={() => setActiveTab('standings')}
          >
            <Text style={[styles.tabText, activeTab === 'standings' && styles.tabTextActive]}>
              Standings
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'matches' && styles.tabActive]}
            onPress={() => setActiveTab('matches')}
          >
            <Text style={[styles.tabText, activeTab === 'matches' && styles.tabTextActive]}>
              Matches
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'teams' && styles.tabActive]}
            onPress={() => setActiveTab('teams')}
          >
            <Text style={[styles.tabText, activeTab === 'teams' && styles.tabTextActive]}>
              Teams
            </Text>
          </TouchableOpacity>
        </View>

        {/* Content */}
        {activeTab === 'standings' && (
          <View style={styles.standingsContainer}>
            <View style={styles.standingsHeader}>
              <Text style={styles.standingsHeaderRank}>#</Text>
              <Text style={styles.standingsHeaderTeam}>Team</Text>
              <Text style={styles.standingsHeaderStat}>W</Text>
              <Text style={styles.standingsHeaderStat}>L</Text>
              <Text style={styles.standingsHeaderStat}>+/-</Text>
            </View>
            {sortedTeams.map((team, index) => (
              <TouchableOpacity 
                key={team.team_id} 
                style={[
                  styles.standingRow,
                  team.team_id === selectedTeam?.team_id && styles.standingRowHighlight
                ]}
                onPress={() => handleViewTeamHistory(team.team_id, team.team_name)}
              >
                <Text style={[styles.standingRank, index === 0 && styles.standingRankFirst]}>
                  {index + 1}
                </Text>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={[
                    styles.standingTeam,
                    team.team_id === selectedTeam?.team_id && styles.standingTeamHighlight,
                    { flex: 1 }
                  ]}>
                    {team.team_name}
                  </Text>
                  <MaterialCommunityIcons name="chevron-right" size={16} color={COLORS.textMuted} />
                </View>
                <Text style={styles.standingWins}>{team.wins}</Text>
                <Text style={styles.standingLosses}>{team.losses}</Text>
                <Text style={styles.standingPoints}>
                  {team.points_for - team.points_against > 0 ? '+' : ''}
                  {team.points_for - team.points_against}
                </Text>
              </TouchableOpacity>
            ))}
            <Text style={styles.standingsHint}>Tap a team to view match history</Text>
          </View>
        )}

        {activeTab === 'matches' && (
          <View style={styles.matchesContainer}>
            {matches.length > 0 ? (
              matches.map(match => renderMatch(match))
            ) : (
              <View style={styles.emptyMatches}>
                <MaterialCommunityIcons name="calendar-blank" size={48} color={COLORS.textMuted} />
                <Text style={styles.emptyMatchesText}>No matches scheduled</Text>
                {isLeagueManager && (
                  <Text style={styles.emptyMatchesSubtext}>Create a season to generate matches</Text>
                )}
              </View>
            )}
          </View>
        )}

        {activeTab === 'teams' && (
          <View style={styles.teamsContainer}>
            {selectedLeague?.teams.map((team) => (
              <TouchableOpacity 
                key={team.team_id} 
                style={styles.teamRow}
                onPress={() => handleViewTeamRoster(team.team_id, team.team_name)}
              >
                <View style={styles.teamRowInfo}>
                  <MaterialCommunityIcons name="account-group" size={24} color={COLORS.accent} />
                  <View>
                    <Text style={styles.teamRowName}>{team.team_name}</Text>
                    <Text style={styles.teamRowSubtext}>Tap to view roster</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isLeagueManager && team.team_id !== selectedTeam?.team_id && (
                    <TouchableOpacity
                      style={styles.removeTeamButton}
                      onPress={(e) => { 
                        e.stopPropagation(); 
                        handleRemoveTeam(team.team_id, team.team_name); 
                      }}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={COLORS.error} />
                    </TouchableOpacity>
                  )}
                  <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.textMuted} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Create Season Modal */}
      <Modal visible={showCreateSeasonModal} transparent animationType="slide">
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.fullScreenModalOverlay}
        >
          <View style={styles.fullScreenModalContainer}>
            <View style={styles.fullScreenModalHeader}>
              <Text style={styles.fullScreenModalTitle}>Create Season</Text>
              <TouchableOpacity onPress={() => { setShowCreateSeasonModal(false); resetSeasonForm(); }}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            
            <ScrollView 
              style={styles.fullScreenModalScrollView}
              contentContainerStyle={styles.fullScreenModalScrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >
              <Input label="Season Name" placeholder="e.g., Spring 2025" value={seasonName} onChangeText={setSeasonName} />
              
              {/* Scoring Type Selection */}
              <View style={styles.setsFormatContainer}>
                <Text style={styles.setsFormatLabel}>Scoring Type</Text>
                <View style={styles.setsFormatButtons}>
                  <TouchableOpacity
                    style={[
                      styles.setsFormatButton,
                      scoringType === 'set_based' && styles.setsFormatButtonActive
                    ]}
                    onPress={() => setScoringType('set_based')}
                  >
                    <MaterialCommunityIcons 
                      name="tennis" 
                      size={24} 
                      color={scoringType === 'set_based' ? COLORS.white : COLORS.textSecondary} 
                    />
                    <Text style={[
                      styles.setsFormatButtonText,
                      scoringType === 'set_based' && styles.setsFormatButtonTextActive
                    ]}>Games & Sets</Text>
                    <Text style={[
                      styles.scoringTypeSubtext,
                      scoringType === 'set_based' && styles.scoringTypeSubtextActive
                    ]}>Tennis, Pickleball, Volleyball</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.setsFormatButton,
                      scoringType === 'head_to_head' && styles.setsFormatButtonActive
                    ]}
                    onPress={() => setScoringType('head_to_head')}
                  >
                    <MaterialCommunityIcons 
                      name="basketball" 
                      size={24} 
                      color={scoringType === 'head_to_head' ? COLORS.white : COLORS.textSecondary} 
                    />
                    <Text style={[
                      styles.setsFormatButtonText,
                      scoringType === 'head_to_head' && styles.setsFormatButtonTextActive
                    ]}>Final Score</Text>
                    <Text style={[
                      styles.scoringTypeSubtext,
                      scoringType === 'head_to_head' && styles.scoringTypeSubtextActive
                    ]}>Basketball, Soccer, Hockey</Text>
                  </TouchableOpacity>
                </View>
              </View>
              
              <Input label="Rounds (times each team plays each other)" placeholder="1" value={roundsRobin} onChangeText={setRoundsRobin} keyboardType="number-pad" />
              
              {/* Set-based scoring options - only show when set_based is selected */}
              {scoringType === 'set_based' && (
                <>
                  <Input label="Doubles matches per game" placeholder="3" value={doublesPerMatch} onChangeText={setDoublesPerMatch} keyboardType="number-pad" />
                  <Input label="Singles matches per game" placeholder="2" value={singlesPerMatch} onChangeText={setSinglesPerMatch} keyboardType="number-pad" />
                  <Input label="Points to win" placeholder="11" value={pointsToWin} onChangeText={setPointsToWin} keyboardType="number-pad" />
                  
                  {/* Sets Format Toggle */}
                  <View style={styles.setsFormatContainer}>
                    <Text style={styles.setsFormatLabel}>Match Format</Text>
                    <View style={styles.setsFormatButtons}>
                      <TouchableOpacity
                        style={[
                          styles.setsFormatButton,
                          setsToWin === '1' && styles.setsFormatButtonActive
                        ]}
                        onPress={() => setSetsToWin('1')}
                      >
                        <MaterialCommunityIcons 
                          name="numeric-1-circle" 
                          size={24} 
                          color={setsToWin === '1' ? COLORS.white : COLORS.textSecondary} 
                        />
                        <Text style={[
                          styles.setsFormatButtonText,
                          setsToWin === '1' && styles.setsFormatButtonTextActive
                        ]}>Single Set</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.setsFormatButton,
                          setsToWin === '2' && styles.setsFormatButtonActive
                        ]}
                        onPress={() => setSetsToWin('2')}
                      >
                        <MaterialCommunityIcons 
                          name="numeric-3-circle" 
                          size={24} 
                          color={setsToWin === '2' ? COLORS.white : COLORS.textSecondary} 
                        />
                        <Text style={[
                          styles.setsFormatButtonText,
                          setsToWin === '2' && styles.setsFormatButtonTextActive
                        ]}>Best of 3</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </>
              )}
            </ScrollView>
            
            <View style={styles.fullScreenModalFooter}>
              <Button title="Cancel" onPress={() => { setShowCreateSeasonModal(false); resetSeasonForm(); }} variant="secondary" style={{ flex: 1, marginRight: 8 }} />
              <Button title="Create" onPress={handleCreateSeason} loading={loading} style={{ flex: 1, marginLeft: 8 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Schedule Match Modal */}
      <Modal visible={showScheduleModal} transparent animationType="slide">
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.fullScreenModalOverlay}
        >
          <View style={styles.fullScreenModalContainer}>
            <View style={styles.fullScreenModalHeader}>
              <Text style={styles.fullScreenModalTitle}>Schedule Match</Text>
              <TouchableOpacity onPress={() => { setShowScheduleModal(false); resetScheduleForm(); }}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            
            {selectedMatch && (
              <Text style={styles.scheduleMatchTeams}>
                {selectedMatch.home_team_name} vs {selectedMatch.away_team_name}
              </Text>
            )}
            
            <ScrollView 
              style={styles.fullScreenModalScrollView}
              contentContainerStyle={styles.fullScreenModalScrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >
              {/* Date Picker */}
              <Text style={styles.scheduleInputLabel}>Date</Text>
              <TouchableOpacity
                style={styles.schedulePickerButton}
                onPress={() => setShowMatchDatePicker(true)}
              >
                <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
                <Text style={styles.schedulePickerButtonText}>
                  {scheduleDate ? getFormattedDate(scheduleDate) : 'Select Date'}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              
              {/* Time Picker */}
              <Text style={styles.scheduleInputLabel}>Time</Text>
              <TouchableOpacity
                style={styles.schedulePickerButton}
                onPress={() => setShowMatchTimePicker(true)}
              >
                <MaterialCommunityIcons name="clock" size={20} color={COLORS.accent} />
                <Text style={styles.schedulePickerButtonText}>
                  {scheduleTime || 'Select Time'}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              
              {/* Saved Venues Quick Select */}
              {savedVenues.length > 0 && (
                <View style={styles.savedVenuesSection}>
                  <Text style={styles.savedVenuesLabel}>Quick Select Saved Venue</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {savedVenues.map((venue) => (
                      <TouchableOpacity
                        key={venue.venue_id}
                        style={[
                          styles.savedVenueChip,
                          scheduleLocationName === venue.name && styles.savedVenueChipActive
                        ]}
                        onPress={() => {
                          setScheduleLocationName(venue.name);
                          setScheduleLocationAddress(venue.address || '');
                        }}
                      >
                        <MaterialCommunityIcons 
                          name="map-marker" 
                          size={16} 
                          color={scheduleLocationName === venue.name ? COLORS.white : COLORS.accent} 
                        />
                        <Text style={[
                          styles.savedVenueChipText,
                          scheduleLocationName === venue.name && styles.savedVenueChipTextActive
                        ]}>
                          {venue.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
              
              <Input 
                label="Venue Name" 
                placeholder="e.g., Central Park Courts" 
                value={scheduleLocationName} 
                onChangeText={setScheduleLocationName} 
                leftIcon={<MaterialCommunityIcons name="store" size={20} color={COLORS.textMuted} />}
              />
              
              <Input 
                label="Address (for Maps)" 
                placeholder="e.g., 123 Main St, City, State" 
                value={scheduleLocationAddress} 
                onChangeText={(text) => {
                  setScheduleLocationAddress(text);
                  if (!scheduleLocation) setScheduleLocation(text);
                }} 
                leftIcon={<MaterialCommunityIcons name="map-marker" size={20} color={COLORS.textMuted} />}
              />
              
              <Input 
                label="Additional Notes" 
                placeholder="e.g., Courts 5-8" 
                value={scheduleLocation} 
                onChangeText={setScheduleLocation} 
                leftIcon={<MaterialCommunityIcons name="information" size={20} color={COLORS.textMuted} />}
              />
            </ScrollView>
            
            <View style={styles.fullScreenModalFooter}>
              <Button title="Cancel" onPress={() => { setShowScheduleModal(false); resetScheduleForm(); }} variant="secondary" style={{ flex: 1, marginRight: 8 }} />
              <Button title="Save" onPress={handleScheduleMatch} loading={loading} style={{ flex: 1, marginLeft: 8 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Match Date Picker Modal */}
      <Modal visible={showMatchDatePicker} transparent animationType="fade">
        <View style={styles.pickerModalOverlay}>
          <View style={styles.pickerModalContainer}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>Select Date</Text>
              <TouchableOpacity onPress={() => setShowMatchDatePicker(false)}>
                <Text style={styles.pickerModalDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.pickerScrollView}>
              {DATE_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.pickerOption,
                    scheduleDate === option.value && styles.pickerOptionSelected,
                  ]}
                  onPress={() => {
                    setScheduleDate(option.value);
                    setShowMatchDatePicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerOptionText,
                    scheduleDate === option.value && styles.pickerOptionTextSelected,
                  ]}>{option.label}</Text>
                  {scheduleDate === option.value && (
                    <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Match Time Picker Modal */}
      <Modal visible={showMatchTimePicker} transparent animationType="fade">
        <View style={styles.pickerModalOverlay}>
          <View style={styles.pickerModalContainer}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>Select Time</Text>
              <TouchableOpacity onPress={() => setShowMatchTimePicker(false)}>
                <Text style={styles.pickerModalDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.pickerScrollView}>
              {TIME_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.pickerOption,
                    scheduleTime === option.value && styles.pickerOptionSelected,
                  ]}
                  onPress={() => {
                    setScheduleTime(option.value);
                    setShowMatchTimePicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerOptionText,
                    scheduleTime === option.value && styles.pickerOptionTextSelected,
                  ]}>{option.label}</Text>
                  {scheduleTime === option.value && (
                    <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Reschedule Match Modal */}
      <Modal visible={showRescheduleModal} transparent animationType="slide">
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.fullScreenModalOverlay}
        >
          <View style={styles.fullScreenModalContainer}>
            <View style={styles.fullScreenModalHeader}>
              <Text style={styles.fullScreenModalTitle}>Reschedule Match</Text>
              <TouchableOpacity onPress={() => { 
                setShowRescheduleModal(false); 
                setRescheduleDate('');
                setRescheduleTime('');
                setRescheduleReason('');
              }}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            
            {selectedMatch && (
              <Text style={styles.scheduleMatchTeams}>
                {selectedMatch.home_team_name} vs {selectedMatch.away_team_name}
              </Text>
            )}
            
            <ScrollView 
              style={styles.fullScreenModalScrollView}
              contentContainerStyle={styles.fullScreenModalScrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.rescheduleWarning}>
                ⚠️ Rescheduling will reset all player availabilities and assignments. All players will be notified to update their availability.
              </Text>
              
              {/* New Date Picker */}
              <Text style={styles.scheduleInputLabel}>New Date</Text>
              <TouchableOpacity
                style={styles.schedulePickerButton}
                onPress={() => setShowRescheduleDatePicker(true)}
              >
                <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
                <Text style={styles.schedulePickerButtonText}>
                  {rescheduleDate ? getFormattedDate(rescheduleDate) : 'Select Date'}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              
              {/* New Time Picker */}
              <Text style={styles.scheduleInputLabel}>New Time</Text>
              <TouchableOpacity
                style={styles.schedulePickerButton}
                onPress={() => setShowRescheduleTimePicker(true)}
              >
                <MaterialCommunityIcons name="clock" size={20} color={COLORS.accent} />
                <Text style={styles.schedulePickerButtonText}>
                  {rescheduleTime || 'Select Time'}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              
              <Input 
                label="Reason (Optional)" 
                placeholder="e.g., Weather conditions, venue unavailable" 
                value={rescheduleReason} 
                onChangeText={setRescheduleReason}
                multiline
                leftIcon={<MaterialCommunityIcons name="information" size={20} color={COLORS.textMuted} />}
              />
            </ScrollView>
            
            <View style={styles.fullScreenModalFooter}>
              <Button 
                title="Cancel" 
                onPress={() => { 
                  setShowRescheduleModal(false); 
                  setRescheduleDate('');
                  setRescheduleTime('');
                  setRescheduleReason('');
                }} 
                variant="secondary" 
                style={{ flex: 1, marginRight: 8 }} 
              />
              <Button 
                title="Reschedule" 
                onPress={handleRescheduleMatch} 
                loading={loading} 
                style={{ flex: 1, marginLeft: 8 }} 
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Reschedule Date Picker Modal */}
      <Modal visible={showRescheduleDatePicker} transparent animationType="fade">
        <View style={styles.pickerModalOverlay}>
          <View style={styles.pickerModalContainer}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>Select New Date</Text>
              <TouchableOpacity onPress={() => setShowRescheduleDatePicker(false)}>
                <Text style={styles.pickerModalDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.pickerScrollView}>
              {DATE_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.pickerOption,
                    rescheduleDate === option.value && styles.pickerOptionSelected,
                  ]}
                  onPress={() => {
                    setRescheduleDate(option.value);
                    setShowRescheduleDatePicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerOptionText,
                    rescheduleDate === option.value && styles.pickerOptionTextSelected,
                  ]}>{option.label}</Text>
                  {rescheduleDate === option.value && (
                    <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Reschedule Time Picker Modal */}
      <Modal visible={showRescheduleTimePicker} transparent animationType="fade">
        <View style={styles.pickerModalOverlay}>
          <View style={styles.pickerModalContainer}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>Select New Time</Text>
              <TouchableOpacity onPress={() => setShowRescheduleTimePicker(false)}>
                <Text style={styles.pickerModalDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.pickerScrollView}>
              {TIME_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.pickerOption,
                    rescheduleTime === option.value && styles.pickerOptionSelected,
                  ]}
                  onPress={() => {
                    setRescheduleTime(option.value);
                    setShowRescheduleTimePicker(false);
                  }}
                >
                  <Text style={[
                    styles.pickerOptionText,
                    rescheduleTime === option.value && styles.pickerOptionTextSelected,
                  ]}>{option.label}</Text>
                  {rescheduleTime === option.value && (
                    <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Assign Players Modal */}
      <Modal visible={showAssignModal} transparent animationType="slide">
        <View style={styles.assignModalContainer}>
          <View style={styles.assignModalHeader}>
            <Text style={styles.assignModalTitle}>Manage Players</Text>
            <TouchableOpacity onPress={() => setShowAssignModal(false)}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          {selectedMatch && (
            <ScrollView style={styles.assignModalContent}>
              {/* Currently Assigned */}
              <Text style={styles.assignSectionTitle}>Assigned Players</Text>
              {((selectedTeam?.team_id === selectedMatch.home_team_id 
                ? selectedMatch.home_assignments 
                : selectedMatch.away_assignments) || []).length > 0 ? (
                ((selectedTeam?.team_id === selectedMatch.home_team_id 
                  ? selectedMatch.home_assignments 
                  : selectedMatch.away_assignments) || []).map((assignment) => (
                  <View key={assignment.user_id} style={styles.assignedPlayerRow}>
                    <View style={styles.assignedPlayerInfo}>
                      <MaterialCommunityIcons 
                        name={assignment.confirmed ? "check-circle" : "clock-outline"} 
                        size={20} 
                        color={assignment.confirmed ? COLORS.success : COLORS.warning} 
                      />
                      <Text style={styles.assignedPlayerName}>{assignment.name}</Text>
                    </View>
                    <Text style={[
                      styles.assignedPlayerStatus,
                      { color: assignment.confirmed ? COLORS.success : COLORS.warning }
                    ]}>
                      {assignment.confirmed ? 'Confirmed' : 'Pending'}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.noPlayersText}>No players assigned yet</Text>
              )}
              
              {/* Available to Assign */}
              <Text style={[styles.assignSectionTitle, { marginTop: 24 }]}>Available Players</Text>
              {getAvailablePlayers(selectedMatch).length > 0 ? (
                getAvailablePlayers(selectedMatch).map((player: any) => (
                  <TouchableOpacity
                    key={player.user_id}
                    style={styles.availablePlayerRow}
                    onPress={() => handleAssignPlayer(player.user_id)}
                  >
                    <View style={styles.availablePlayerInfo}>
                      <MaterialCommunityIcons name="account" size={20} color={COLORS.textSecondary} />
                      <Text style={styles.availablePlayerName}>{player.name}</Text>
                    </View>
                    <MaterialCommunityIcons name="plus-circle" size={24} color={COLORS.accent} />
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={styles.noPlayersText}>No available players to assign</Text>
              )}
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* Match Score Input Modal */}
      <Modal visible={showMatchScoreModal} transparent animationType="slide">
        <View style={styles.scoreModalContainer}>
          <View style={styles.scoreModalHeader}>
            <Text style={styles.scoreModalTitle}>Enter Match Score</Text>
            <TouchableOpacity onPress={() => { setShowMatchScoreModal(false); setGames([]); setHeadToHeadScore({ home: 0, away: 0 }); }}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          {selectedMatch && (
            <ScrollView style={styles.scoreModalContent}>
              <View style={styles.scoreMatchHeader}>
                <Text style={styles.scoreTeamName}>{selectedMatch.home_team_name}</Text>
                <Text style={styles.scoreVs}>vs</Text>
                <Text style={styles.scoreTeamName}>{selectedMatch.away_team_name}</Text>
              </View>
              
              {/* Head-to-Head Scoring UI */}
              {activeSeason?.scoring_type === 'head_to_head' ? (
                <>
                  <Text style={styles.headToHeadLabel}>Enter Final Score</Text>
                  <View style={styles.headToHeadContainer}>
                    <View style={styles.headToHeadTeam}>
                      <Text style={styles.headToHeadTeamName}>{selectedMatch.home_team_name}</Text>
                      <View style={styles.headToHeadScoreRow}>
                        <TouchableOpacity 
                          style={styles.headToHeadBtn}
                          onPress={() => setHeadToHeadScore(prev => ({ ...prev, home: Math.max(0, prev.home - 1) }))}
                        >
                          <MaterialCommunityIcons name="minus" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                        <TextInput
                          style={styles.headToHeadInput}
                          value={headToHeadScore.home.toString()}
                          onChangeText={(text) => {
                            const num = parseInt(text) || 0;
                            setHeadToHeadScore(prev => ({ ...prev, home: Math.max(0, num) }));
                          }}
                          keyboardType="number-pad"
                          textAlign="center"
                        />
                        <TouchableOpacity 
                          style={styles.headToHeadBtn}
                          onPress={() => setHeadToHeadScore(prev => ({ ...prev, home: prev.home + 1 }))}
                        >
                          <MaterialCommunityIcons name="plus" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    
                    <Text style={styles.headToHeadDash}>-</Text>
                    
                    <View style={styles.headToHeadTeam}>
                      <Text style={styles.headToHeadTeamName}>{selectedMatch.away_team_name}</Text>
                      <View style={styles.headToHeadScoreRow}>
                        <TouchableOpacity 
                          style={styles.headToHeadBtn}
                          onPress={() => setHeadToHeadScore(prev => ({ ...prev, away: Math.max(0, prev.away - 1) }))}
                        >
                          <MaterialCommunityIcons name="minus" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                        <TextInput
                          style={styles.headToHeadInput}
                          value={headToHeadScore.away.toString()}
                          onChangeText={(text) => {
                            const num = parseInt(text) || 0;
                            setHeadToHeadScore(prev => ({ ...prev, away: Math.max(0, num) }));
                          }}
                          keyboardType="number-pad"
                          textAlign="center"
                        />
                        <TouchableOpacity 
                          style={styles.headToHeadBtn}
                          onPress={() => setHeadToHeadScore(prev => ({ ...prev, away: prev.away + 1 }))}
                        >
                          <MaterialCommunityIcons name="plus" size={24} color={COLORS.text} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                  
                  {headToHeadScore.home !== headToHeadScore.away && (
                    <View style={styles.headToHeadWinner}>
                      <MaterialCommunityIcons name="trophy" size={20} color={COLORS.accent} />
                      <Text style={styles.headToHeadWinnerText}>
                        {headToHeadScore.home > headToHeadScore.away ? selectedMatch.home_team_name : selectedMatch.away_team_name} wins!
                      </Text>
                    </View>
                  )}
                </>
              ) : (
                <>
                  {/* Overall Score Preview - for set-based scoring */}
                  <View style={styles.overallScorePreview}>
                    <Text style={styles.overallScoreLabel}>Current Match Score</Text>
                    <View style={styles.overallScoreRow}>
                      <Text style={styles.overallScoreNum}>{calculateMatchScore().homeWins}</Text>
                      <Text style={styles.overallScoreDash}>-</Text>
                      <Text style={styles.overallScoreNum}>{calculateMatchScore().awayWins}</Text>
                    </View>
                  </View>
                  
                  {/* Show message if no games configured */}
                  {games.length === 0 && (
                    <View style={styles.noGamesMessage}>
                      <MaterialCommunityIcons name="alert-circle-outline" size={48} color={COLORS.warning} />
                      <Text style={styles.noGamesText}>No games configured for this season</Text>
                      <Text style={styles.noGamesSubtext}>The season was created with 0 doubles and 0 singles matches</Text>
                    </View>
                  )}
                  
                  {/* Games */}
                  {games.map((game, gameIndex) => {
                    // Calculate sets to win for this game based on active season
                    const setsNeeded = activeSeason?.sets_to_win || 1;
                    const homeWins = game.sets.filter(s => s.home_score > s.away_score && (s.home_score > 0 || s.away_score > 0)).length;
                    const awayWins = game.sets.filter(s => s.away_score > s.home_score && (s.home_score > 0 || s.away_score > 0)).length;
                    const gameDecided = homeWins >= setsNeeded || awayWins >= setsNeeded;
                    
                    return (
                      <View key={gameIndex} style={styles.gameCard}>
                        <View style={styles.gameHeader}>
                          <Text style={styles.gameTitle}>
                            {game.game_type === 'doubles' ? 'Doubles' : 'Singles'} Game {game.game_number}
                          </Text>
                          {game.winner && (
                            <View style={[styles.gameWinnerBadge, { backgroundColor: game.winner === 'home' ? COLORS.accent + '30' : COLORS.warning + '30' }]}>
                              <Text style={[styles.gameWinnerText, { color: game.winner === 'home' ? COLORS.accent : COLORS.warning }]}>
                                {game.winner === 'home' ? selectedMatch.home_team_name : selectedMatch.away_team_name} wins
                              </Text>
                            </View>
                          )}
                        </View>
                        
                        {/* Best of X info */}
                        {setsNeeded > 1 && (
                          <Text style={styles.bestOfInfo}>
                            Best of {setsNeeded * 2 - 1} sets (first to {setsNeeded})
                          </Text>
                        )}
                        
                        {/* Player Selection with Dropdowns */}
                        <View style={styles.playerSelectionRow}>
                          <View style={styles.playerSelectionSide}>
                            <Text style={styles.playerSelectionLabel}>{selectedMatch.home_team_name}</Text>
                            {[0, ...(game.game_type === 'doubles' ? [1] : [])].map((idx) => (
                              <TouchableOpacity
                                key={idx}
                                style={styles.playerDropdown}
                                onPress={() => setShowPlayerDropdown({ gameIndex, side: 'home', playerIndex: idx })}
                              >
                                <Text style={game.home_players[idx] ? styles.playerDropdownText : styles.playerDropdownPlaceholder}>
                                  {game.home_players[idx] || `Select Player ${idx + 1}`}
                                </Text>
                                <MaterialCommunityIcons name="chevron-down" size={18} color={COLORS.textMuted} />
                              </TouchableOpacity>
                            ))}
                          </View>
                          <View style={styles.playerSelectionSide}>
                            <Text style={styles.playerSelectionLabel}>{selectedMatch.away_team_name}</Text>
                            {[0, ...(game.game_type === 'doubles' ? [1] : [])].map((idx) => (
                              <TouchableOpacity
                                key={idx}
                                style={styles.playerDropdown}
                                onPress={() => setShowPlayerDropdown({ gameIndex, side: 'away', playerIndex: idx })}
                              >
                                <Text style={game.away_players[idx] ? styles.playerDropdownText : styles.playerDropdownPlaceholder}>
                                  {game.away_players[idx] || `Select Player ${idx + 1}`}
                                </Text>
                                <MaterialCommunityIcons name="chevron-down" size={18} color={COLORS.textMuted} />
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                        
                        {/* Set Scores with smart visibility */}
                        <Text style={styles.setsLabel}>Set Scores</Text>
                        {game.sets.map((set, setIndex) => {
                          // Determine if this set is needed
                          const setsPlayedBefore = game.sets.slice(0, setIndex);
                          const homeWinsBefore = setsPlayedBefore.filter(s => s.home_score > s.away_score && (s.home_score > 0 || s.away_score > 0)).length;
                          const awayWinsBefore = setsPlayedBefore.filter(s => s.away_score > s.home_score && (s.home_score > 0 || s.away_score > 0)).length;
                          const gameAlreadyDecided = homeWinsBefore >= setsNeeded || awayWinsBefore >= setsNeeded;
                          
                          if (gameAlreadyDecided) {
                            return (
                              <View key={setIndex} style={[styles.setRow, styles.setRowDisabled]}>
                                <Text style={styles.setNumber}>Set {setIndex + 1}</Text>
                                <Text style={styles.setNotNeeded}>Not needed - game already decided</Text>
                              </View>
                            );
                          }
                          
                          return (
                            <View key={setIndex} style={styles.setRow}>
                              <Text style={styles.setNumber}>Set {setIndex + 1}</Text>
                              <View style={styles.setScoreInputs}>
                                <TouchableOpacity
                                  style={[styles.scoreDropdown, set.home_score > set.away_score && styles.scoreDropdownWinner]}
                                  onPress={() => setShowScoreDropdown({ gameIndex, setIndex, side: 'home' })}
                                >
                                  <Text style={styles.scoreDropdownText}>{set.home_score}</Text>
                                  <MaterialCommunityIcons name="chevron-down" size={14} color={COLORS.textMuted} />
                                </TouchableOpacity>
                                <Text style={styles.setScoreDash}>-</Text>
                                <TouchableOpacity
                                  style={[styles.scoreDropdown, set.away_score > set.home_score && styles.scoreDropdownWinner]}
                                  onPress={() => setShowScoreDropdown({ gameIndex, setIndex, side: 'away' })}
                                >
                                  <Text style={styles.scoreDropdownText}>{set.away_score}</Text>
                                  <MaterialCommunityIcons name="chevron-down" size={14} color={COLORS.textMuted} />
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    );
                  })}
                </>
              )}
              
              {/* Submit Button */}
              <TouchableOpacity
                style={styles.submitScoreButton}
                onPress={handleSubmitScore}
                disabled={loading}
              >
                <Text style={styles.submitScoreText}>
                  {loading ? 'Submitting...' : 'Submit Score for Confirmation'}
                </Text>
              </TouchableOpacity>
              
              <View style={{ height: 40 }} />
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* Player Selection Dropdown Modal */}
      <Modal visible={showPlayerDropdown !== null} transparent animationType="fade">
        <TouchableOpacity 
          style={styles.dropdownOverlay}
          activeOpacity={1}
          onPress={() => setShowPlayerDropdown(null)}
        >
          <View style={styles.dropdownContainer}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>
                Select {showPlayerDropdown?.side === 'home' ? 'Home' : 'Away'} Player
              </Text>
              <TouchableOpacity onPress={() => setShowPlayerDropdown(null)}>
                <MaterialCommunityIcons name="close" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.dropdownList}>
              {showPlayerDropdown && (
                (showPlayerDropdown.side === 'home' ? homeTeamRoster : awayTeamRoster).map((member) => (
                  <TouchableOpacity
                    key={member.user_id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      if (showPlayerDropdown) {
                        updateGamePlayer(showPlayerDropdown.gameIndex, showPlayerDropdown.side, showPlayerDropdown.playerIndex, member.name);
                        setShowPlayerDropdown(null);
                      }
                    }}
                  >
                    <Text style={styles.dropdownItemText}>{member.name}</Text>
                    {member.dupr_rating && (
                      <Text style={styles.dropdownItemDupr}>Skill: {member.dupr_rating}</Text>
                    )}
                  </TouchableOpacity>
                ))
              )}
              {showPlayerDropdown && (showPlayerDropdown.side === 'home' ? homeTeamRoster : awayTeamRoster).length === 0 && (
                <View style={styles.dropdownEmpty}>
                  <Text style={styles.dropdownEmptyText}>No players found</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Score Selection Dropdown Modal */}
      <Modal visible={showScoreDropdown !== null} transparent animationType="fade">
        <TouchableOpacity 
          style={styles.dropdownOverlay}
          activeOpacity={1}
          onPress={() => setShowScoreDropdown(null)}
        >
          <View style={[styles.dropdownContainer, styles.scoreDropdownContainer]}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownTitle}>Select Score</Text>
              <TouchableOpacity onPress={() => setShowScoreDropdown(null)}>
                <MaterialCommunityIcons name="close" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.dropdownList}>
              {Array.from({ length: 31 }, (_, i) => i).map((score) => (
                <TouchableOpacity
                  key={score}
                  style={styles.dropdownItem}
                  onPress={() => {
                    if (showScoreDropdown) {
                      updateSetScore(showScoreDropdown.gameIndex, showScoreDropdown.setIndex, showScoreDropdown.side, score);
                      setShowScoreDropdown(null);
                    }
                  }}
                >
                  <Text style={styles.dropdownItemText}>{score}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Season Matches Management Modal (for League Manager) */}
      <Modal visible={showSeasonMatches} transparent animationType="slide">
        <View style={styles.seasonMatchesContainer}>
          <View style={styles.seasonMatchesHeader}>
            <Text style={styles.seasonMatchesTitle}>Manage Season Matches</Text>
            <TouchableOpacity onPress={() => setShowSeasonMatches(false)}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          <ScrollView style={styles.seasonMatchesList}>
            {matches.map((match) => (
              <View key={match.match_id} style={styles.seasonMatchItem}>
                <View style={styles.seasonMatchTeams}>
                  <Text style={styles.seasonMatchTeamName}>{match.home_team_name}</Text>
                  <Text style={styles.seasonMatchVs}>vs</Text>
                  <Text style={styles.seasonMatchTeamName}>{match.away_team_name}</Text>
                </View>
                
                <View style={styles.seasonMatchDetails}>
                  {match.date ? (
                    <View style={styles.seasonMatchDateRow}>
                      <MaterialCommunityIcons name="calendar" size={16} color={COLORS.textSecondary} />
                      <Text style={styles.seasonMatchDateText}>{match.date} {match.time}</Text>
                      {match.location && (
                        <>
                          <MaterialCommunityIcons name="map-marker" size={16} color={COLORS.textSecondary} />
                          <Text style={styles.seasonMatchDateText}>{match.location}</Text>
                        </>
                      )}
                    </View>
                  ) : (
                    <Text style={styles.seasonMatchUnscheduled}>Not scheduled</Text>
                  )}
                </View>
                
                <View style={styles.seasonMatchActions}>
                  <TouchableOpacity
                    style={styles.seasonMatchActionBtn}
                    onPress={() => {
                      setSelectedMatch(match);
                      setScheduleDate(match.date || '');
                      setScheduleTime(match.time || '');
                      setScheduleLocation(match.location || '');
                      setShowSeasonMatches(false);
                      setShowScheduleModal(true);
                    }}
                  >
                    <MaterialCommunityIcons name="calendar-edit" size={18} color={COLORS.accent} />
                    <Text style={styles.seasonMatchActionText}>Schedule</Text>
                  </TouchableOpacity>
                </View>
                
                <View style={[
                  styles.seasonMatchStatusBadge,
                  match.status === 'confirmed' && styles.seasonMatchStatusConfirmed,
                  match.status === 'completed' && styles.seasonMatchStatusCompleted,
                ]}>
                  <Text style={styles.seasonMatchStatusText}>
                    {match.status?.charAt(0)?.toUpperCase() + (match.status?.slice(1) || '') || 'Unknown'}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* Team Roster Modal */}
      <Modal visible={showTeamRosterModal} transparent animationType="slide">
        <View style={styles.rosterModalContainer}>
          <View style={styles.rosterModalHeader}>
            <Text style={styles.rosterModalTitle}>{viewingTeamRoster?.name || 'Team'} Roster</Text>
            <TouchableOpacity onPress={() => { setShowTeamRosterModal(false); setViewingTeamRoster(null); }}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          <ScrollView style={styles.rosterModalContent}>
            {viewingTeamRoster?.members.map((member: any) => (
              <View key={member.user_id} style={styles.rosterMemberRow}>
                {member.picture ? (
                  <Image 
                    source={{ uri: member.picture }} 
                    style={styles.rosterMemberAvatar}
                  />
                ) : (
                  <View style={styles.rosterMemberAvatarPlaceholder}>
                    <MaterialCommunityIcons name="account" size={24} color={COLORS.textSecondary} />
                  </View>
                )}
                <View style={styles.rosterMemberInfo}>
                  <View style={styles.rosterMemberNameRow}>
                    <Text style={styles.rosterMemberName}>{member.name}</Text>
                    {member.dupr_rating && (
                      <View style={styles.rosterDuprBadge}>
                        <MaterialCommunityIcons name="star" size={12} color={COLORS.warning} />
                        <Text style={styles.rosterDuprText}>{member.dupr_rating.toFixed(2)}</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.rosterMemberBadges}>
                    <View style={styles.rosterRoleBadge}>
                      <Text style={styles.rosterRoleText}>{member.role}</Text>
                    </View>
                    {member.is_admin && (
                      <View style={styles.rosterAdminBadge}>
                        <MaterialCommunityIcons name="shield-star" size={12} color={COLORS.accent} />
                        <Text style={styles.rosterAdminText}>Admin</Text>
                      </View>
                    )}
                  </View>
                  {member.phone && (
                    <View style={styles.rosterPhoneRow}>
                      <MaterialCommunityIcons name="phone" size={14} color={COLORS.textMuted} />
                      <Text style={styles.rosterPhoneText}>{member.phone}</Text>
                    </View>
                  )}
                </View>
              </View>
            ))}
            
            {(!viewingTeamRoster?.members || viewingTeamRoster.members.length === 0) && (
              <View style={styles.rosterEmptyState}>
                <MaterialCommunityIcons name="account-group-outline" size={48} color={COLORS.textMuted} />
                <Text style={styles.rosterEmptyText}>No members found</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Team Match History Modal */}
      <Modal visible={showTeamHistoryModal} transparent animationType="slide">
        <View style={styles.rosterModalContainer}>
          <View style={styles.rosterModalHeader}>
            <Text style={styles.rosterModalTitle}>{historyTeamName} Match History</Text>
            <TouchableOpacity onPress={() => { setShowTeamHistoryModal(false); setTeamMatchHistory([]); setHistoryTeamName(''); }}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          {loadingHistory ? (
            <View style={styles.historyLoadingContainer}>
              <MaterialCommunityIcons name="loading" size={32} color={COLORS.accent} />
              <Text style={styles.historyLoadingText}>Loading match history...</Text>
            </View>
          ) : (
            <ScrollView style={styles.rosterModalContent}>
              {teamMatchHistory.length > 0 ? (
                teamMatchHistory.map((history) => (
                  <View key={history.match_id} style={styles.historyMatchRow}>
                    <View style={styles.historyMatchInfo}>
                      <View style={styles.historyMatchHeader}>
                        <View style={[
                          styles.historyResultBadge,
                          history.result === 'W' && styles.historyResultWin,
                          history.result === 'L' && styles.historyResultLoss,
                          history.result === 'T' && styles.historyResultTie,
                        ]}>
                          <Text style={styles.historyResultText}>{history.result}</Text>
                        </View>
                        <Text style={styles.historyOpponentName}>vs {history.opponent_name}</Text>
                      </View>
                      <View style={styles.historyScoreRow}>
                        <MaterialCommunityIcons name="scoreboard" size={16} color={COLORS.accent} />
                        <Text style={styles.historyScoreText}>
                          {history.team_score} - {history.opponent_score}
                        </Text>
                      </View>
                      {history.date && (
                        <View style={styles.historyDateRow}>
                          <MaterialCommunityIcons name="calendar" size={14} color={COLORS.textMuted} />
                          <Text style={styles.historyDateText}>
                            {history.date}{history.time ? ` at ${history.time}` : ''}
                          </Text>
                        </View>
                      )}
                      {history.location_name && (
                        <View style={styles.historyLocationRow}>
                          <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.textMuted} />
                          <Text style={styles.historyLocationText}>{history.location_name}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.rosterEmptyState}>
                  <MaterialCommunityIcons name="trophy-outline" size={48} color={COLORS.textMuted} />
                  <Text style={styles.rosterEmptyText}>No completed matches yet</Text>
                  <Text style={styles.historyEmptySubtext}>Match history will appear here after matches are completed and scores are confirmed.</Text>
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* League Join Requests Modal */}
      <Modal visible={showLeagueJoinRequestsModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.joinRequestsModalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Pending Join Requests</Text>
              <TouchableOpacity onPress={() => setShowLeagueJoinRequestsModal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            
            {leagueJoinRequests.length > 0 ? (
              <ScrollView style={styles.joinRequestsList}>
                {leagueJoinRequests.map((request) => (
                  <View key={request.request_id} style={styles.joinRequestCard}>
                    <View style={styles.joinRequestInfo}>
                      <MaterialCommunityIcons name="account-group" size={32} color={COLORS.accent} />
                      <View style={styles.joinRequestTextContainer}>
                        <Text style={styles.joinRequestTeamName}>{request.team_name}</Text>
                        <Text style={styles.joinRequestDate}>
                          Requested {new Date(request.created_at).toLocaleDateString()}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.joinRequestActions}>
                      <TouchableOpacity 
                        style={styles.joinRequestApproveButton}
                        onPress={() => handleRespondToLeagueJoinRequest(request.request_id, 'approve')}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="check" size={20} color={COLORS.white} />
                        <Text style={styles.joinRequestButtonText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={styles.joinRequestDenyButton}
                        onPress={() => handleRespondToLeagueJoinRequest(request.request_id, 'deny')}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="close" size={20} color={COLORS.white} />
                        <Text style={styles.joinRequestButtonText}>Deny</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <View style={styles.noJoinRequestsContainer}>
                <MaterialCommunityIcons name="account-check" size={64} color={COLORS.textMuted} />
                <Text style={styles.noJoinRequestsText}>No pending requests</Text>
                <Text style={styles.noJoinRequestsSubtext}>
                  Share your league invite code to let other teams join
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Archive Season Confirm Modal */}
      <Modal visible={showArchiveConfirm} transparent animationType="fade">
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalContent}>
            <MaterialCommunityIcons name="archive" size={48} color={COLORS.warning} />
            <Text style={styles.confirmModalTitle}>Archive Season?</Text>
            <Text style={styles.confirmModalText}>
              This will end "{activeSeason?.name}" and preserve its history. You can then create a new season.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity 
                style={styles.confirmCancelButton} 
                onPress={() => setShowArchiveConfirm(false)}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.confirmArchiveButton} 
                onPress={confirmArchiveSeason}
                disabled={loading}
              >
                <Text style={styles.confirmArchiveText}>{loading ? 'Archiving...' : 'Archive'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Season Confirm Modal */}
      <Modal visible={showDeleteConfirm} transparent animationType="fade">
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalContent}>
            <MaterialCommunityIcons name="delete-alert" size={48} color={COLORS.error} />
            <Text style={styles.confirmModalTitle}>Delete Season?</Text>
            <Text style={styles.confirmModalText}>
              Are you sure you want to permanently delete "{activeSeason?.name}"? This action cannot be undone.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity 
                style={styles.confirmCancelButton} 
                onPress={() => setShowDeleteConfirm(false)}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.confirmDeleteButton} 
                onPress={confirmDeleteSeason}
                disabled={loading}
              >
                <Text style={styles.confirmDeleteText}>{loading ? 'Deleting...' : 'Delete'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* League Invite Modal */}
      <Modal visible={showLeagueInviteModal} transparent animationType="fade">
        <View style={styles.confirmModalOverlay}>
          <View style={styles.leagueInviteModalContent}>
            <View style={styles.leagueInviteHeader}>
              <MaterialCommunityIcons name="trophy" size={48} color={COLORS.accent} />
              <Text style={styles.leagueInviteTitle}>Invite Team to League</Text>
              <Text style={styles.leagueInviteSubtitle}>
                Share this code with team admins to invite their teams to {selectedLeague?.name}
              </Text>
            </View>
            
            <TouchableOpacity 
              style={styles.leagueInviteCodeContainer}
              onPress={() => copyToClipboard(selectedLeague?.invite_code || '', 'League invite code')}
            >
              <Text style={styles.leagueInviteCodeLabel}>Invite Code (tap to copy)</Text>
              <View style={styles.leagueInviteCodeRow}>
                <Text style={styles.leagueInviteCode}>{selectedLeague?.invite_code}</Text>
                <MaterialCommunityIcons name="content-copy" size={24} color={COLORS.accent} />
              </View>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.leagueInviteCloseButton}
              onPress={() => setShowLeagueInviteModal(false)}
            >
              <Text style={styles.leagueInviteCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollView: { flex: 1 },
  leagueHeader: { padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  leagueHeaderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  leagueName: { fontSize: 24, fontWeight: 'bold', color: COLORS.text },
  leagueTeams: { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  withdrawButton: { padding: 10, backgroundColor: COLORS.surface, borderRadius: 10 },
  inviteCodeContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 12, backgroundColor: COLORS.surface, padding: 12, borderRadius: 8, gap: 8 },
  inviteCodeLabel: { fontSize: 14, color: COLORS.textSecondary },
  inviteCode: { fontSize: 16, fontWeight: 'bold', color: COLORS.accent, letterSpacing: 2, flex: 1 },
  deleteSeasonButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: COLORS.error + '20', borderRadius: 6 },
  deleteSeasonButtonText: { fontSize: 11, fontWeight: '600', color: COLORS.error },
  needMoreTeamsCard: { margin: 20, padding: 24, backgroundColor: COLORS.warning + '15', borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: COLORS.warning + '30' },
  needMoreTeamsText: { fontSize: 14, color: COLORS.warning, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  needMoreTeamsSubtext: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', marginTop: 4 },
  seasonCard: { margin: 20, backgroundColor: COLORS.surface, borderRadius: 12, padding: 16 },
  seasonHeader: { flexDirection: 'column', gap: 10 },
  seasonName: { fontSize: 18, fontWeight: '600', color: COLORS.text },
  seasonHeaderActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  seasonActionButtons: { flexDirection: 'row', gap: 6 },
  seasonBadge: { backgroundColor: COLORS.success + '30', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12 },
  seasonBadgeText: { fontSize: 12, color: COLORS.success, fontWeight: '600' },
  seasonInfo: { fontSize: 14, color: COLORS.textSecondary, marginTop: 8 },
  seasonMatchCount: { fontSize: 12, color: COLORS.textMuted, marginTop: 8 },
  createSeasonButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', margin: 20, padding: 16, backgroundColor: COLORS.surface, borderRadius: 12, borderWidth: 1, borderColor: COLORS.accent, borderStyle: 'dashed', gap: 8 },
  createSeasonText: { fontSize: 16, color: COLORS.accent, fontWeight: '500' },
  noSeasonCard: { margin: 20, padding: 24, backgroundColor: COLORS.surface, borderRadius: 12, alignItems: 'center' },
  noSeasonText: { fontSize: 16, color: COLORS.textMuted },
  tabs: { flexDirection: 'row', marginHorizontal: 20, backgroundColor: COLORS.surface, borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: COLORS.accent },
  tabText: { fontSize: 14, fontWeight: '500', color: COLORS.textSecondary },
  tabTextActive: { color: COLORS.white },
  standingsContainer: { margin: 20, backgroundColor: COLORS.surface, borderRadius: 12, overflow: 'hidden' },
  standingsHeader: { flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 16, backgroundColor: COLORS.primaryLight },
  standingsHeaderRank: { width: 30, fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  standingsHeaderTeam: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  standingsHeaderStat: { width: 40, fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, textAlign: 'center' },
  standingRow: { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border, alignItems: 'center' },
  standingRowHighlight: { backgroundColor: COLORS.accentGlow },
  standingRank: { width: 30, fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  standingRankFirst: { color: COLORS.warning },
  standingTeam: { flex: 1, fontSize: 14, color: COLORS.text },
  standingTeamHighlight: { color: COLORS.accent, fontWeight: '600' },
  standingWins: { width: 40, fontSize: 14, color: COLORS.success, textAlign: 'center' },
  standingLosses: { width: 40, fontSize: 14, color: COLORS.error, textAlign: 'center' },
  standingPoints: { width: 40, fontSize: 14, color: COLORS.text, textAlign: 'center' },
  standingsHint: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 12, fontStyle: 'italic' },
  
  // Team Match History styles
  historyLoadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  historyLoadingText: { fontSize: 14, color: COLORS.textMuted, marginTop: 12 },
  historyMatchRow: { backgroundColor: COLORS.surfaceLight, borderRadius: 12, padding: 16, marginBottom: 12, borderLeftWidth: 4, borderLeftColor: COLORS.accent },
  historyMatchInfo: { gap: 8 },
  historyMatchHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  historyResultBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.textMuted },
  historyResultWin: { backgroundColor: COLORS.success },
  historyResultLoss: { backgroundColor: COLORS.error },
  historyResultTie: { backgroundColor: COLORS.warning },
  historyResultText: { fontSize: 12, fontWeight: 'bold', color: COLORS.white },
  historyOpponentName: { fontSize: 16, fontWeight: '600', color: COLORS.text, flex: 1 },
  historyScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyScoreText: { fontSize: 18, fontWeight: 'bold', color: COLORS.accent },
  historyDateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyDateText: { fontSize: 13, color: COLORS.textMuted },
  historyLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyLocationText: { fontSize: 13, color: COLORS.textMuted },
  historyEmptySubtext: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', marginTop: 8, paddingHorizontal: 20 },
  
  matchesContainer: { padding: 20 },
  matchCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, marginBottom: 12 },
  matchTeams: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  matchTeamName: { flex: 1, fontSize: 14, fontWeight: '500', color: COLORS.text },
  matchWinner: { color: COLORS.accent },
  matchScore: { paddingHorizontal: 16 },
  matchScoreText: { fontSize: 18, fontWeight: 'bold', color: COLORS.accent },
  matchVs: { fontSize: 14, color: COLORS.textMuted },
  matchInfo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  matchInfoText: { fontSize: 12, color: COLORS.textMuted },
  scheduleButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, padding: 10, backgroundColor: COLORS.accentGlow, borderRadius: 8, gap: 6 },
  scheduleButtonText: { fontSize: 14, color: COLORS.accent, fontWeight: '500' },
  availabilitySection: { marginTop: 12 },
  availabilityLabel: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8 },
  availabilityButtons: { flexDirection: 'row', gap: 8 },
  availabilityButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: COLORS.border },
  availabilityButtonActive: { borderColor: 'transparent' },
  availabilityButtonGreen: { backgroundColor: COLORS.success },
  availabilityButtonYellow: { backgroundColor: COLORS.warning },
  availabilityButtonRed: { backgroundColor: COLORS.error },
  availabilityButtonText: { fontSize: 16, color: COLORS.textSecondary },
  availabilityButtonTextActive: { color: COLORS.white, fontWeight: '600' },
  confirmAssignmentButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, padding: 12, backgroundColor: COLORS.success, borderRadius: 8, gap: 8 },
  confirmAssignmentText: { fontSize: 14, color: COLORS.white, fontWeight: '600' },
  assignedBadge: { flexDirection: 'row', alignItems: 'center', marginTop: 12, padding: 10, backgroundColor: COLORS.success + '20', borderRadius: 8, gap: 8 },
  assignedBadgeText: { fontSize: 13, color: COLORS.success, fontWeight: '500' },
  assignPlayersButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, padding: 10, backgroundColor: COLORS.primaryLight, borderRadius: 8, gap: 6 },
  assignPlayersText: { fontSize: 14, color: COLORS.accent, fontWeight: '500' },
  matchStatusBadge: { alignSelf: 'flex-start', marginTop: 12, backgroundColor: COLORS.primaryLight, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12 },
  matchStatusText: { fontSize: 12, color: COLORS.textSecondary },
  emptyMatches: { alignItems: 'center', paddingVertical: 40 },
  emptyMatchesText: { fontSize: 16, color: COLORS.textMuted, marginTop: 12 },
  emptyMatchesSubtext: { fontSize: 14, color: COLORS.textMuted, marginTop: 4 },
  teamsContainer: { padding: 20 },
  teamRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: COLORS.surface, borderRadius: 12, marginBottom: 12 },
  teamRowInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  teamRowName: { fontSize: 16, color: COLORS.text, fontWeight: '500' },
  removeTeamButton: { padding: 8, backgroundColor: COLORS.error + '20', borderRadius: 8 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyTitle: { fontSize: 24, fontWeight: 'bold', color: COLORS.text, marginTop: 16 },
  emptyText: { fontSize: 16, color: COLORS.textSecondary, textAlign: 'center', marginTop: 8 },
  emptyActions: { marginTop: 32, width: '100%', maxWidth: 280, gap: 12 },
  emptyButton: { width: '100%' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalScrollContent: { flex: 1, width: '100%' },
  modalContent: { backgroundColor: COLORS.primary, borderRadius: 20, padding: 20, width: '95%', maxWidth: 500, alignSelf: 'center', marginVertical: 40 },
  modalTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text, textAlign: 'center', marginBottom: 20 },
  modalButtons: { flexDirection: 'row', marginTop: 16 },
  // Full screen modal styles for forms with many inputs
  fullScreenModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  fullScreenModalContainer: { flex: 1, backgroundColor: COLORS.primary, marginTop: Platform.OS === 'ios' ? 50 : 30, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  fullScreenModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  fullScreenModalTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text },
  fullScreenModalScrollView: { flex: 1 },
  fullScreenModalScrollContent: { padding: 20, paddingBottom: 40 },
  fullScreenModalFooter: { flexDirection: 'row', padding: 20, paddingBottom: Platform.OS === 'ios' ? 34 : 20, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.primary },
  scheduleMatchTeams: { fontSize: 16, color: COLORS.textSecondary, textAlign: 'center', paddingVertical: 12, paddingHorizontal: 20, backgroundColor: COLORS.surface },
  assignModalContainer: { flex: 1, backgroundColor: COLORS.primary, marginTop: 60, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  assignModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  assignModalTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text },
  assignModalContent: { padding: 20 },
  assignSectionTitle: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 12, letterSpacing: 0.5 },
  assignedPlayerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: COLORS.surface, borderRadius: 10, marginBottom: 8 },
  assignedPlayerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  assignedPlayerName: { fontSize: 16, color: COLORS.text },
  assignedPlayerStatus: { fontSize: 13, fontWeight: '500' },
  availablePlayerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, backgroundColor: COLORS.surface, borderRadius: 10, marginBottom: 8 },
  availablePlayerInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  availablePlayerName: { fontSize: 16, color: COLORS.text },
  noPlayersText: { fontSize: 14, color: COLORS.textMuted, fontStyle: 'italic', padding: 12 },
  // Season click hint
  seasonClickHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border, gap: 6 },
  seasonClickHintText: { fontSize: 13, color: COLORS.accent, fontWeight: '500' },
  // Season Matches Management Modal
  seasonMatchesContainer: { flex: 1, backgroundColor: COLORS.primary, marginTop: 40, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  seasonMatchesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  seasonMatchesTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text },
  seasonMatchesList: { padding: 16 },
  seasonMatchItem: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, marginBottom: 12 },
  seasonMatchTeams: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  seasonMatchTeamName: { fontSize: 14, fontWeight: '600', color: COLORS.text, flex: 1, textAlign: 'center' },
  seasonMatchVs: { fontSize: 12, color: COLORS.textMuted },
  seasonMatchDetails: { marginTop: 12, alignItems: 'center' },
  seasonMatchDateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  seasonMatchDateText: { fontSize: 13, color: COLORS.textSecondary },
  seasonMatchUnscheduled: { fontSize: 13, color: COLORS.warning, fontStyle: 'italic' },
  seasonMatchActions: { flexDirection: 'row', justifyContent: 'center', marginTop: 12, gap: 12 },
  seasonMatchActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: COLORS.accentGlow, borderRadius: 8 },
  seasonMatchActionText: { fontSize: 13, color: COLORS.accent, fontWeight: '500' },
  seasonMatchStatusBadge: { position: 'absolute', top: 12, right: 12, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: COLORS.primaryLight, borderRadius: 8 },
  seasonMatchStatusConfirmed: { backgroundColor: COLORS.warning + '30' },
  seasonMatchStatusCompleted: { backgroundColor: COLORS.success + '30' },
  seasonMatchStatusText: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '500' },
  // Score entry buttons
  enterScoreButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, padding: 12, backgroundColor: COLORS.accent, borderRadius: 8, gap: 8 },
  enterScoreButtonDisabled: { backgroundColor: COLORS.surfaceLight },
  enterScoreText: { fontSize: 14, color: COLORS.white, fontWeight: '600' },
  enterScoreTextDisabled: { color: COLORS.textMuted },
  scoreSubmittedBadge: { flexDirection: 'row', alignItems: 'center', marginTop: 12, padding: 10, backgroundColor: COLORS.warning + '20', borderRadius: 8, gap: 8 },
  scoreSubmittedText: { fontSize: 13, color: COLORS.warning, fontWeight: '500' },
  confirmScoreButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, padding: 12, backgroundColor: COLORS.success, borderRadius: 8, gap: 8 },
  confirmScoreText: { fontSize: 14, color: COLORS.white, fontWeight: '600' },
  scoreConfirmedBadge: { flexDirection: 'row', alignItems: 'center', marginTop: 12, padding: 10, backgroundColor: COLORS.success + '20', borderRadius: 8, gap: 8 },
  scoreConfirmedText: { fontSize: 13, color: COLORS.success, fontWeight: '500' },
  // Reschedule button
  rescheduleButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8, padding: 10, backgroundColor: COLORS.warning + '20', borderRadius: 8, gap: 8 },
  rescheduleButtonText: { fontSize: 13, color: COLORS.warning, fontWeight: '600' },
  rescheduleWarning: { fontSize: 13, color: COLORS.warning, backgroundColor: COLORS.warning + '15', padding: 12, borderRadius: 8, marginBottom: 16, textAlign: 'center' },
  // Score modal
  scoreModalContainer: { flex: 1, backgroundColor: COLORS.primary, marginTop: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  scoreModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  scoreModalTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text },
  scoreModalContent: { padding: 16 },
  scoreMatchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 16 },
  scoreTeamName: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  scoreVs: { fontSize: 14, color: COLORS.textMuted },
  overallScorePreview: { alignItems: 'center', padding: 16, backgroundColor: COLORS.surface, borderRadius: 12, marginBottom: 20 },
  overallScoreLabel: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8 },
  overallScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  overallScoreNum: { fontSize: 32, fontWeight: 'bold', color: COLORS.accent },
  overallScoreDash: { fontSize: 24, color: COLORS.textMuted },
  noGamesMessage: { alignItems: 'center', padding: 32, backgroundColor: COLORS.surface, borderRadius: 12, marginBottom: 20 },
  noGamesText: { fontSize: 16, fontWeight: '600', color: COLORS.text, marginTop: 16, textAlign: 'center' },
  noGamesSubtext: { fontSize: 14, color: COLORS.textSecondary, marginTop: 8, textAlign: 'center' },
  gameCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, marginBottom: 16 },
  gameHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  gameTitle: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  gameWinnerBadge: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8 },
  gameWinnerText: { fontSize: 12, fontWeight: '500' },
  playerSelectionRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  playerSelectionSide: { flex: 1 },
  playerSelectionLabel: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8, fontWeight: '500' },
  playerInput: { backgroundColor: COLORS.primaryLight, borderRadius: 8, padding: 10, color: COLORS.text, fontSize: 14, marginBottom: 8 },
  setsLabel: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 8, marginTop: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  setNumber: { width: 50, fontSize: 14, color: COLORS.textSecondary },
  setScoreInputs: { flexDirection: 'row', alignItems: 'center', flex: 1, justifyContent: 'center', gap: 12 },
  setScoreInput: { width: 60, backgroundColor: COLORS.primaryLight, borderRadius: 8, padding: 10, color: COLORS.text, fontSize: 16, textAlign: 'center' },
  setScoreInputWinner: { backgroundColor: COLORS.accent + '30', borderColor: COLORS.accent, borderWidth: 1 },
  setScoreDash: { fontSize: 16, color: COLORS.textMuted },
  submitScoreButton: { backgroundColor: COLORS.accent, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 20 },
  submitScoreText: { fontSize: 16, fontWeight: '600', color: COLORS.white },
  // Head-to-head scoring styles
  headToHeadLabel: { fontSize: 16, fontWeight: '600', color: COLORS.text, textAlign: 'center', marginTop: 20, marginBottom: 16 },
  headToHeadContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 20 },
  headToHeadTeam: { alignItems: 'center', flex: 1 },
  headToHeadTeamName: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 12, textAlign: 'center' },
  headToHeadScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headToHeadBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  headToHeadInput: { width: 70, height: 60, backgroundColor: COLORS.surface, borderRadius: 12, fontSize: 28, fontWeight: '700', color: COLORS.text, borderWidth: 2, borderColor: COLORS.border },
  headToHeadDash: { fontSize: 32, fontWeight: '300', color: COLORS.textMuted },
  headToHeadWinner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, paddingVertical: 12, paddingHorizontal: 20, backgroundColor: COLORS.accent + '20', borderRadius: 12 },
  headToHeadWinnerText: { fontSize: 16, fontWeight: '600', color: COLORS.accent },
  // Manager names
  managerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 },
  managerText: { fontSize: 13, color: COLORS.accent },
  // Archive season button
  archiveSeasonButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: COLORS.warning + '20', borderRadius: 6 },
  archiveSeasonButtonText: { fontSize: 11, fontWeight: '600', color: COLORS.warning },
  // Team row subtext
  teamRowSubtext: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  // Sets format toggle styles
  setsFormatContainer: { marginTop: 16, marginBottom: 8 },
  setsFormatLabel: { fontSize: 14, fontWeight: '500', color: COLORS.textSecondary, marginBottom: 12 },
  setsFormatButtons: { flexDirection: 'row', gap: 12 },
  setsFormatButton: { flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, paddingHorizontal: 12, backgroundColor: COLORS.surface, borderRadius: 12, borderWidth: 2, borderColor: COLORS.border },
  setsFormatButtonActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  setsFormatButtonText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  setsFormatButtonTextActive: { color: COLORS.white },
  scoringTypeSubtext: { fontSize: 11, color: COLORS.textMuted, textAlign: 'center' },
  scoringTypeSubtextActive: { color: 'rgba(255,255,255,0.8)' },
  // Saved Venues Styles
  savedVenuesSection: { marginTop: 16, marginBottom: 8 },
  savedVenuesLabel: { fontSize: 14, fontWeight: '500', color: COLORS.textSecondary, marginBottom: 8 },
  savedVenueChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: COLORS.surface, borderRadius: 20, marginRight: 10, borderWidth: 1, borderColor: COLORS.border },
  savedVenueChipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  savedVenueChipText: { fontSize: 14, color: COLORS.text },
  savedVenueChipTextActive: { color: COLORS.white },
  // Schedule form styles
  scheduleInputLabel: { fontSize: 14, fontWeight: '500', color: COLORS.textSecondary, marginBottom: 8, marginTop: 12 },
  schedulePickerButton: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: COLORS.surface, borderRadius: 10, gap: 12 },
  schedulePickerButtonText: { flex: 1, fontSize: 16, color: COLORS.text },
  // Picker modal styles
  pickerModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  pickerModalContainer: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '60%' },
  pickerModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pickerModalTitle: { fontSize: 17, fontWeight: '600', color: COLORS.text },
  pickerModalDone: { fontSize: 16, fontWeight: '600', color: COLORS.accent },
  pickerScrollView: { paddingBottom: 30 },
  pickerOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pickerOptionSelected: { backgroundColor: COLORS.accentGlow },
  pickerOptionText: { fontSize: 16, color: COLORS.text },
  pickerOptionTextSelected: { color: COLORS.accent, fontWeight: '600' },
  // Match location row and link
  matchLocationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, flex: 1 },
  matchLocationText: { fontSize: 13, color: COLORS.textMuted, flex: 1, flexShrink: 1 },
  matchLocationLink: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingVertical: 4, paddingRight: 4, backgroundColor: COLORS.accentGlow, borderRadius: 4, marginLeft: 8, flexShrink: 0 },
  matchOpenMapsHint: { fontSize: 11, color: COLORS.accent, fontWeight: '600' },
  // Add to calendar for match
  addToCalendarMatchButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: COLORS.accentGlow, borderRadius: 8, gap: 6 },
  addToCalendarMatchText: { fontSize: 13, color: COLORS.accent, fontWeight: '500' },
  // Team Roster Modal
  rosterModalContainer: { flex: 1, backgroundColor: COLORS.primary, marginTop: 80, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  rosterModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rosterModalTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text },
  rosterModalContent: { padding: 16 },
  rosterMemberRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14, backgroundColor: COLORS.surface, borderRadius: 12, marginBottom: 10 },
  rosterMemberAvatar: { width: 48, height: 48, borderRadius: 24, marginRight: 12 },
  rosterMemberAvatarPlaceholder: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.primaryLight, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  rosterMemberInfo: { flex: 1 },
  rosterMemberNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rosterMemberName: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  rosterDuprBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.warning + '20', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6, gap: 2 },
  rosterDuprText: { fontSize: 12, color: COLORS.warning, fontWeight: '600' },
  rosterMemberBadges: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 8 },
  rosterRoleBadge: { paddingVertical: 2, paddingHorizontal: 8, backgroundColor: COLORS.primaryLight, borderRadius: 6 },
  rosterRoleText: { fontSize: 12, color: COLORS.textSecondary },
  rosterAdminBadge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2, paddingHorizontal: 8, backgroundColor: COLORS.accentGlow, borderRadius: 6, gap: 4 },
  rosterAdminText: { fontSize: 12, color: COLORS.accent, fontWeight: '500' },
  rosterPhoneRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 },
  rosterPhoneText: { fontSize: 13, color: COLORS.textSecondary },
  rosterEmptyState: { alignItems: 'center', paddingVertical: 40 },
  rosterEmptyText: { fontSize: 14, color: COLORS.textMuted, marginTop: 12 },
  // Player and Score dropdown styles
  playerDropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: COLORS.primary, borderRadius: 8, marginTop: 8, borderWidth: 1, borderColor: COLORS.border },
  playerDropdownText: { fontSize: 14, color: COLORS.text },
  playerDropdownPlaceholder: { fontSize: 14, color: COLORS.textMuted },
  scoreDropdown: { width: 60, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, gap: 4 },
  scoreDropdownWinner: { backgroundColor: COLORS.accentGlow, borderColor: COLORS.accent },
  scoreDropdownText: { fontSize: 18, fontWeight: '600', color: COLORS.text },
  dropdownOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dropdownContainer: { backgroundColor: COLORS.surface, borderRadius: 16, width: '90%', maxWidth: 340, maxHeight: '70%' },
  scoreDropdownContainer: { maxHeight: '50%' },
  dropdownHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  dropdownTitle: { fontSize: 17, fontWeight: '600', color: COLORS.text },
  dropdownList: { paddingVertical: 8 },
  dropdownItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  dropdownItemText: { fontSize: 16, color: COLORS.text },
  dropdownItemDupr: { fontSize: 13, color: COLORS.accent },
  dropdownEmpty: { padding: 20, alignItems: 'center' },
  dropdownEmptyText: { fontSize: 14, color: COLORS.textMuted },
  bestOfInfo: { fontSize: 12, color: COLORS.accent, textAlign: 'center', marginBottom: 12, fontStyle: 'italic' },
  setRowDisabled: { opacity: 0.5 },
  setNotNeeded: { fontSize: 13, color: COLORS.textMuted, fontStyle: 'italic', flex: 1, textAlign: 'right' },
  // League Join Requests styles
  joinRequestsButton: { flexDirection: 'row', alignItems: 'center', marginTop: 12, backgroundColor: COLORS.warning + '20', padding: 12, borderRadius: 8, gap: 8 },
  joinRequestsButtonText: { fontSize: 14, color: COLORS.warning, fontWeight: '500', flex: 1 },
  requestsBadge: { backgroundColor: COLORS.warning, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, minWidth: 24, alignItems: 'center' },
  requestsBadgeText: { fontSize: 12, fontWeight: 'bold', color: COLORS.white },
  inviteTeamButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, backgroundColor: COLORS.accent, padding: 14, borderRadius: 10, gap: 8 },
  inviteTeamButtonText: { fontSize: 15, color: COLORS.white, fontWeight: '600' },
  deleteLeagueButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, backgroundColor: 'rgba(255, 82, 82, 0.1)', padding: 14, borderRadius: 10, gap: 8, borderWidth: 1, borderColor: COLORS.error },
  deleteLeagueButtonText: { fontSize: 15, color: COLORS.error, fontWeight: '600' },
  joinRequestsModalContent: { backgroundColor: COLORS.primary, borderRadius: 20, padding: 20, width: '95%', maxWidth: 500, maxHeight: '70%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  joinRequestsList: { flex: 1 },
  joinRequestCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, marginBottom: 12 },
  joinRequestInfo: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 12 },
  joinRequestTextContainer: { flex: 1 },
  joinRequestTeamName: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  joinRequestDate: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  joinRequestActions: { flexDirection: 'row', gap: 10 },
  joinRequestApproveButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.success, paddingVertical: 12, borderRadius: 10, gap: 6 },
  joinRequestDenyButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.error, paddingVertical: 12, borderRadius: 10, gap: 6 },
  joinRequestButtonText: { fontSize: 14, fontWeight: '600', color: COLORS.white },
  noJoinRequestsContainer: { alignItems: 'center', paddingVertical: 40 },
  noJoinRequestsText: { fontSize: 18, fontWeight: '600', color: COLORS.text, marginTop: 16 },
  noJoinRequestsSubtext: { fontSize: 14, color: COLORS.textMuted, textAlign: 'center', marginTop: 8, paddingHorizontal: 20 },
  // Archived Seasons styles
  archivedSeasonsToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, marginHorizontal: 20, marginTop: 8, gap: 6 },
  archivedSeasonsToggleText: { fontSize: 14, color: COLORS.textSecondary },
  archivedSeasonsList: { paddingHorizontal: 20, marginBottom: 16 },
  archivedSeasonCard: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, marginBottom: 8 },
  archivedSeasonHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  archivedSeasonName: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  archivedBadge: { backgroundColor: COLORS.textMuted + '30', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8 },
  archivedBadgeText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '500' },
  archivedSeasonInfo: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  // Confirmation modal styles
  confirmModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  confirmModalContent: { backgroundColor: COLORS.primaryLight, borderRadius: 20, padding: 24, alignItems: 'center', width: '90%', maxWidth: 400 },
  confirmModalTitle: { fontSize: 20, fontWeight: '600', color: COLORS.text, marginTop: 16 },
  confirmModalText: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  confirmModalButtons: { flexDirection: 'row', marginTop: 24, gap: 12, width: '100%' },
  confirmCancelButton: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.surface, alignItems: 'center' },
  confirmCancelText: { fontSize: 16, fontWeight: '600', color: COLORS.textSecondary },
  confirmArchiveButton: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.warning, alignItems: 'center' },
  confirmArchiveText: { fontSize: 16, fontWeight: '600', color: COLORS.white },
  confirmDeleteButton: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.error, alignItems: 'center' },
  confirmDeleteText: { fontSize: 16, fontWeight: '600', color: COLORS.white },
  // League Invite Modal styles
  leagueInviteModalContent: { backgroundColor: COLORS.primaryLight, borderRadius: 20, padding: 24, width: '90%', maxWidth: 440, alignItems: 'center' },
  leagueInviteHeader: { alignItems: 'center', marginBottom: 24 },
  leagueInviteTitle: { fontSize: 22, fontWeight: '700', color: COLORS.text, marginTop: 12 },
  leagueInviteSubtitle: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  leagueInviteCodeContainer: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, width: '100%', marginBottom: 20 },
  leagueInviteCodeLabel: { fontSize: 12, color: COLORS.textMuted, marginBottom: 8 },
  leagueInviteCodeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  leagueInviteCode: { fontSize: 28, fontWeight: '700', color: COLORS.accent, letterSpacing: 2 },
  leagueInviteCloseButton: { backgroundColor: COLORS.surface, paddingVertical: 14, paddingHorizontal: 40, borderRadius: 12 },
  leagueInviteCloseText: { fontSize: 16, fontWeight: '600', color: COLORS.textSecondary },
});
