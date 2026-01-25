import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { leaguesAPI, matchesAPI } from '../../src/services/api';
import { League, Season, Match, LeagueTeam } from '../../src/types';
import Button from '../../src/components/Button';
import Input from '../../src/components/Input';

export default function LeagueScreen() {
  const { user } = useAuth();
  const { selectedTeam } = useTeam();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedLeague, setSelectedLeague] = useState<League | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [showCreateLeagueModal, setShowCreateLeagueModal] = useState(false);
  const [showJoinLeagueModal, setShowJoinLeagueModal] = useState(false);
  const [showCreateSeasonModal, setShowCreateSeasonModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'standings' | 'matches'>('standings');

  // Form state
  const [leagueName, setLeagueName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [seasonName, setSeasonName] = useState('');
  const [roundsRobin, setRoundsRobin] = useState('1');
  const [doublesPerMatch, setDoublesPerMatch] = useState('3');
  const [singlesPerMatch, setSinglesPerMatch] = useState('2');
  const [pointsToWin, setPointsToWin] = useState('11');
  const [setsToWin, setSetsToWin] = useState('1'); // Best of X sets (1 = single set, 2 = best of 3, 3 = best of 5)

  const isAdmin = selectedTeam?.members.find(m => m.user_id === user?.user_id)?.is_admin ?? false;
  const isLeagueManager = selectedLeague?.manager_user_ids.includes(user?.user_id || '') ?? false;

  const fetchLeagues = useCallback(async () => {
    try {
      const data = await leaguesAPI.getAll();
      setLeagues(data);
      if (data.length > 0 && !selectedLeague) {
        setSelectedLeague(data[0]);
      }
    } catch (error) {
      console.error('Failed to fetch leagues:', error);
    }
  }, []);

  const fetchSeasons = useCallback(async () => {
    if (!selectedLeague) return;
    try {
      const data = await leaguesAPI.getSeasons(selectedLeague.league_id);
      setSeasons(data);
      
      // Fetch matches for active season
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

  useEffect(() => {
    fetchLeagues();
  }, [fetchLeagues]);

  useEffect(() => {
    if (selectedLeague) {
      fetchSeasons();
    }
  }, [selectedLeague, fetchSeasons]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchLeagues(), fetchSeasons()]);
    setRefreshing(false);
  };

  const handleCreateLeague = async () => {
    if (!leagueName.trim()) {
      Alert.alert('Error', 'Please enter a league name');
      return;
    }
    
    setLoading(true);
    try {
      const league = await leaguesAPI.create(leagueName.trim());
      await fetchLeagues();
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
      await leaguesAPI.createSeason(selectedLeague.league_id, {
        name: seasonName.trim(),
        rounds_robin: parseInt(roundsRobin) || 1,
        doubles_per_match: parseInt(doublesPerMatch) || 3,
        singles_per_match: parseInt(singlesPerMatch) || 2,
        points_to_win: parseInt(pointsToWin) || 11,
        sets_to_win: parseInt(setsToWin) || 1,
      });
      
      await Promise.all([fetchLeagues(), fetchSeasons()]);
      setShowCreateSeasonModal(false);
      resetSeasonForm();
      Alert.alert('Success', 'Season created!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create season');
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

  const resetSeasonForm = () => {
    setSeasonName('');
    setRoundsRobin('1');
    setDoublesPerMatch('3');
    setSinglesPerMatch('2');
    setPointsToWin('11');
    setSetsToWin('1');
  };

  const getMyAvailability = (match: Match) => {
    const isHome = selectedTeam?.team_id === match.home_team_id;
    const availabilities = isHome ? match.home_availability : match.away_availability;
    return availabilities.find(a => a.user_id === user?.user_id)?.status;
  };

  const sortedTeams = selectedLeague?.teams
    .slice()
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      return (b.points_for - b.points_against) - (a.points_for - a.points_against);
    }) ?? [];

  const renderStanding = ({ item, index }: { item: LeagueTeam; index: number }) => (
    <View style={styles.standingRow}>
      <Text style={styles.standingRank}>{index + 1}</Text>
      <Text style={styles.standingTeam}>{item.team_name}</Text>
      <Text style={styles.standingWins}>{item.wins}</Text>
      <Text style={styles.standingLosses}>{item.losses}</Text>
      <Text style={styles.standingPoints}>{item.points_for - item.points_against}</Text>
    </View>
  );

  const renderMatch = ({ item }: { item: Match }) => {
    const myAvailability = getMyAvailability(item);
    const isMyMatch = selectedTeam?.team_id === item.home_team_id || selectedTeam?.team_id === item.away_team_id;
    
    return (
      <TouchableOpacity
        style={styles.matchCard}
        onPress={() => setSelectedMatch(item)}
      >
        <View style={styles.matchTeams}>
          <Text style={[
            styles.matchTeamName,
            item.winner_team_id === item.home_team_id && styles.matchWinner,
          ]}>
            {item.home_team_name}
          </Text>
          <View style={styles.matchScore}>
            {item.status === 'confirmed' ? (
              <Text style={styles.matchScoreText}>
                {item.home_final_score} - {item.away_final_score}
              </Text>
            ) : (
              <Text style={styles.matchVs}>vs</Text>
            )}
          </View>
          <Text style={[
            styles.matchTeamName,
            item.winner_team_id === item.away_team_id && styles.matchWinner,
          ]}>
            {item.away_team_name}
          </Text>
        </View>
        
        {item.date && (
          <View style={styles.matchInfo}>
            <MaterialCommunityIcons name="calendar" size={14} color={COLORS.textMuted} />
            <Text style={styles.matchInfoText}>{item.date}</Text>
            {item.time && (
              <>
                <MaterialCommunityIcons name="clock" size={14} color={COLORS.textMuted} />
                <Text style={styles.matchInfoText}>{item.time}</Text>
              </>
            )}
          </View>
        )}
        
        {isMyMatch && item.status === 'scheduled' && (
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
                onPress={() => handleUpdateAvailability(item.match_id, status)}
              >
                <Text style={[
                  styles.availabilityButtonText,
                  myAvailability === status && styles.availabilityButtonTextActive,
                ]}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        
        <View style={styles.matchStatusBadge}>
          <Text style={styles.matchStatusText}>
            {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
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

        {/* Create League Modal */}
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

        {/* Join League Modal */}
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
          <Text style={styles.leagueName}>{selectedLeague?.name || 'League'}</Text>
          <Text style={styles.leagueTeams}>
            {selectedLeague?.teams.length || 0} teams
          </Text>
          {isLeagueManager && (
            <View style={styles.inviteCodeContainer}>
              <Text style={styles.inviteCodeLabel}>Invite Code:</Text>
              <Text style={styles.inviteCode}>{selectedLeague?.invite_code}</Text>
            </View>
          )}
        </View>

        {/* Season Info */}
        {activeSeason ? (
          <View style={styles.seasonCard}>
            <View style={styles.seasonHeader}>
              <Text style={styles.seasonName}>{activeSeason.name}</Text>
              <View style={styles.seasonBadge}>
                <Text style={styles.seasonBadgeText}>Active</Text>
              </View>
            </View>
            <Text style={styles.seasonInfo}>
              {activeSeason.doubles_per_match} doubles + {activeSeason.singles_per_match} singles per match
              {' '}| Games to {activeSeason.points_to_win}
              {activeSeason.sets_to_win && activeSeason.sets_to_win > 1 
                ? ` | Best of ${activeSeason.sets_to_win * 2 - 1} sets` 
                : ''}
            </Text>
          </View>
        ) : isLeagueManager ? (
          <TouchableOpacity
            style={styles.createSeasonButton}
            onPress={() => setShowCreateSeasonModal(true)}
          >
            <MaterialCommunityIcons name="plus" size={24} color={COLORS.accent} />
            <Text style={styles.createSeasonText}>Create Season</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.noSeasonCard}>
            <Text style={styles.noSeasonText}>No active season</Text>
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
        </View>

        {/* Content */}
        {activeTab === 'standings' ? (
          <View style={styles.standingsContainer}>
            <View style={styles.standingsHeader}>
              <Text style={styles.standingsHeaderRank}>#</Text>
              <Text style={styles.standingsHeaderTeam}>Team</Text>
              <Text style={styles.standingsHeaderStat}>W</Text>
              <Text style={styles.standingsHeaderStat}>L</Text>
              <Text style={styles.standingsHeaderStat}>+/-</Text>
            </View>
            {sortedTeams.map((team, index) => (
              <View key={team.team_id} style={styles.standingRow}>
                <Text style={styles.standingRank}>{index + 1}</Text>
                <Text style={styles.standingTeam}>{team.team_name}</Text>
                <Text style={styles.standingWins}>{team.wins}</Text>
                <Text style={styles.standingLosses}>{team.losses}</Text>
                <Text style={styles.standingPoints}>
                  {team.points_for - team.points_against > 0 ? '+' : ''}
                  {team.points_for - team.points_against}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.matchesContainer}>
            {matches.length > 0 ? (
              matches.map((match) => renderMatch({ item: match }))
            ) : (
              <View style={styles.emptyMatches}>
                <MaterialCommunityIcons name="calendar-blank" size={48} color={COLORS.textMuted} />
                <Text style={styles.emptyMatchesText}>No matches scheduled</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Create Season Modal */}
      <Modal visible={showCreateSeasonModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalScrollContent}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Create Season</Text>
              
              <Input
                label="Season Name"
                placeholder="e.g., Spring 2025"
                value={seasonName}
                onChangeText={setSeasonName}
              />
              
              <Input
                label="Rounds (times each team plays each other)"
                placeholder="1"
                value={roundsRobin}
                onChangeText={setRoundsRobin}
                keyboardType="number-pad"
              />
              
              <Input
                label="Doubles matches per game"
                placeholder="3"
                value={doublesPerMatch}
                onChangeText={setDoublesPerMatch}
                keyboardType="number-pad"
              />
              
              <Input
                label="Singles matches per game"
                placeholder="2"
                value={singlesPerMatch}
                onChangeText={setSinglesPerMatch}
                keyboardType="number-pad"
              />
              
              <Input
                label="Points to win"
                placeholder="11"
                value={pointsToWin}
                onChangeText={setPointsToWin}
                keyboardType="number-pad"
              />
              
              <Input
                label="Sets to win (1=single set, 2=best of 3, 3=best of 5)"
                placeholder="1"
                value={setsToWin}
                onChangeText={setSetsToWin}
                keyboardType="number-pad"
              />
              
              <View style={styles.modalButtons}>
                <Button
                  title="Cancel"
                  onPress={() => {
                    setShowCreateSeasonModal(false);
                    resetSeasonForm();
                  }}
                  variant="secondary"
                  style={{ flex: 1, marginRight: 8 }}
                />
                <Button
                  title="Create"
                  onPress={handleCreateSeason}
                  loading={loading}
                  style={{ flex: 1, marginLeft: 8 }}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Match Details Modal */}
      <Modal visible={!!selectedMatch} transparent animationType="slide">
        <View style={styles.matchModalContainer}>
          <View style={styles.matchModalHeader}>
            <Text style={styles.matchModalTitle}>Match Details</Text>
            <TouchableOpacity onPress={() => setSelectedMatch(null)}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          {selectedMatch && (
            <ScrollView style={styles.matchModalContent}>
              <View style={styles.matchDetailTeams}>
                <Text style={styles.matchDetailTeamName}>{selectedMatch.home_team_name}</Text>
                <Text style={styles.matchDetailVs}>vs</Text>
                <Text style={styles.matchDetailTeamName}>{selectedMatch.away_team_name}</Text>
              </View>
              
              {selectedMatch.date && (
                <View style={styles.matchDetailRow}>
                  <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
                  <Text style={styles.matchDetailText}>{selectedMatch.date}</Text>
                </View>
              )}
              
              {selectedMatch.time && (
                <View style={styles.matchDetailRow}>
                  <MaterialCommunityIcons name="clock" size={20} color={COLORS.accent} />
                  <Text style={styles.matchDetailText}>{selectedMatch.time}</Text>
                </View>
              )}
              
              {selectedMatch.location && (
                <View style={styles.matchDetailRow}>
                  <MaterialCommunityIcons name="map-marker" size={20} color={COLORS.accent} />
                  <Text style={styles.matchDetailText}>{selectedMatch.location}</Text>
                </View>
              )}
              
              {selectedMatch.status === 'confirmed' && (
                <View style={styles.matchResultSection}>
                  <Text style={styles.matchResultTitle}>Final Score</Text>
                  <View style={styles.matchFinalScore}>
                    <Text style={styles.matchFinalScoreText}>
                      {selectedMatch.home_final_score} - {selectedMatch.away_final_score}
                    </Text>
                  </View>
                  
                  {selectedMatch.games.length > 0 && (
                    <>
                      <Text style={styles.matchGamesTitle}>Individual Games</Text>
                      {selectedMatch.games.map((game, index) => (
                        <View key={game.game_id} style={styles.gameRow}>
                          <Text style={styles.gameType}>
                            {game.game_type.charAt(0).toUpperCase() + game.game_type.slice(1)} {index + 1}
                          </Text>
                          <Text style={styles.gameScore}>
                            {game.home_score} - {game.away_score}
                          </Text>
                        </View>
                      ))}
                    </>
                  )}
                </View>
              )}
            </ScrollView>
          )}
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
  leagueHeader: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  leagueName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  leagueTeams: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  inviteCodeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: COLORS.surface,
    padding: 12,
    borderRadius: 8,
  },
  inviteCodeLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginRight: 8,
  },
  inviteCode: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accent,
    letterSpacing: 2,
  },
  seasonCard: {
    margin: 20,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
  },
  seasonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seasonName: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  seasonBadge: {
    backgroundColor: COLORS.success + '30',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  seasonBadgeText: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: '600',
  },
  seasonInfo: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  createSeasonButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    margin: 20,
    padding: 16,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderStyle: 'dashed',
    gap: 8,
  },
  createSeasonText: {
    fontSize: 16,
    color: COLORS.accent,
    fontWeight: '500',
  },
  noSeasonCard: {
    margin: 20,
    padding: 24,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    alignItems: 'center',
  },
  noSeasonText: {
    fontSize: 16,
    color: COLORS.textMuted,
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: COLORS.accent,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.white,
  },
  standingsContainer: {
    margin: 20,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    overflow: 'hidden',
  },
  standingsHeader: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.primaryLight,
  },
  standingsHeaderRank: {
    width: 30,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  standingsHeaderTeam: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  standingsHeaderStat: {
    width: 40,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  standingRow: {
    flexDirection: 'row',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  standingRank: {
    width: 30,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
  standingTeam: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  standingWins: {
    width: 40,
    fontSize: 14,
    color: COLORS.success,
    textAlign: 'center',
  },
  standingLosses: {
    width: 40,
    fontSize: 14,
    color: COLORS.error,
    textAlign: 'center',
  },
  standingPoints: {
    width: 40,
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'center',
  },
  matchesContainer: {
    padding: 20,
  },
  matchCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  matchTeams: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  matchTeamName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
  },
  matchWinner: {
    color: COLORS.accent,
  },
  matchScore: {
    paddingHorizontal: 16,
  },
  matchScoreText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.accent,
  },
  matchVs: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  matchInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  matchInfoText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  availabilityButtons: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 8,
  },
  availabilityButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  availabilityButtonActive: {
    borderColor: 'transparent',
  },
  availabilityButtonGreen: {
    backgroundColor: COLORS.success,
  },
  availabilityButtonYellow: {
    backgroundColor: COLORS.warning,
  },
  availabilityButtonRed: {
    backgroundColor: COLORS.error,
  },
  availabilityButtonText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  availabilityButtonTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  matchStatusBadge: {
    alignSelf: 'flex-start',
    marginTop: 12,
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  matchStatusText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  emptyMatches: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyMatchesText: {
    fontSize: 16,
    color: COLORS.textMuted,
    marginTop: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 16,
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyActions: {
    marginTop: 32,
    width: '100%',
    maxWidth: 280,
    gap: 12,
  },
  emptyButton: {
    width: '100%',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalScrollContent: {
    flex: 1,
    width: '100%',
  },
  modalContent: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    marginVertical: 40,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 16,
  },
  matchModalContainer: {
    flex: 1,
    backgroundColor: COLORS.primary,
    marginTop: 50,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  matchModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  matchModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  matchModalContent: {
    padding: 20,
  },
  matchDetailTeams: {
    alignItems: 'center',
    marginBottom: 24,
  },
  matchDetailTeamName: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  matchDetailVs: {
    fontSize: 16,
    color: COLORS.textMuted,
    marginVertical: 8,
  },
  matchDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  matchDetailText: {
    fontSize: 16,
    color: COLORS.text,
  },
  matchResultSection: {
    marginTop: 24,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
  },
  matchResultTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  matchFinalScore: {
    alignItems: 'center',
    marginBottom: 16,
  },
  matchFinalScoreText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.accent,
  },
  matchGamesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  gameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  gameType: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  gameScore: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
});
