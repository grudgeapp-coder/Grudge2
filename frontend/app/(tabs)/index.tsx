import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  Share,
  Dimensions,
  Modal,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { COLORS, SHADOWS, LOGO_URL } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { practicesAPI, matchesAPI, leaguesAPI, teamsAPI } from '../../src/services/api';
import { Practice, Match, League, MatchResult, MatchResultGame, TeamMember } from '../../src/types';

const { width } = Dimensions.get('window');

export default function DashboardScreen() {
  const { user } = useAuth();
  const { selectedTeam, teams, refreshTeams } = useTeam();
  const [practices, setPractices] = useState<Practice[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [completedMatches, setCompletedMatches] = useState<Match[]>([]);
  const [pendingAvailabilityMatches, setPendingAvailabilityMatches] = useState<Match[]>([]);
  const [league, setLeague] = useState<League | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  
  // Match Results Modal state
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [selectedMatchResult, setSelectedMatchResult] = useState<MatchResult | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);
  
  // Player Assignment Modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedMatchForAssign, setSelectedMatchForAssign] = useState<Match | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loadingAssign, setLoadingAssign] = useState(false);
  
  // Match Details Modal state (for viewing who's attending)
  const [showMatchDetailsModal, setShowMatchDetailsModal] = useState(false);
  const [selectedMatchDetails, setSelectedMatchDetails] = useState<Match | null>(null);
  const [matchDetailsRoster, setMatchDetailsRoster] = useState<TeamMember[]>([]);
  const [loadingMatchDetails, setLoadingMatchDetails] = useState(false);

  const fetchData = useCallback(async () => {
    if (!selectedTeam) {
      // Clear all data when no team selected
      setPractices([]);
      setMatches([]);
      setCompletedMatches([]);
      setPendingAvailabilityMatches([]);
      setLeague(null);
      return;
    }
    
    try {
      // Fetch practices
      const practicesData = await practicesAPI.getAll(selectedTeam.team_id);
      // Filter to upcoming practices
      const upcoming = practicesData.filter((p: Practice) => {
        const practiceDate = new Date(p.date);
        return practiceDate >= new Date();
      }).slice(0, 3);
      setPractices(upcoming);

      // Fetch pending availability matches for the selected team only
      try {
        const pendingMatches = await matchesAPI.getUserPendingAvailability();
        // Filter to only show matches for the currently selected team
        const filteredPending = pendingMatches.filter((m: Match) =>
          m.home_team_id === selectedTeam.team_id || m.away_team_id === selectedTeam.team_id
        );
        setPendingAvailabilityMatches(filteredPending);
      } catch (e) {
        console.log('No pending availability matches');
        setPendingAvailabilityMatches([]);
      }

      // Fetch league data if team is in a league
      if (selectedTeam.league_id) {
        const leagueData = await leaguesAPI.get(selectedTeam.league_id);
        setLeague(leagueData);

        // Fetch matches if there's an active season
        if (leagueData.active_season_id) {
          const matchesData = await matchesAPI.getSeasonMatches(leagueData.active_season_id);
          
          // Filter to upcoming matches for this team
          const teamMatches = matchesData.filter((m: Match) => 
            (m.home_team_id === selectedTeam.team_id || m.away_team_id === selectedTeam.team_id) &&
            m.status === 'scheduled'
          ).slice(0, 3);
          setMatches(teamMatches);
          
          // Filter to completed/confirmed matches for this team (recent results)
          const completedTeamMatches = matchesData.filter((m: Match) =>
            (m.home_team_id === selectedTeam.team_id || m.away_team_id === selectedTeam.team_id) &&
            (m.status === 'completed' || m.status === 'confirmed')
          ).slice(0, 5);
          setCompletedMatches(completedTeamMatches);
        } else {
          // No active season - clear matches
          setMatches([]);
          setCompletedMatches([]);
        }
      } else {
        // Team not in a league - clear league data and matches
        setLeague(null);
        setMatches([]);
        setCompletedMatches([]);
      }
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    }
  }, [selectedTeam]);

  // Clear data immediately when team changes to prevent stale data showing
  useEffect(() => {
    // Reset all state when team changes
    setPractices([]);
    setMatches([]);
    setCompletedMatches([]);
    setPendingAvailabilityMatches([]);
    setLeague(null);
    
    // Then fetch new data
    fetchData();
  }, [selectedTeam?.team_id]); // Only trigger on team_id change

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchData(), refreshTeams()]);
    setRefreshing(false);
  };

  const handleInvite = async () => {
    if (!selectedTeam) return;
    
    try {
      await Share.share({
        message: `Join my sports team "${selectedTeam.name}" on Grudge!\n\nInvite Code: ${selectedTeam.invite_code}`,
      });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const handleSetAvailability = async (matchId: string, status: 'available' | 'maybe' | 'unavailable') => {
    try {
      await matchesAPI.updateAvailability(matchId, status);
      // Refresh to update the pending list
      await fetchData();
    } catch (error) {
      console.error('Failed to set availability:', error);
    }
  };

  const handleViewMatchResult = async (matchId: string) => {
    setLoadingResult(true);
    setShowResultsModal(true);
    try {
      const result = await matchesAPI.getMatchResult(matchId);
      setSelectedMatchResult(result);
    } catch (error) {
      console.error('Failed to fetch match result:', error);
      setShowResultsModal(false);
    } finally {
      setLoadingResult(false);
    }
  };

  // Open player assignment modal
  const handleOpenAssignModal = async (match: Match) => {
    setShowAssignModal(true);
    setLoadingAssign(true);
    
    try {
      // Fetch latest match data to get current availability
      const latestMatch = await matchesAPI.get(match.match_id);
      console.log('Latest match data:', JSON.stringify(latestMatch, null, 2));
      console.log('Home availability:', latestMatch.home_availability);
      console.log('Away availability:', latestMatch.away_availability);
      setSelectedMatchForAssign(latestMatch);
      
      // Fetch team roster for assigning players
      if (selectedTeam) {
        const rosterData = await teamsAPI.getRoster(selectedTeam.team_id);
        console.log('Roster data:', rosterData);
        // The roster endpoint returns { team_id, name, members: [...] }
        setTeamMembers(rosterData.members || []);
      }
    } catch (error) {
      console.error('Failed to fetch match data or roster:', error);
      setSelectedMatchForAssign(match); // Fallback to original match data
    } finally {
      setLoadingAssign(false);
    }
  };

  // Assign a player to the match
  const handleAssignPlayer = async (playerId: string) => {
    if (!selectedMatchForAssign) return;
    
    try {
      await matchesAPI.assignPlayer(selectedMatchForAssign.match_id, playerId);
      
      // Refresh match data
      const updatedMatch = await matchesAPI.get(selectedMatchForAssign.match_id);
      setSelectedMatchForAssign(updatedMatch);
      
      // Refresh dashboard data
      await fetchData();
      
      Alert.alert('Success', 'Player assigned! They will be notified to confirm.');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to assign player');
    }
  };

  // Get players available to assign (those who set availability to 'available' and not yet assigned)
  const getAvailablePlayers = (match: Match) => {
    if (!selectedTeam || !Array.isArray(teamMembers)) return [];
    
    const isHome = selectedTeam.team_id === match.home_team_id;
    const availabilities = isHome ? match.home_availability : match.away_availability;
    const assignments = isHome ? match.home_assignments : match.away_assignments;
    
    // Get players who are available and not already assigned
    const assignedIds = (assignments || []).map((a: any) => a.user_id);
    const availablePlayers = (availabilities || [])
      .filter((a: any) => a.status === 'available' && !assignedIds.includes(a.user_id))
      .map((a: any) => {
        const member = teamMembers.find(m => m.user_id === a.user_id);
        return member ? { ...a, name: member.name, picture: member.picture } : { ...a, name: a.name || 'Unknown' };
      });
    
    return availablePlayers;
  };

  // Get current assignments for the match
  const getCurrentAssignments = (match: Match) => {
    if (!selectedTeam) return [];
    
    const isHome = selectedTeam.team_id === match.home_team_id;
    return isHome ? (match.home_assignments || []) : (match.away_assignments || []);
  };

  // Open match details modal (to show who's attending)
  const handleViewMatchDetails = async (match: Match) => {
    setShowMatchDetailsModal(true);
    setLoadingMatchDetails(true);
    
    try {
      // Fetch latest match data
      const latestMatch = await matchesAPI.get(match.match_id);
      setSelectedMatchDetails(latestMatch);
      
      // Fetch team roster to get player names
      if (selectedTeam) {
        const rosterData = await teamsAPI.getRoster(selectedTeam.team_id);
        setMatchDetailsRoster(rosterData.members || []);
      }
    } catch (error) {
      console.error('Failed to fetch match details:', error);
      setSelectedMatchDetails(match);
    } finally {
      setLoadingMatchDetails(false);
    }
  };

  // Get assignments with player names for my team only
  const getMyTeamAssignments = (match: Match) => {
    if (!selectedTeam || !match) return [];
    
    const isHome = selectedTeam.team_id === match.home_team_id;
    const assignments = isHome ? (match.home_assignments || []) : (match.away_assignments || []);
    
    return assignments.map((assignment: any) => {
      const member = matchDetailsRoster.find(m => m.user_id === assignment.user_id);
      return {
        ...assignment,
        name: member?.name || assignment.name || 'Unknown',
        picture: member?.picture || null,
      };
    });
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const isAdmin = selectedTeam?.members.find(m => m.user_id === user?.user_id)?.is_admin ?? false;

  // No team selected state
  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView 
          contentContainerStyle={styles.emptyScrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.accent} />
          }
        >
          <View style={styles.logoContainer}>
            <Image
              source={{ uri: LOGO_URL }}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.welcomeTitle}>Welcome to Grudge</Text>
          <Text style={styles.welcomeSubtitle}>
            Create or join a team to get started with your sports journey
          </Text>
          <View style={styles.emptyActions}>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(tabs)/roster')}
            >
              <LinearGradient
                colors={[COLORS.accent, COLORS.accentDark]}
                style={styles.actionCardGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <MaterialCommunityIcons name="plus-circle" size={32} color={COLORS.white} />
                <Text style={styles.actionCardTitle}>Create Team</Text>
                <Text style={styles.actionCardSubtitle}>Start your own squad</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => router.push('/(tabs)/roster')}
            >
              <LinearGradient
                colors={[COLORS.surfaceLight, COLORS.surface]}
                style={styles.actionCardGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <MaterialCommunityIcons name="account-plus" size={32} color={COLORS.accent} />
                <Text style={styles.actionCardTitle}>Join Team</Text>
                <Text style={styles.actionCardSubtitle}>Use an invite code</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.accent} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header with Logo */}
        <View style={styles.headerSection}>
          <Image
            source={{ uri: LOGO_URL }}
            style={styles.headerLogo}
            resizeMode="contain"
          />
          <View style={styles.headerInfo}>
            <Text style={styles.teamName}>{selectedTeam.name}</Text>
            <Text style={styles.memberCount}>
              {selectedTeam.members.length} member{selectedTeam.members.length !== 1 ? 's' : ''}
            </Text>
          </View>
        </View>

        {/* Quick Actions */}
        {isAdmin && (
          <View style={styles.quickActions}>
            <TouchableOpacity style={styles.quickActionButton} onPress={handleInvite}>
              <LinearGradient
                colors={[COLORS.accent, COLORS.accentDark]}
                style={styles.quickActionGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <MaterialCommunityIcons name="account-plus" size={20} color={COLORS.white} />
                <Text style={styles.quickActionText}>Invite Members</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.quickActionButtonOutline}
              onPress={() => router.push('/(tabs)/practices')}
            >
              <MaterialCommunityIcons name="calendar-plus" size={20} color={COLORS.accent} />
              <Text style={styles.quickActionTextOutline}>New Practice</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Pending Match Availability */}
        {pendingAvailabilityMatches.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <MaterialCommunityIcons name="calendar-check" size={20} color={COLORS.accent} />
                <Text style={styles.sectionTitle}>Match Availability</Text>
              </View>
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>{pendingAvailabilityMatches.length}</Text>
              </View>
            </View>
            
            {pendingAvailabilityMatches.map((match: any) => {
              const currentStatus = match.user_availability_status;
              const hasSetAvailability = currentStatus !== null && currentStatus !== undefined;
              const isAssigned = match.user_is_assigned;
              
              return (
                <View key={match.match_id} style={styles.availabilityCard}>
                  <View style={styles.availabilityMatchInfo}>
                    <Text style={styles.availabilityMatchTeams}>
                      {match.home_team_name} vs {match.away_team_name}
                    </Text>
                    <Text style={styles.availabilityMatchDate}>
                      {match.date ? formatDate(match.date) : 'Date TBD'} {match.time ? `at ${match.time}` : ''}
                    </Text>
                    {match.location && (
                      <Text style={styles.availabilityMatchLocation}>
                        📍 {match.location}
                      </Text>
                    )}
                  </View>
                  
                  {isAssigned ? (
                    // Assigned player - show confirm/decline options
                    <>
                      <View style={styles.assignedBadge}>
                        <MaterialCommunityIcons name="account-check" size={16} color={COLORS.accent} />
                        <Text style={styles.assignedBadgeText}>You've been assigned to this match</Text>
                      </View>
                      
                      <Text style={styles.availabilityPrompt}>Confirm your attendance:</Text>
                      <View style={styles.confirmButtons}>
                        <TouchableOpacity
                          style={[styles.confirmBtn, styles.confirmBtnYes]}
                          onPress={async () => {
                            try {
                              await matchesAPI.confirmAssignment(match.match_id);
                              Alert.alert('Confirmed!', "You've confirmed your attendance.");
                              fetchData();
                            } catch (error) {
                              Alert.alert('Error', 'Failed to confirm attendance');
                            }
                          }}
                        >
                          <MaterialCommunityIcons name="check" size={20} color={COLORS.white} />
                          <Text style={styles.confirmBtnText}>I'll Be There</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.confirmBtn, styles.confirmBtnNo]}
                          onPress={async () => {
                            try {
                              await matchesAPI.declineAssignment(match.match_id);
                              Alert.alert('Declined', "You've been removed from this match.");
                              fetchData();
                            } catch (error) {
                              Alert.alert('Error', 'Failed to decline assignment');
                            }
                          }}
                        >
                          <MaterialCommunityIcons name="close" size={20} color={COLORS.white} />
                          <Text style={styles.confirmBtnText}>Can't Make It</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    // Not assigned - show availability options
                    <>
                      {/* Show current status if set */}
                      {hasSetAvailability && (
                        <View style={styles.currentStatusRow}>
                          <Text style={styles.currentStatusLabel}>Your status:</Text>
                          <View style={[
                            styles.currentStatusBadge,
                            currentStatus === 'available' && styles.statusBadgeAvailable,
                            currentStatus === 'maybe' && styles.statusBadgeMaybe,
                            currentStatus === 'unavailable' && styles.statusBadgeUnavailable,
                          ]}>
                            <MaterialCommunityIcons 
                              name={currentStatus === 'available' ? 'check' : currentStatus === 'maybe' ? 'help' : 'close'} 
                              size={14} 
                              color={COLORS.white} 
                            />
                            <Text style={styles.currentStatusText}>
                              {currentStatus === 'available' ? 'Available' : currentStatus === 'maybe' ? 'Maybe' : 'Unavailable'}
                            </Text>
                          </View>
                        </View>
                      )}
                      
                      <Text style={styles.availabilityPrompt}>
                        {hasSetAvailability ? 'Update your availability:' : 'Are you available?'}
                      </Text>
                      <View style={styles.availabilityButtons}>
                        <TouchableOpacity
                          style={[
                            styles.availabilityBtn, 
                            styles.availableBtnYes,
                            currentStatus === 'available' && styles.availabilityBtnSelected
                          ]}
                          onPress={() => handleSetAvailability(match.match_id, 'available')}
                        >
                          <MaterialCommunityIcons name="check" size={16} color={COLORS.white} />
                          <Text style={styles.availabilityBtnText}>Available</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.availabilityBtn, 
                            styles.availableBtnMaybe,
                            currentStatus === 'maybe' && styles.availabilityBtnSelected
                          ]}
                          onPress={() => handleSetAvailability(match.match_id, 'maybe')}
                        >
                          <MaterialCommunityIcons name="help" size={16} color={COLORS.white} />
                          <Text style={styles.availabilityBtnText}>Maybe</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.availabilityBtn, 
                            styles.availableBtnNo,
                            currentStatus === 'unavailable' && styles.availabilityBtnSelected
                          ]}
                          onPress={() => handleSetAvailability(match.match_id, 'unavailable')}
                        >
                          <MaterialCommunityIcons name="close" size={16} color={COLORS.white} />
                          <Text style={styles.availabilityBtnTextSmall}>Can't Make It</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* Upcoming Practices */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Upcoming Practices</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/practices')}>
              <Text style={styles.seeAllText}>See All</Text>
            </TouchableOpacity>
          </View>
          
          {practices.length > 0 ? (
            practices.map((practice) => (
              <TouchableOpacity
                key={practice.practice_id}
                style={styles.eventCard}
                onPress={() => router.push('/(tabs)/practices')}
              >
                <LinearGradient
                  colors={[COLORS.surfaceLight, COLORS.surface]}
                  style={styles.eventCardGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.eventIconContainer}>
                    <MaterialCommunityIcons name="calendar-clock" size={24} color={COLORS.accent} />
                  </View>
                  <View style={styles.eventInfo}>
                    <Text style={styles.eventDate}>{formatDate(practice.date)}</Text>
                    <Text style={styles.eventTime}>{practice.time}</Text>
                    <View style={styles.eventLocationRow}>
                      <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.textMuted} />
                      <Text style={styles.eventLocation}>{practice.location}</Text>
                    </View>
                  </View>
                  <View style={styles.eventAttendance}>
                    <Text style={styles.attendanceCount}>
                      {practice.attendees.filter(a => a.status === 'going').length}
                    </Text>
                    <Text style={styles.attendanceLabel}>going</Text>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.emptyCard}>
              <MaterialCommunityIcons name="calendar-blank" size={32} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>No upcoming practices</Text>
            </View>
          )}
        </View>

        {/* Upcoming Matches */}
        {league && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Upcoming Matches</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/league')}>
                <Text style={styles.seeAllText}>See All</Text>
              </TouchableOpacity>
            </View>
            
            {matches.length > 0 ? (
              matches.map((match) => {
                const isMyTeamMatch = selectedTeam?.team_id === match.home_team_id || selectedTeam?.team_id === match.away_team_id;
                const isHome = selectedTeam?.team_id === match.home_team_id;
                const assignments = isHome ? (match.home_assignments || []) : (match.away_assignments || []);
                const confirmedCount = assignments.filter((a: any) => a.confirmed).length;
                
                return (
                  <View key={match.match_id} style={styles.matchCardContainer}>
                    <TouchableOpacity
                      style={styles.eventCard}
                      onPress={() => handleViewMatchDetails(match)}
                    >
                      <LinearGradient
                        colors={[COLORS.surfaceLight, COLORS.surface]}
                        style={styles.eventCardGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                      >
                        <View style={[styles.eventIconContainer, styles.matchIconContainer]}>
                          <MaterialCommunityIcons name="trophy" size={24} color={COLORS.warning} />
                        </View>
                        <View style={styles.eventInfo}>
                          <Text style={styles.matchTeams}>
                            {match.home_team_name} vs {match.away_team_name}
                          </Text>
                          {match.date && (
                            <Text style={styles.eventTime}>{formatDate(match.date)}</Text>
                          )}
                          {match.location && (
                            <View style={styles.eventLocationRow}>
                              <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.textMuted} />
                              <Text style={styles.eventLocation}>{match.location}</Text>
                            </View>
                          )}
                          {/* Show assignment status */}
                          {assignments.length > 0 && (
                            <View style={styles.assignmentStatusRow}>
                              <MaterialCommunityIcons 
                                name="account-check" 
                                size={14} 
                                color={confirmedCount === assignments.length ? COLORS.success : COLORS.warning} 
                              />
                              <Text style={[
                                styles.assignmentStatusText,
                                { color: confirmedCount === assignments.length ? COLORS.success : COLORS.warning }
                              ]}>
                                {confirmedCount}/{assignments.length} confirmed
                              </Text>
                            </View>
                          )}
                        </View>
                        <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.textMuted} />
                      </LinearGradient>
                    </TouchableOpacity>
                    
                    {/* Assign Players Button for Admins */}
                    {isAdmin && isMyTeamMatch && (
                      <TouchableOpacity
                        style={styles.assignPlayersButton}
                        onPress={() => handleOpenAssignModal(match)}
                      >
                        <MaterialCommunityIcons name="account-plus" size={18} color={COLORS.accent} />
                        <Text style={styles.assignPlayersText}>Assign Players</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })
            ) : (
              <View style={styles.emptyCard}>
                <MaterialCommunityIcons name="trophy-outline" size={32} color={COLORS.textMuted} />
                <Text style={styles.emptyText}>No upcoming matches</Text>
              </View>
            )}
          </View>
        )}

        {/* League Standings */}
        {league && league.teams.length > 1 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>League Standings</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/league')}>
                <Text style={styles.seeAllText}>Full Table</Text>
              </TouchableOpacity>
            </View>
            
            <View style={styles.standingsCard}>
              <LinearGradient
                colors={[COLORS.surfaceLight, COLORS.surface]}
                style={styles.standingsGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.standingsHeader}>
                  <Text style={styles.standingsRank}>#</Text>
                  <Text style={styles.standingsTeam}>Team</Text>
                  <Text style={styles.standingsStat}>W</Text>
                  <Text style={styles.standingsStat}>L</Text>
                </View>
                {league.teams
                  .slice()
                  .sort((a, b) => b.wins - a.wins || (b.points_for - b.points_against) - (a.points_for - a.points_against))
                  .slice(0, 5)
                  .map((team, index) => (
                    <View 
                      key={team.team_id} 
                      style={[
                        styles.standingsRow,
                        team.team_id === selectedTeam.team_id && styles.standingsRowHighlight
                      ]}
                    >
                      <Text style={[
                        styles.standingsRankText,
                        index === 0 && styles.standingsRankFirst
                      ]}>{index + 1}</Text>
                      <Text style={[
                        styles.standingsTeamText,
                        team.team_id === selectedTeam.team_id && styles.standingsTeamHighlight
                      ]} numberOfLines={1}>{team.team_name}</Text>
                      <Text style={styles.standingsStatText}>{team.wins}</Text>
                      <Text style={styles.standingsStatText}>{team.losses}</Text>
                    </View>
                  ))}
              </LinearGradient>
            </View>
          </View>
        )}

        {/* Recent Match Results */}
        {league && completedMatches.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Results</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/league')}>
                <Text style={styles.seeAllText}>All Matches</Text>
              </TouchableOpacity>
            </View>
            
            {completedMatches.map((match) => (
              <TouchableOpacity
                key={match.match_id}
                style={styles.resultCard}
                onPress={() => handleViewMatchResult(match.match_id)}
              >
                <LinearGradient
                  colors={[COLORS.surfaceLight, COLORS.surface]}
                  style={styles.resultCardGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.resultTeamsRow}>
                    <View style={styles.resultTeamInfo}>
                      <Text 
                        style={[
                          styles.resultTeamName,
                          match.winner_team_id === match.home_team_id && styles.resultTeamWinner
                        ]} 
                        numberOfLines={1}
                      >
                        {match.home_team_name}
                      </Text>
                    </View>
                    <View style={styles.resultScoreContainer}>
                      <Text style={[
                        styles.resultScore,
                        match.winner_team_id === match.home_team_id && styles.resultScoreWinner
                      ]}>
                        {match.home_final_score}
                      </Text>
                      <Text style={styles.resultScoreDivider}>-</Text>
                      <Text style={[
                        styles.resultScore,
                        match.winner_team_id === match.away_team_id && styles.resultScoreWinner
                      ]}>
                        {match.away_final_score}
                      </Text>
                    </View>
                    <View style={styles.resultTeamInfo}>
                      <Text 
                        style={[
                          styles.resultTeamName,
                          match.winner_team_id === match.away_team_id && styles.resultTeamWinner
                        ]} 
                        numberOfLines={1}
                      >
                        {match.away_team_name}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.resultFooter}>
                    <Text style={styles.resultDate}>
                      {match.date ? formatDate(match.date) : 'Match completed'}
                    </Text>
                    <View style={styles.resultStatusBadge}>
                      {match.score_confirmed ? (
                        <>
                          <MaterialCommunityIcons name="check-circle" size={12} color={COLORS.success} />
                          <Text style={[styles.resultStatusText, { color: COLORS.success }]}>Confirmed</Text>
                        </>
                      ) : (
                        <>
                          <MaterialCommunityIcons name="clock-outline" size={12} color={COLORS.warning} />
                          <Text style={[styles.resultStatusText, { color: COLORS.warning }]}>Pending</Text>
                        </>
                      )}
                    </View>
                    <View style={styles.resultViewDetails}>
                      <Text style={styles.resultViewDetailsText}>View Details</Text>
                      <MaterialCommunityIcons name="chevron-right" size={16} color={COLORS.accent} />
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Join League CTA if not in league */}
        {!league && isAdmin && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.joinLeagueCard}
              onPress={() => router.push('/(tabs)/league')}
            >
              <LinearGradient
                colors={[COLORS.surfaceLight, COLORS.surface]}
                style={styles.joinLeagueGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <MaterialCommunityIcons name="trophy-variant" size={40} color={COLORS.warning} />
                <Text style={styles.joinLeagueTitle}>Join a League</Text>
                <Text style={styles.joinLeagueSubtitle}>
                  Compete against other teams in organized seasons
                </Text>
                <View style={styles.joinLeagueButton}>
                  <Text style={styles.joinLeagueButtonText}>Get Started</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color={COLORS.accent} />
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Match Results Modal */}
      <Modal
        visible={showResultsModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowResultsModal(false);
          setSelectedMatchResult(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Match Results</Text>
              <TouchableOpacity 
                onPress={() => {
                  setShowResultsModal(false);
                  setSelectedMatchResult(null);
                }}
                style={styles.modalCloseButton}
              >
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {loadingResult ? (
              <View style={styles.modalLoadingContainer}>
                <ActivityIndicator size="large" color={COLORS.accent} />
                <Text style={styles.modalLoadingText}>Loading match details...</Text>
              </View>
            ) : selectedMatchResult ? (
              <ScrollView 
                style={styles.modalContent}
                contentContainerStyle={styles.modalContentContainer}
                showsVerticalScrollIndicator={false}
              >
                {/* Match Summary Header */}
                <View style={styles.matchSummaryHeader}>
                  <Text style={styles.matchSeasonName}>
                    {selectedMatchResult.season_name || 'League Match'}
                  </Text>
                  {selectedMatchResult.date && (
                    <Text style={styles.matchDateInfo}>
                      {formatDate(selectedMatchResult.date)} {selectedMatchResult.time ? `at ${selectedMatchResult.time}` : ''}
                    </Text>
                  )}
                  {selectedMatchResult.location && (
                    <View style={styles.matchLocationInfo}>
                      <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.textMuted} />
                      <Text style={styles.matchLocationText}>{selectedMatchResult.location}</Text>
                    </View>
                  )}
                </View>

                {/* Final Score Card */}
                <View style={styles.finalScoreCard}>
                  <View style={styles.finalScoreTeam}>
                    <Text 
                      style={[
                        styles.finalScoreTeamName,
                        selectedMatchResult.winner_team_id === selectedMatchResult.home_team_id && styles.finalScoreTeamWinner
                      ]}
                      numberOfLines={2}
                    >
                      {selectedMatchResult.home_team_name}
                    </Text>
                    {selectedMatchResult.winner_team_id === selectedMatchResult.home_team_id && (
                      <View style={styles.winnerBadge}>
                        <MaterialCommunityIcons name="trophy" size={12} color={COLORS.warning} />
                        <Text style={styles.winnerBadgeText}>Winner</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.finalScoreNumbers}>
                    <Text style={[
                      styles.finalScoreValue,
                      selectedMatchResult.winner_team_id === selectedMatchResult.home_team_id && styles.finalScoreValueWinner
                    ]}>
                      {selectedMatchResult.home_final_score}
                    </Text>
                    <Text style={styles.finalScoreDivider}>-</Text>
                    <Text style={[
                      styles.finalScoreValue,
                      selectedMatchResult.winner_team_id === selectedMatchResult.away_team_id && styles.finalScoreValueWinner
                    ]}>
                      {selectedMatchResult.away_final_score}
                    </Text>
                  </View>
                  <View style={styles.finalScoreTeam}>
                    <Text 
                      style={[
                        styles.finalScoreTeamName,
                        selectedMatchResult.winner_team_id === selectedMatchResult.away_team_id && styles.finalScoreTeamWinner
                      ]}
                      numberOfLines={2}
                    >
                      {selectedMatchResult.away_team_name}
                    </Text>
                    {selectedMatchResult.winner_team_id === selectedMatchResult.away_team_id && (
                      <View style={styles.winnerBadge}>
                        <MaterialCommunityIcons name="trophy" size={12} color={COLORS.warning} />
                        <Text style={styles.winnerBadgeText}>Winner</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Match Status */}
                <View style={[
                  styles.matchStatusCard,
                  selectedMatchResult.score_confirmed ? styles.matchStatusConfirmed : styles.matchStatusPending
                ]}>
                  <MaterialCommunityIcons 
                    name={selectedMatchResult.score_confirmed ? "check-circle" : "clock-outline"} 
                    size={18} 
                    color={selectedMatchResult.score_confirmed ? COLORS.success : COLORS.warning} 
                  />
                  <Text style={[
                    styles.matchStatusText,
                    { color: selectedMatchResult.score_confirmed ? COLORS.success : COLORS.warning }
                  ]}>
                    {selectedMatchResult.score_confirmed ? 'Score Confirmed' : 'Awaiting Confirmation'}
                  </Text>
                </View>

                {/* Games Breakdown */}
                {selectedMatchResult.games && selectedMatchResult.games.length > 0 ? (
                  <View style={styles.gamesSection}>
                    <Text style={styles.gamesSectionTitle}>Games Breakdown</Text>
                    {selectedMatchResult.games.map((game: MatchResultGame, index: number) => (
                      <View key={game.game_id || index} style={styles.gameCard}>
                        <View style={styles.gameHeader}>
                          <View style={styles.gameTypeBadge}>
                            <MaterialCommunityIcons 
                              name={game.game_type === 'doubles' ? 'account-group' : 'account'} 
                              size={14} 
                              color={COLORS.accent} 
                            />
                            <Text style={styles.gameTypeText}>
                              {game.game_type === 'doubles' ? 'Doubles' : 'Singles'} #{index + 1}
                            </Text>
                          </View>
                          <View style={styles.gameScoreBadge}>
                            <Text style={[
                              styles.gameScoreText,
                              game.home_score > game.away_score && styles.gameScoreWinner
                            ]}>
                              {game.home_score}
                            </Text>
                            <Text style={styles.gameScoreDivider}>-</Text>
                            <Text style={[
                              styles.gameScoreText,
                              game.away_score > game.home_score && styles.gameScoreWinner
                            ]}>
                              {game.away_score}
                            </Text>
                          </View>
                        </View>
                        
                        <View style={styles.gamePlayersRow}>
                          <View style={styles.gameTeamPlayers}>
                            <Text style={styles.gameTeamLabel}>
                              {selectedMatchResult.home_team_name}
                            </Text>
                            {game.home_players.map((player, pIdx) => (
                              <View key={player.user_id || pIdx} style={styles.playerRow}>
                                {player.picture ? (
                                  <Image source={{ uri: player.picture }} style={styles.playerAvatar} />
                                ) : (
                                  <View style={styles.playerAvatarPlaceholder}>
                                    <Text style={styles.playerAvatarText}>
                                      {player.name?.charAt(0)?.toUpperCase() || '?'}
                                    </Text>
                                  </View>
                                )}
                                <View style={styles.playerInfo}>
                                  <Text style={styles.playerName} numberOfLines={1}>{player.name}</Text>
                                  {player.dupr_rating && (
                                    <Text style={styles.playerDupr}>Skill: {player.dupr_rating}</Text>
                                  )}
                                </View>
                              </View>
                            ))}
                          </View>
                          
                          <View style={styles.gameVsDivider}>
                            <Text style={styles.gameVsText}>VS</Text>
                          </View>
                          
                          <View style={styles.gameTeamPlayers}>
                            <Text style={styles.gameTeamLabel}>
                              {selectedMatchResult.away_team_name}
                            </Text>
                            {game.away_players.map((player, pIdx) => (
                              <View key={player.user_id || pIdx} style={styles.playerRow}>
                                {player.picture ? (
                                  <Image source={{ uri: player.picture }} style={styles.playerAvatar} />
                                ) : (
                                  <View style={styles.playerAvatarPlaceholder}>
                                    <Text style={styles.playerAvatarText}>
                                      {player.name?.charAt(0)?.toUpperCase() || '?'}
                                    </Text>
                                  </View>
                                )}
                                <View style={styles.playerInfo}>
                                  <Text style={styles.playerName} numberOfLines={1}>{player.name}</Text>
                                  {player.dupr_rating && (
                                    <Text style={styles.playerDupr}>Skill: {player.dupr_rating}</Text>
                                  )}
                                </View>
                              </View>
                            ))}
                          </View>
                        </View>

                        {/* Sets breakdown if available */}
                        {game.sets && game.sets.length > 0 && (
                          <View style={styles.setsBreakdown}>
                            <Text style={styles.setsLabel}>Sets:</Text>
                            {game.sets.map((set, setIdx) => (
                              <View key={setIdx} style={styles.setScore}>
                                <Text style={[
                                  styles.setScoreText,
                                  set.home > set.away && styles.setScoreWinner
                                ]}>{set.home}</Text>
                                <Text style={styles.setScoreDivider}>-</Text>
                                <Text style={[
                                  styles.setScoreText,
                                  set.away > set.home && styles.setScoreWinner
                                ]}>{set.away}</Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.noGamesCard}>
                    <MaterialCommunityIcons name="information-outline" size={24} color={COLORS.textMuted} />
                    <Text style={styles.noGamesText}>No detailed game scores available</Text>
                  </View>
                )}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Player Assignment Modal */}
      <Modal
        visible={showAssignModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowAssignModal(false);
          setSelectedMatchForAssign(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.assignModalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign Players</Text>
              <TouchableOpacity 
                onPress={() => {
                  setShowAssignModal(false);
                  setSelectedMatchForAssign(null);
                }}
                style={styles.modalCloseButton}
              >
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {loadingAssign ? (
              <View style={styles.modalLoadingContainer}>
                <ActivityIndicator size="large" color={COLORS.accent} />
                <Text style={styles.modalLoadingText}>Loading roster...</Text>
              </View>
            ) : selectedMatchForAssign ? (
              <ScrollView 
                style={styles.modalContent}
                contentContainerStyle={styles.assignModalContentContainer}
                showsVerticalScrollIndicator={false}
              >
                {/* Match Info */}
                <View style={styles.assignMatchInfo}>
                  <Text style={styles.assignMatchTitle}>
                    {selectedMatchForAssign.home_team_name} vs {selectedMatchForAssign.away_team_name}
                  </Text>
                  <Text style={styles.assignMatchDate}>
                    {selectedMatchForAssign.date ? formatDate(selectedMatchForAssign.date) : 'Date TBD'}
                    {selectedMatchForAssign.time ? ` at ${selectedMatchForAssign.time}` : ''}
                  </Text>
                </View>

                {/* Currently Assigned */}
                <Text style={styles.assignSectionTitle}>Assigned Players</Text>
                {getCurrentAssignments(selectedMatchForAssign).length > 0 ? (
                  getCurrentAssignments(selectedMatchForAssign).map((assignment: any) => (
                    <View key={assignment.user_id} style={styles.assignedPlayerRow}>
                      <View style={styles.assignedPlayerInfo}>
                        <MaterialCommunityIcons 
                          name={assignment.confirmed ? "check-circle" : "clock-outline"} 
                          size={20} 
                          color={assignment.confirmed ? COLORS.success : COLORS.warning} 
                        />
                        <Text style={styles.assignedPlayerName}>{assignment.name}</Text>
                      </View>
                      <View style={[
                        styles.assignedPlayerStatus,
                        { backgroundColor: assignment.confirmed ? COLORS.success + '20' : COLORS.warning + '20' }
                      ]}>
                        <Text style={[
                          styles.assignedPlayerStatusText,
                          { color: assignment.confirmed ? COLORS.success : COLORS.warning }
                        ]}>
                          {assignment.confirmed ? 'Confirmed' : 'Pending'}
                        </Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <View style={styles.noPlayersCard}>
                    <Text style={styles.noPlayersText}>No players assigned yet</Text>
                  </View>
                )}
                
                {/* Available to Assign */}
                <Text style={[styles.assignSectionTitle, { marginTop: 24 }]}>Team Roster</Text>
                <Text style={styles.assignSectionSubtitle}>
                  Tap "Assign" next to available players
                </Text>
                {!loadingAssign && teamMembers.length > 0 ? (
                  teamMembers.map((member: TeamMember) => {
                    const isHome = selectedTeam?.team_id === selectedMatchForAssign.home_team_id;
                    const availabilities = isHome 
                      ? (selectedMatchForAssign.home_availability || []) 
                      : (selectedMatchForAssign.away_availability || []);
                    const assignments = isHome 
                      ? (selectedMatchForAssign.home_assignments || []) 
                      : (selectedMatchForAssign.away_assignments || []);
                    
                    const memberAvailability = availabilities.find((a: any) => a.user_id === member.user_id);
                    const isAssigned = assignments.some((a: any) => a.user_id === member.user_id);
                    const isAvailable = memberAvailability?.status === 'available';
                    const canAssign = isAvailable && !isAssigned;
                    
                    return (
                      <View
                        key={member.user_id}
                        style={[
                          styles.rosterPlayerRow,
                          isAssigned && styles.rosterPlayerAssigned,
                        ]}
                      >
                        <View style={styles.availablePlayerInfo}>
                          {member.picture ? (
                            <Image source={{ uri: member.picture }} style={styles.availablePlayerAvatar} />
                          ) : (
                            <View style={styles.availablePlayerAvatarPlaceholder}>
                              <Text style={styles.availablePlayerAvatarText}>
                                {member.name?.charAt(0)?.toUpperCase() || '?'}
                              </Text>
                            </View>
                          )}
                          <View style={styles.rosterPlayerInfo}>
                            <Text style={styles.availablePlayerName}>{member.name}</Text>
                            {/* Availability Status */}
                            <View style={styles.rosterStatusRow}>
                              {isAssigned ? (
                                <View style={[styles.rosterStatusBadge, styles.rosterStatusAssigned]}>
                                  <MaterialCommunityIcons name="check-circle" size={12} color={COLORS.white} />
                                  <Text style={styles.rosterStatusText}>Assigned</Text>
                                </View>
                              ) : memberAvailability ? (
                                <View style={[
                                  styles.rosterStatusBadge,
                                  memberAvailability.status === 'available' && styles.rosterStatusAvailable,
                                  memberAvailability.status === 'maybe' && styles.rosterStatusMaybe,
                                  memberAvailability.status === 'unavailable' && styles.rosterStatusUnavailable,
                                ]}>
                                  <Text style={styles.rosterStatusText}>
                                    {memberAvailability.status === 'available' ? 'Available' : 
                                     memberAvailability.status === 'maybe' ? 'Maybe' : 'Unavailable'}
                                  </Text>
                                </View>
                              ) : (
                                <View style={[styles.rosterStatusBadge, styles.rosterStatusPending]}>
                                  <Text style={styles.rosterStatusText}>No Response</Text>
                                </View>
                              )}
                            </View>
                          </View>
                        </View>
                        {canAssign && (
                          <TouchableOpacity 
                            style={styles.assignButton}
                            onPress={() => handleAssignPlayer(member.user_id)}
                          >
                            <MaterialCommunityIcons name="plus-circle" size={24} color={COLORS.accent} />
                            <Text style={styles.assignButtonText}>Assign</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })
                ) : (
                  <View style={styles.noPlayersCard}>
                    <MaterialCommunityIcons name="account-group" size={32} color={COLORS.textMuted} />
                    <Text style={styles.noPlayersText}>No team members found</Text>
                  </View>
                )}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Match Details Modal (View Attending Players) */}
      <Modal
        visible={showMatchDetailsModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowMatchDetailsModal(false);
          setSelectedMatchDetails(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.matchDetailsModalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Match Details</Text>
              <TouchableOpacity 
                onPress={() => {
                  setShowMatchDetailsModal(false);
                  setSelectedMatchDetails(null);
                }}
                style={styles.modalCloseButton}
              >
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {loadingMatchDetails ? (
              <View style={styles.modalLoadingContainer}>
                <ActivityIndicator size="large" color={COLORS.accent} />
                <Text style={styles.modalLoadingText}>Loading match details...</Text>
              </View>
            ) : selectedMatchDetails ? (
              <ScrollView 
                style={styles.modalContent}
                contentContainerStyle={styles.matchDetailsContentContainer}
                showsVerticalScrollIndicator={false}
              >
                {/* Match Info */}
                <View style={styles.matchDetailsInfo}>
                  <Text style={styles.matchDetailsTeams}>
                    {selectedMatchDetails.home_team_name} vs {selectedMatchDetails.away_team_name}
                  </Text>
                  <View style={styles.matchDetailsRow}>
                    <MaterialCommunityIcons name="calendar" size={16} color={COLORS.accent} />
                    <Text style={styles.matchDetailsText}>
                      {selectedMatchDetails.date ? formatDate(selectedMatchDetails.date) : 'Date TBD'}
                      {selectedMatchDetails.time ? ` at ${selectedMatchDetails.time}` : ''}
                    </Text>
                  </View>
                  {selectedMatchDetails.location && (
                    <View style={styles.matchDetailsRow}>
                      <MaterialCommunityIcons name="map-marker" size={16} color={COLORS.accent} />
                      <Text style={styles.matchDetailsText}>{selectedMatchDetails.location}</Text>
                    </View>
                  )}
                </View>

                {/* Your Team's Players */}
                <View style={styles.attendingSection}>
                  <Text style={styles.attendingSectionTitle}>
                    {selectedTeam?.name} - Assigned Players
                  </Text>
                  
                  {getMyTeamAssignments(selectedMatchDetails).length > 0 ? (
                    getMyTeamAssignments(selectedMatchDetails).map((player: any) => (
                      <View key={player.user_id} style={styles.attendingPlayerRow}>
                        {player.picture ? (
                          <Image source={{ uri: player.picture }} style={styles.attendingPlayerAvatar} />
                        ) : (
                          <View style={styles.attendingPlayerAvatarPlaceholder}>
                            <Text style={styles.attendingPlayerAvatarText}>
                              {player.name?.charAt(0)?.toUpperCase() || '?'}
                            </Text>
                          </View>
                        )}
                        <View style={styles.attendingPlayerInfo}>
                          <Text style={styles.attendingPlayerName}>{player.name}</Text>
                          <View style={[
                            styles.attendingStatusBadge,
                            player.confirmed ? styles.attendingStatusConfirmed : styles.attendingStatusPending
                          ]}>
                            <MaterialCommunityIcons 
                              name={player.confirmed ? "check-circle" : "clock-outline"} 
                              size={12} 
                              color={COLORS.white} 
                            />
                            <Text style={styles.attendingStatusText}>
                              {player.confirmed ? "Confirmed" : "Pending"}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ))
                  ) : (
                    <View style={styles.noAttendingCard}>
                      <MaterialCommunityIcons name="account-question" size={32} color={COLORS.textMuted} />
                      <Text style={styles.noAttendingText}>No players assigned yet</Text>
                      {isAdmin && (
                        <TouchableOpacity
                          style={styles.assignFromDetailsButton}
                          onPress={() => {
                            setShowMatchDetailsModal(false);
                            handleOpenAssignModal(selectedMatchDetails);
                          }}
                        >
                          <MaterialCommunityIcons name="account-plus" size={18} color={COLORS.white} />
                          <Text style={styles.assignFromDetailsText}>Assign Players</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>

                {/* Action Buttons */}
                <View style={styles.matchDetailsActions}>
                  <TouchableOpacity
                    style={styles.viewLeagueButton}
                    onPress={() => {
                      setShowMatchDetailsModal(false);
                      router.push('/(tabs)/league');
                    }}
                  >
                    <MaterialCommunityIcons name="trophy" size={18} color={COLORS.accent} />
                    <Text style={styles.viewLeagueButtonText}>View in League</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  emptyScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoContainer: {
    width: 150,
    height: 150,
    marginBottom: 24,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 32,
    maxWidth: 280,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 16,
    width: '100%',
    maxWidth: 400,
  },
  actionCard: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  actionCardGradient: {
    padding: 20,
    alignItems: 'center',
    minHeight: 140,
    justifyContent: 'center',
  },
  actionCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
  },
  actionCardSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  headerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingTop: 8,
  },
  headerLogo: {
    width: 60,
    height: 60,
    marginRight: 16,
  },
  headerInfo: {
    flex: 1,
  },
  teamName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  memberCount: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 8,
  },
  quickActionButton: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  quickActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  quickActionText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  quickActionButtonOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    gap: 8,
  },
  quickActionTextOutline: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  section: {
    marginTop: 24,
    paddingHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  seeAllText: {
    fontSize: 14,
    color: COLORS.accent,
    fontWeight: '500',
  },
  eventCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    ...SHADOWS.small,
  },
  eventCardGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  eventIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  matchIconContainer: {
    backgroundColor: 'rgba(255, 179, 0, 0.2)',
  },
  eventInfo: {
    flex: 1,
  },
  eventDate: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  eventTime: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  eventLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    flex: 1,
  },
  eventLocation: {
    fontSize: 12,
    color: COLORS.textMuted,
    flex: 1,
    flexShrink: 1,
  },
  eventAttendance: {
    alignItems: 'center',
    backgroundColor: COLORS.success + '20',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  attendanceCount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.success,
  },
  attendanceLabel: {
    fontSize: 10,
    color: COLORS.success,
    textTransform: 'uppercase',
  },
  matchTeams: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  matchBadge: {
    backgroundColor: COLORS.warning + '20',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  matchBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.warning,
    textTransform: 'uppercase',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 8,
  },
  standingsCard: {
    borderRadius: 16,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  standingsGradient: {
    padding: 16,
  },
  standingsHeader: {
    flexDirection: 'row',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 4,
  },
  standingsRank: {
    width: 30,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  standingsTeam: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  standingsStat: {
    width: 36,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  standingsRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    alignItems: 'center',
  },
  standingsRowHighlight: {
    backgroundColor: COLORS.accentGlow,
    marginHorizontal: -16,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  standingsRankText: {
    width: 30,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  standingsRankFirst: {
    color: COLORS.warning,
  },
  standingsTeamText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  standingsTeamHighlight: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  standingsStatText: {
    width: 36,
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  joinLeagueCard: {
    borderRadius: 16,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  joinLeagueGradient: {
    padding: 24,
    alignItems: 'center',
  },
  joinLeagueTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 12,
  },
  joinLeagueSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 240,
  },
  joinLeagueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    gap: 4,
  },
  joinLeagueButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
  // Pending Availability Styles
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingBadge: {
    backgroundColor: COLORS.warning,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  availabilityCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.warning,
  },
  availabilityMatchInfo: {
    marginBottom: 12,
  },
  availabilityMatchTeams: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  availabilityMatchDate: {
    fontSize: 14,
    color: COLORS.accent,
    marginTop: 4,
  },
  availabilityMatchLocation: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  currentStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  currentStatusLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  currentStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    gap: 4,
  },
  statusBadgeAvailable: {
    backgroundColor: COLORS.success,
  },
  statusBadgeMaybe: {
    backgroundColor: COLORS.warning,
  },
  statusBadgeUnavailable: {
    backgroundColor: COLORS.error,
  },
  currentStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.white,
  },
  availabilityPrompt: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 10,
    fontWeight: '500',
  },
  availabilityButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  availabilityBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  availabilityBtnSelected: {
    borderWidth: 3,
    borderColor: COLORS.white,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  availableBtnYes: {
    backgroundColor: COLORS.success,
  },
  availableBtnMaybe: {
    backgroundColor: COLORS.warning,
  },
  availableBtnNo: {
    backgroundColor: COLORS.error,
  },
  availabilityBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.white,
  },
  availabilityBtnTextSmall: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Assigned player styles
  assignedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accent + '15',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  assignedBadgeText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.accent,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
    gap: 8,
  },
  confirmBtnYes: {
    backgroundColor: COLORS.success,
  },
  confirmBtnNo: {
    backgroundColor: COLORS.error,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Recent Results Styles
  resultCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    ...SHADOWS.small,
  },
  resultCardGradient: {
    padding: 16,
  },
  resultTeamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultTeamInfo: {
    flex: 1,
    alignItems: 'center',
  },
  resultTeamName: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
    textAlign: 'center',
  },
  resultTeamWinner: {
    fontWeight: '700',
    color: COLORS.accent,
  },
  resultScoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginHorizontal: 12,
  },
  resultScore: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.textSecondary,
    minWidth: 24,
    textAlign: 'center',
  },
  resultScoreWinner: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  resultScoreDivider: {
    fontSize: 18,
    color: COLORS.textMuted,
    marginHorizontal: 8,
  },
  resultFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  resultDate: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  resultStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  resultStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  resultViewDetails: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resultViewDetailsText: {
    fontSize: 12,
    color: COLORS.accent,
    fontWeight: '500',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    minHeight: '50%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
  },
  modalCloseButton: {
    padding: 4,
  },
  modalLoadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  modalLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  modalContent: {
    flex: 1,
  },
  modalContentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  // Match Summary Header
  matchSummaryHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  matchSeasonName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  matchDateInfo: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  matchLocationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  matchLocationText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  // Final Score Card
  finalScoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    ...SHADOWS.small,
  },
  finalScoreTeam: {
    flex: 1,
    alignItems: 'center',
  },
  finalScoreTeamName: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  finalScoreTeamWinner: {
    fontWeight: '700',
    color: COLORS.accent,
  },
  winnerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '20',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    gap: 4,
  },
  winnerBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.warning,
    textTransform: 'uppercase',
  },
  finalScoreNumbers: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  finalScoreValue: {
    fontSize: 36,
    fontWeight: '700',
    color: COLORS.textSecondary,
    minWidth: 40,
    textAlign: 'center',
  },
  finalScoreValueWinner: {
    color: COLORS.accent,
  },
  finalScoreDivider: {
    fontSize: 28,
    color: COLORS.textMuted,
    marginHorizontal: 8,
  },
  // Match Status Card
  matchStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 20,
    gap: 8,
  },
  matchStatusConfirmed: {
    backgroundColor: COLORS.success + '15',
  },
  matchStatusPending: {
    backgroundColor: COLORS.warning + '15',
  },
  matchStatusText: {
    fontSize: 14,
    fontWeight: '600',
  },
  // Games Section
  gamesSection: {
    marginTop: 8,
  },
  gamesSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  gameCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accent,
  },
  gameHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  gameTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gameTypeText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
  },
  gameScoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  gameScoreText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
    minWidth: 20,
    textAlign: 'center',
  },
  gameScoreWinner: {
    color: COLORS.accent,
  },
  gameScoreDivider: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginHorizontal: 4,
  },
  gamePlayersRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gameTeamPlayers: {
    flex: 1,
  },
  gameTeamLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  gameVsDivider: {
    paddingHorizontal: 12,
    paddingTop: 24,
  },
  gameVsText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  playerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 8,
  },
  playerAvatarPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  playerAvatarText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.text,
  },
  playerDupr: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  setsBreakdown: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexWrap: 'wrap',
    gap: 8,
  },
  setsLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginRight: 4,
  },
  setScore: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  setScoreText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    minWidth: 16,
    textAlign: 'center',
  },
  setScoreWinner: {
    color: COLORS.accent,
  },
  setScoreDivider: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginHorizontal: 2,
  },
  noGamesCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    marginTop: 8,
  },
  noGamesText: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 8,
  },
  // Match Card Container (for assign button)
  matchCardContainer: {
    marginBottom: 4,
  },
  assignmentStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  assignmentStatusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  assignPlayersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginTop: 8,
    marginHorizontal: 4,
    gap: 6,
  },
  assignPlayersText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
  // Assign Modal Styles
  assignModalContainer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    minHeight: '50%',
  },
  assignModalContentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  assignMatchInfo: {
    alignItems: 'center',
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  assignMatchTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
  },
  assignMatchDate: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  assignSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  assignSectionSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 12,
    marginTop: -8,
  },
  assignedPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
  },
  assignedPlayerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  assignedPlayerName: {
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.text,
  },
  assignedPlayerStatus: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  assignedPlayerStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  noPlayersCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  noPlayersText: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 8,
  },
  noPlayersSubtext: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  availablePlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  availablePlayerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  availablePlayerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  availablePlayerAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  availablePlayerAvatarText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.accent,
  },
  availablePlayerName: {
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.text,
    flex: 1,
  },
  assignButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  assignButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
  // Roster view styles for assignment modal
  rosterPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rosterPlayerAssigned: {
    backgroundColor: COLORS.success + '10',
    borderColor: COLORS.success + '30',
  },
  rosterPlayerInfo: {
    flex: 1,
  },
  rosterStatusRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  rosterStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 4,
  },
  rosterStatusAvailable: {
    backgroundColor: COLORS.success,
  },
  rosterStatusMaybe: {
    backgroundColor: COLORS.warning,
  },
  rosterStatusUnavailable: {
    backgroundColor: COLORS.error,
  },
  rosterStatusAssigned: {
    backgroundColor: COLORS.accent,
  },
  rosterStatusPending: {
    backgroundColor: COLORS.textMuted,
  },
  rosterStatusText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Match Details Modal Styles
  matchDetailsModalContainer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    minHeight: '40%',
  },
  matchDetailsContentContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  matchDetailsInfo: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  matchDetailsTeams: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  matchDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  matchDetailsText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  attendingSection: {
    marginBottom: 20,
  },
  attendingSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  attendingPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
  },
  attendingPlayerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  attendingPlayerAvatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  attendingPlayerAvatarText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.accent,
  },
  attendingPlayerInfo: {
    flex: 1,
  },
  attendingPlayerName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  attendingStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 4,
  },
  attendingStatusConfirmed: {
    backgroundColor: COLORS.success,
  },
  attendingStatusPending: {
    backgroundColor: COLORS.warning,
  },
  attendingStatusText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.white,
  },
  noAttendingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  noAttendingText: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 8,
    marginBottom: 16,
  },
  assignFromDetailsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accent,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    gap: 6,
  },
  assignFromDetailsText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
  matchDetailsActions: {
    marginTop: 8,
  },
  viewLeagueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  viewLeagueButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
});
