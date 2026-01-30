import React, { useState, useEffect, useCallback } from 'react';
import { TouchableOpacity, View, Text, StyleSheet, Modal, FlatList, Platform, Alert, ScrollView, Image, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../utils/constants';
import { notificationsAPI, teamsAPI, leaguesAPI, matchesAPI } from '../services/api';
import { Notification, JoinRequest, LeagueJoinRequest, MatchResult, MatchResultGame } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useTeam } from '../contexts/TeamContext';

export default function NotificationBell() {
  const { user } = useAuth();
  const { selectedTeam, teams, refreshTeams } = useTeam();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  const [pressed, setPressed] = useState(false);
  
  // Join request states
  const [showTeamJoinRequests, setShowTeamJoinRequests] = useState(false);
  const [showLeagueJoinRequests, setShowLeagueJoinRequests] = useState(false);
  const [teamJoinRequests, setTeamJoinRequests] = useState<JoinRequest[]>([]);
  const [leagueJoinRequests, setLeagueJoinRequests] = useState<LeagueJoinRequest[]>([]);
  const [requestTargetTeamId, setRequestTargetTeamId] = useState<string | null>(null);
  const [requestTargetLeagueId, setRequestTargetLeagueId] = useState<string | null>(null);
  const [requestTargetName, setRequestTargetName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  
  // Match availability modal
  const [showMatchAvailabilityModal, setShowMatchAvailabilityModal] = useState(false);
  const [selectedMatchForAvailability, setSelectedMatchForAvailability] = useState<any>(null);
  
  // Match results modal
  const [showMatchResultsModal, setShowMatchResultsModal] = useState(false);
  const [selectedMatchResult, setSelectedMatchResult] = useState<MatchResult | null>(null);
  const [loadingMatchResult, setLoadingMatchResult] = useState(false);

  useEffect(() => {
    if (user) {
      fetchNotifications();
      fetchUnreadCount();
      
      // Poll for new notifications
      const interval = setInterval(() => {
        fetchUnreadCount();
      }, 30000);
      
      return () => clearInterval(interval);
    }
  }, [user]);

  const fetchNotifications = async () => {
    try {
      const data = await notificationsAPI.getAll();
      setNotifications(data);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const data = await notificationsAPI.getUnreadCount();
      setUnreadCount(data.count);
    } catch (error) {
      console.error('Failed to fetch unread count:', error);
    }
  };

  const handleOpenModal = () => {
    setModalVisible(true);
    fetchNotifications();
  };

  const handleMarkRead = async (notificationId: string) => {
    try {
      await notificationsAPI.markRead(notificationId);
      setNotifications(prev =>
        prev.map(n => n.notification_id === notificationId ? { ...n, read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark as read:', error);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsAPI.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  };

  const handleClearRead = async () => {
    Alert.alert(
      'Clear Notifications',
      'Which notifications would you like to clear?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Read Only',
          onPress: async () => {
            try {
              await notificationsAPI.clearRead();
              setNotifications(prev => prev.filter(n => !n.read));
              Alert.alert('Success', 'Read notifications cleared');
            } catch (error) {
              console.error('Failed to clear notifications:', error);
            }
          }
        },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            try {
              await notificationsAPI.clearAll();
              setNotifications([]);
              setUnreadCount(0);
              Alert.alert('Success', 'All notifications cleared');
            } catch (error) {
              console.error('Failed to clear notifications:', error);
            }
          }
        }
      ]
    );
  };

  const handleDeleteNotification = async (notificationId: string) => {
    try {
      await notificationsAPI.delete(notificationId);
      setNotifications(prev => prev.filter(n => n.notification_id !== notificationId));
    } catch (error) {
      console.error('Failed to delete notification:', error);
    }
  };

  const handleSetMatchAvailability = async (matchId: string, status: 'available' | 'maybe' | 'unavailable') => {
    setLoading(true);
    try {
      await matchesAPI.updateAvailability(matchId, status);
      const statusText = status === 'available' ? 'Available' : status === 'maybe' ? 'Maybe' : 'Unavailable';
      Alert.alert('Success', `Your availability has been set to "${statusText}". View the League tab to see updated availability.`);
      setShowMatchAvailabilityModal(false);
      setSelectedMatchForAvailability(null);
      setModalVisible(false);
      // Navigate to league tab to show updated availability
      router.push('/(tabs)/league');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to set availability');
    } finally {
      setLoading(false);
    }
  };

  // Check if current user is assigned to this match
  const isUserAssigned = (match: any) => {
    if (!user) return false;
    const homeAssigned = (match.home_assignments || []).some((a: any) => a.user_id === user.user_id);
    const awayAssigned = (match.away_assignments || []).some((a: any) => a.user_id === user.user_id);
    return homeAssigned || awayAssigned;
  };

  // Confirm attendance for assigned match
  const handleConfirmAttendance = async (matchId: string) => {
    setLoading(true);
    try {
      await matchesAPI.confirmAssignment(matchId);
      Alert.alert('Success', "You've confirmed your attendance for this match!");
      setShowMatchAvailabilityModal(false);
      setSelectedMatchForAvailability(null);
      setModalVisible(false);
      router.push('/(tabs)/league');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to confirm attendance');
    } finally {
      setLoading(false);
    }
  };

  // Decline attendance for assigned match
  const handleDeclineAttendance = async (matchId: string) => {
    setLoading(true);
    try {
      await matchesAPI.declineAssignment(matchId);
      Alert.alert('Attendance Declined', "You've been removed from this match assignment.");
      setShowMatchAvailabilityModal(false);
      setSelectedMatchForAvailability(null);
      setModalVisible(false);
      router.push('/(tabs)/league');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to decline attendance');
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationPress = async (notification: Notification) => {
    // Mark as read first
    if (!notification.read) {
      await handleMarkRead(notification.notification_id);
    }
    
    const data = notification.data || {};
    
    // Handle navigation based on notification type
    switch (notification.type) {
      case 'join_request':
        // Team join request - show approve/deny modal
        const teamId = data.team_id;
        if (teamId) {
          try {
            const requests = await teamsAPI.getJoinRequests(teamId);
            const team = teams.find(t => t.team_id === teamId);
            setTeamJoinRequests(requests.filter((r: JoinRequest) => r.status === 'pending'));
            setRequestTargetTeamId(teamId);
            setRequestTargetName(team?.name || 'Team');
            setShowTeamJoinRequests(true);
          } catch (error) {
            Alert.alert('Error', 'Failed to load join requests');
          }
        }
        break;
        
      case 'league_join':
        // League join request - show approve/deny modal
        const leagueId = data.league_id;
        if (leagueId) {
          try {
            const requests = await leaguesAPI.getJoinRequests(leagueId);
            const league = await leaguesAPI.get(leagueId);
            setLeagueJoinRequests(requests.filter((r: LeagueJoinRequest) => r.status === 'pending'));
            setRequestTargetLeagueId(leagueId);
            setRequestTargetName(league?.name || 'League');
            setShowLeagueJoinRequests(true);
          } catch (error) {
            Alert.alert('Error', 'Failed to load join requests');
          }
        }
        break;
        
      case 'match_assignment':
        // Match scheduled or player assigned - show availability modal or navigate to league
        if (data.action === 'set_availability' || data.match_id) {
          try {
            const match = await matchesAPI.get(data.match_id);
            setSelectedMatchForAvailability(match);
            setShowMatchAvailabilityModal(true);
          } catch (error) {
            // If can't fetch match, just navigate to league tab
            setModalVisible(false);
            router.push('/(tabs)/league');
          }
        } else {
          setModalVisible(false);
          router.push('/(tabs)/league');
        }
        break;
        
      case 'match_result':
        // Match result - show match results modal
        if (data.match_id) {
          setLoadingMatchResult(true);
          setShowMatchResultsModal(true);
          try {
            const result = await matchesAPI.getMatchResult(data.match_id);
            setSelectedMatchResult(result);
          } catch (error) {
            console.error('Failed to fetch match result:', error);
            Alert.alert('Error', 'Failed to load match results');
            setShowMatchResultsModal(false);
          } finally {
            setLoadingMatchResult(false);
          }
        } else {
          // Fallback to league page if no match_id
          setModalVisible(false);
          router.push('/(tabs)/league');
        }
        break;
        
      case 'practice':
        // Practice notification - navigate to practices tab
        setModalVisible(false);
        router.push('/(tabs)/practices');
        break;
        
      case 'chat':
        // Chat notification - navigate to chat tab
        setModalVisible(false);
        router.push('/(tabs)/chat');
        break;
        
      default:
        // Default - just mark as read (already done above)
        break;
    }
  };

  const handleRespondTeamRequest = async (request: JoinRequest, action: 'approve' | 'deny') => {
    if (!requestTargetTeamId) return;
    
    setLoading(true);
    try {
      await teamsAPI.respondJoinRequest(requestTargetTeamId, request.request_id, action);
      setTeamJoinRequests(prev => prev.filter(r => r.request_id !== request.request_id));
      await refreshTeams();
      Alert.alert('Success', `Request ${action === 'approve' ? 'approved' : 'denied'}`);
      
      if (teamJoinRequests.length <= 1) {
        setShowTeamJoinRequests(false);
      }
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || `Failed to ${action} request`);
    } finally {
      setLoading(false);
    }
  };

  const handleRespondLeagueRequest = async (request: LeagueJoinRequest, action: 'approve' | 'deny') => {
    if (!requestTargetLeagueId) return;
    
    setLoading(true);
    try {
      await leaguesAPI.respondJoinRequest(requestTargetLeagueId, request.request_id, action);
      setLeagueJoinRequests(prev => prev.filter(r => r.request_id !== request.request_id));
      Alert.alert('Success', `Request ${action === 'approve' ? 'approved' : 'denied'}`);
      
      if (leagueJoinRequests.length <= 1) {
        setShowLeagueJoinRequests(false);
      }
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || `Failed to ${action} request`);
    } finally {
      setLoading(false);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'join_request': return 'account-plus';
      case 'practice': return 'calendar-clock';
      case 'chat': return 'chat';
      case 'match_assignment': return 'account-check';
      case 'match_result': return 'trophy';
      case 'league_join': return 'shield-account';
      default: return 'bell';
    }
  };

  const getActionLabel = (notification: Notification) => {
    switch (notification.type) {
      case 'join_request': return 'Review Request →';
      case 'league_join': return 'Review Request →';
      case 'match_assignment': 
        if (notification.data?.action === 'set_availability') return 'Set Availability →';
        return 'View Match →';
      case 'match_result': return 'View Results →';
      case 'practice': return 'View Practices →';
      case 'chat': return 'Open Chat →';
      default: return null;
    }
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const readNotificationsCount = notifications.filter(n => n.read).length;

  return (
    <>
      <TouchableOpacity
        style={[styles.bell, pressed && styles.bellPressed]}
        onPress={handleOpenModal}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        activeOpacity={1}
      >
        <MaterialCommunityIcons name="bell" size={24} color={COLORS.text} />
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Main Notifications Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Notifications</Text>
              <View style={styles.headerActions}>
                {unreadCount > 0 && (
                  <TouchableOpacity onPress={handleMarkAllRead} style={styles.headerButton}>
                    <Text style={styles.headerButtonText}>Mark all read</Text>
                  </TouchableOpacity>
                )}
                {readNotificationsCount > 0 && (
                  <TouchableOpacity onPress={handleClearRead} style={[styles.headerButton, styles.clearButton]}>
                    <MaterialCommunityIcons name="delete-sweep" size={18} color={COLORS.error} />
                    <Text style={[styles.headerButtonText, { color: COLORS.error }]}>Clear</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setModalVisible(false)}>
                  <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
                </TouchableOpacity>
              </View>
            </View>

            <FlatList
              data={notifications}
              keyExtractor={(item) => item.notification_id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.notificationItem, !item.read && styles.notificationUnread]}
                  onPress={() => handleNotificationPress(item)}
                >
                  <View style={[styles.iconContainer, !item.read && styles.iconContainerUnread]}>
                    <MaterialCommunityIcons
                      name={getNotificationIcon(item.type) as any}
                      size={24}
                      color={!item.read ? COLORS.accent : COLORS.textSecondary}
                    />
                  </View>
                  <View style={styles.notificationContent}>
                    <Text style={[styles.notificationTitle, !item.read && styles.notificationTitleUnread]}>
                      {item.title}
                    </Text>
                    <Text style={styles.notificationBody} numberOfLines={2}>
                      {item.body}
                    </Text>
                    <View style={styles.notificationFooter}>
                      <Text style={styles.notificationTime}>
                        {formatTime(item.created_at)}
                      </Text>
                      {getActionLabel(item) && (
                        <Text style={styles.actionLabel}>{getActionLabel(item)}</Text>
                      )}
                    </View>
                  </View>
                  {item.read && (
                    <TouchableOpacity 
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteNotification(item.notification_id)}
                    >
                      <MaterialCommunityIcons name="close" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  )}
                  {!item.read && <View style={styles.unreadDot} />}
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialCommunityIcons name="bell-off" size={48} color={COLORS.textMuted} />
                  <Text style={styles.emptyText}>No notifications</Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>

      {/* Match Availability Modal */}
      <Modal
        visible={showMatchAvailabilityModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMatchAvailabilityModal(false)}
      >
        <View style={styles.availabilityModalContainer}>
          <View style={styles.availabilityModalContent}>
            <View style={styles.availabilityModalHeader}>
              <Text style={styles.availabilityModalTitle}>
                {selectedMatchForAvailability && isUserAssigned(selectedMatchForAvailability) 
                  ? 'Confirm Attendance' 
                  : 'Set Your Availability'}
              </Text>
              <TouchableOpacity onPress={() => setShowMatchAvailabilityModal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            
            {selectedMatchForAvailability && (
              <View style={styles.matchDetails}>
                <Text style={styles.matchTeams}>
                  {selectedMatchForAvailability.home_team_name} vs {selectedMatchForAvailability.away_team_name}
                </Text>
                {selectedMatchForAvailability.date && (
                  <Text style={styles.matchDateTime}>
                    📅 {selectedMatchForAvailability.date} {selectedMatchForAvailability.time && `at ${selectedMatchForAvailability.time}`}
                  </Text>
                )}
                {selectedMatchForAvailability.location && (
                  <Text style={styles.matchLocation}>
                    📍 {selectedMatchForAvailability.location}
                  </Text>
                )}
                
                {isUserAssigned(selectedMatchForAvailability) ? (
                  <>
                    <Text style={styles.availabilityQuestion}>
                      You've been assigned to this match. Will you be there?
                    </Text>
                    
                    <View style={styles.confirmOptions}>
                      <TouchableOpacity
                        style={[styles.confirmOption, styles.confirmYes]}
                        onPress={() => handleConfirmAttendance(selectedMatchForAvailability.match_id)}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="check-circle" size={28} color={COLORS.white} />
                        <Text style={styles.confirmOptionText}>I'll Be There</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity
                        style={[styles.confirmOption, styles.confirmNo]}
                        onPress={() => handleDeclineAttendance(selectedMatchForAvailability.match_id)}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="close-circle" size={28} color={COLORS.white} />
                        <Text style={styles.confirmOptionText}>Can't Make It</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.availabilityQuestion}>Are you available for this match?</Text>
                    
                    <View style={styles.availabilityOptions}>
                      <TouchableOpacity
                        style={[styles.availabilityOption, styles.availableYes]}
                        onPress={() => handleSetMatchAvailability(selectedMatchForAvailability.match_id, 'available')}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="check-circle" size={28} color={COLORS.white} />
                        <Text style={styles.availabilityOptionText}>Available</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity
                        style={[styles.availabilityOption, styles.availableMaybe]}
                        onPress={() => handleSetMatchAvailability(selectedMatchForAvailability.match_id, 'maybe')}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="help-circle" size={28} color={COLORS.white} />
                        <Text style={styles.availabilityOptionText}>Maybe</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity
                        style={[styles.availabilityOption, styles.availableNo]}
                        onPress={() => handleSetMatchAvailability(selectedMatchForAvailability.match_id, 'unavailable')}
                        disabled={loading}
                      >
                        <MaterialCommunityIcons name="close-circle" size={28} color={COLORS.white} />
                        <Text style={styles.availabilityOptionText}>Can't Make It</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Team Join Requests Modal */}
      <Modal
        visible={showTeamJoinRequests}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTeamJoinRequests(false)}
      >
        <View style={styles.requestModalContainer}>
          <View style={styles.requestModalContent}>
            <View style={styles.requestModalHeader}>
              <View>
                <Text style={styles.requestModalTitle}>Join Requests</Text>
                <Text style={styles.requestModalSubtitle}>{requestTargetName}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowTeamJoinRequests(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.requestList}>
              {teamJoinRequests.map((request) => (
                <View key={request.request_id} style={styles.requestCard}>
                  <View style={styles.requestInfo}>
                    {request.user_picture ? (
                      <Image source={{ uri: request.user_picture }} style={styles.requestAvatar} />
                    ) : (
                      <View style={styles.requestAvatarPlaceholder}>
                        <MaterialCommunityIcons name="account" size={28} color={COLORS.accent} />
                      </View>
                    )}
                    <View style={styles.requestDetails}>
                      <Text style={styles.requestName}>{request.user_name}</Text>
                      <Text style={styles.requestDate}>
                        Requested {formatTime(request.created_at)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.requestActions}>
                    <TouchableOpacity
                      style={[styles.requestButton, styles.approveButton]}
                      onPress={() => handleRespondTeamRequest(request, 'approve')}
                      disabled={loading}
                    >
                      <MaterialCommunityIcons name="check" size={22} color={COLORS.white} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.requestButton, styles.denyButton]}
                      onPress={() => handleRespondTeamRequest(request, 'deny')}
                      disabled={loading}
                    >
                      <MaterialCommunityIcons name="close" size={22} color={COLORS.white} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              {teamJoinRequests.length === 0 && (
                <View style={styles.noRequestsContainer}>
                  <MaterialCommunityIcons name="account-check" size={48} color={COLORS.textMuted} />
                  <Text style={styles.noRequestsText}>No pending requests</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* League Join Requests Modal */}
      <Modal
        visible={showLeagueJoinRequests}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLeagueJoinRequests(false)}
      >
        <View style={styles.requestModalContainer}>
          <View style={styles.requestModalContent}>
            <View style={styles.requestModalHeader}>
              <View>
                <Text style={styles.requestModalTitle}>League Join Requests</Text>
                <Text style={styles.requestModalSubtitle}>{requestTargetName}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowLeagueJoinRequests(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.requestList}>
              {leagueJoinRequests.map((request) => (
                <View key={request.request_id} style={styles.requestCard}>
                  <View style={styles.requestInfo}>
                    <View style={styles.requestAvatarPlaceholder}>
                      <MaterialCommunityIcons name="account-group" size={28} color={COLORS.accent} />
                    </View>
                    <View style={styles.requestDetails}>
                      <Text style={styles.requestName}>{request.team_name}</Text>
                      <Text style={styles.requestDate}>
                        Team wants to join • {formatTime(request.created_at)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.requestActions}>
                    <TouchableOpacity
                      style={[styles.requestButton, styles.approveButton]}
                      onPress={() => handleRespondLeagueRequest(request, 'approve')}
                      disabled={loading}
                    >
                      <MaterialCommunityIcons name="check" size={22} color={COLORS.white} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.requestButton, styles.denyButton]}
                      onPress={() => handleRespondLeagueRequest(request, 'deny')}
                      disabled={loading}
                    >
                      <MaterialCommunityIcons name="close" size={22} color={COLORS.white} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              {leagueJoinRequests.length === 0 && (
                <View style={styles.noRequestsContainer}>
                  <MaterialCommunityIcons name="shield-check" size={48} color={COLORS.textMuted} />
                  <Text style={styles.noRequestsText}>No pending requests</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Match Results Modal */}
      <Modal
        visible={showMatchResultsModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowMatchResultsModal(false);
          setSelectedMatchResult(null);
        }}
      >
        <View style={styles.matchResultsModalContainer}>
          <View style={styles.matchResultsModalContent}>
            <View style={styles.matchResultsModalHeader}>
              <Text style={styles.matchResultsModalTitle}>Match Results</Text>
              <TouchableOpacity 
                onPress={() => {
                  setShowMatchResultsModal(false);
                  setSelectedMatchResult(null);
                }}
              >
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {loadingMatchResult ? (
              <View style={styles.matchResultsLoading}>
                <ActivityIndicator size="large" color={COLORS.accent} />
                <Text style={styles.matchResultsLoadingText}>Loading match details...</Text>
              </View>
            ) : selectedMatchResult ? (
              <ScrollView 
                style={styles.matchResultsBody}
                contentContainerStyle={styles.matchResultsBodyContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Season/Date info */}
                <View style={styles.matchResultsHeader}>
                  <Text style={styles.matchResultsSeasonName}>
                    {selectedMatchResult.season_name || 'League Match'}
                  </Text>
                  {selectedMatchResult.date && (
                    <Text style={styles.matchResultsDateInfo}>
                      {selectedMatchResult.date} {selectedMatchResult.time ? `at ${selectedMatchResult.time}` : ''}
                    </Text>
                  )}
                  {selectedMatchResult.location && (
                    <View style={styles.matchResultsLocation}>
                      <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.textMuted} />
                      <Text style={styles.matchResultsLocationText}>{selectedMatchResult.location}</Text>
                    </View>
                  )}
                </View>

                {/* Final Score */}
                <View style={styles.matchResultsFinalScore}>
                  <View style={styles.matchResultsTeam}>
                    <Text 
                      style={[
                        styles.matchResultsTeamName,
                        selectedMatchResult.winner_team_id === selectedMatchResult.home_team_id && styles.matchResultsWinnerText
                      ]}
                      numberOfLines={2}
                    >
                      {selectedMatchResult.home_team_name}
                    </Text>
                    {selectedMatchResult.winner_team_id === selectedMatchResult.home_team_id && (
                      <View style={styles.matchResultsWinnerBadge}>
                        <MaterialCommunityIcons name="trophy" size={12} color={COLORS.warning} />
                        <Text style={styles.matchResultsWinnerBadgeText}>Winner</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.matchResultsScoreNumbers}>
                    <Text style={[
                      styles.matchResultsScoreValue,
                      selectedMatchResult.winner_team_id === selectedMatchResult.home_team_id && styles.matchResultsWinnerScore
                    ]}>
                      {selectedMatchResult.home_final_score}
                    </Text>
                    <Text style={styles.matchResultsScoreDivider}>-</Text>
                    <Text style={[
                      styles.matchResultsScoreValue,
                      selectedMatchResult.winner_team_id === selectedMatchResult.away_team_id && styles.matchResultsWinnerScore
                    ]}>
                      {selectedMatchResult.away_final_score}
                    </Text>
                  </View>
                  <View style={styles.matchResultsTeam}>
                    <Text 
                      style={[
                        styles.matchResultsTeamName,
                        selectedMatchResult.winner_team_id === selectedMatchResult.away_team_id && styles.matchResultsWinnerText
                      ]}
                      numberOfLines={2}
                    >
                      {selectedMatchResult.away_team_name}
                    </Text>
                    {selectedMatchResult.winner_team_id === selectedMatchResult.away_team_id && (
                      <View style={styles.matchResultsWinnerBadge}>
                        <MaterialCommunityIcons name="trophy" size={12} color={COLORS.warning} />
                        <Text style={styles.matchResultsWinnerBadgeText}>Winner</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Status Badge */}
                <View style={[
                  styles.matchResultsStatusBadge,
                  selectedMatchResult.score_confirmed ? styles.matchResultsStatusConfirmed : styles.matchResultsStatusPending
                ]}>
                  <MaterialCommunityIcons 
                    name={selectedMatchResult.score_confirmed ? "check-circle" : "clock-outline"} 
                    size={16} 
                    color={selectedMatchResult.score_confirmed ? COLORS.success : COLORS.warning} 
                  />
                  <Text style={[
                    styles.matchResultsStatusText,
                    { color: selectedMatchResult.score_confirmed ? COLORS.success : COLORS.warning }
                  ]}>
                    {selectedMatchResult.score_confirmed ? 'Score Confirmed' : 'Awaiting Confirmation'}
                  </Text>
                </View>

                {/* Games Breakdown */}
                {selectedMatchResult.games && selectedMatchResult.games.length > 0 ? (
                  <View style={styles.matchResultsGamesSection}>
                    <Text style={styles.matchResultsGamesSectionTitle}>Games Breakdown</Text>
                    {selectedMatchResult.games.map((game: MatchResultGame, index: number) => (
                      <View key={game.game_id || index} style={styles.matchResultsGameCard}>
                        <View style={styles.matchResultsGameHeader}>
                          <View style={styles.matchResultsGameTypeBadge}>
                            <MaterialCommunityIcons 
                              name={game.game_type === 'doubles' ? 'account-group' : 'account'} 
                              size={14} 
                              color={COLORS.accent} 
                            />
                            <Text style={styles.matchResultsGameTypeText}>
                              {game.game_type === 'doubles' ? 'Doubles' : 'Singles'} #{index + 1}
                            </Text>
                          </View>
                          <View style={styles.matchResultsGameScoreBadge}>
                            <Text style={[
                              styles.matchResultsGameScoreText,
                              game.home_score > game.away_score && styles.matchResultsGameScoreWinner
                            ]}>
                              {game.home_score}
                            </Text>
                            <Text style={styles.matchResultsGameScoreDivider}>-</Text>
                            <Text style={[
                              styles.matchResultsGameScoreText,
                              game.away_score > game.home_score && styles.matchResultsGameScoreWinner
                            ]}>
                              {game.away_score}
                            </Text>
                          </View>
                        </View>
                        
                        <View style={styles.matchResultsPlayersRow}>
                          <View style={styles.matchResultsTeamPlayers}>
                            <Text style={styles.matchResultsTeamLabel}>{selectedMatchResult.home_team_name}</Text>
                            {game.home_players.map((player, pIdx) => (
                              <View key={player.user_id || pIdx} style={styles.matchResultsPlayerRow}>
                                {player.picture ? (
                                  <Image source={{ uri: player.picture }} style={styles.matchResultsPlayerAvatar} />
                                ) : (
                                  <View style={styles.matchResultsPlayerAvatarPlaceholder}>
                                    <Text style={styles.matchResultsPlayerAvatarText}>
                                      {player.name?.charAt(0)?.toUpperCase() || '?'}
                                    </Text>
                                  </View>
                                )}
                                <Text style={styles.matchResultsPlayerName} numberOfLines={1}>{player.name}</Text>
                              </View>
                            ))}
                          </View>
                          
                          <View style={styles.matchResultsVsDivider}>
                            <Text style={styles.matchResultsVsText}>VS</Text>
                          </View>
                          
                          <View style={styles.matchResultsTeamPlayers}>
                            <Text style={styles.matchResultsTeamLabel}>{selectedMatchResult.away_team_name}</Text>
                            {game.away_players.map((player, pIdx) => (
                              <View key={player.user_id || pIdx} style={styles.matchResultsPlayerRow}>
                                {player.picture ? (
                                  <Image source={{ uri: player.picture }} style={styles.matchResultsPlayerAvatar} />
                                ) : (
                                  <View style={styles.matchResultsPlayerAvatarPlaceholder}>
                                    <Text style={styles.matchResultsPlayerAvatarText}>
                                      {player.name?.charAt(0)?.toUpperCase() || '?'}
                                    </Text>
                                  </View>
                                )}
                                <Text style={styles.matchResultsPlayerName} numberOfLines={1}>{player.name}</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.matchResultsNoGames}>
                    <MaterialCommunityIcons name="information-outline" size={24} color={COLORS.textMuted} />
                    <Text style={styles.matchResultsNoGamesText}>No detailed game scores available</Text>
                  </View>
                )}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bell: {
    padding: 8,
    borderRadius: 8,
  },
  bellPressed: {
    backgroundColor: COLORS.surfaceLight,
    transform: [{ scale: 0.95 }],
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    flex: 1,
    backgroundColor: COLORS.primary,
    marginTop: Platform.OS === 'ios' ? 50 : 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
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
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    gap: 4,
  },
  headerButtonText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '500',
  },
  clearButton: {
    backgroundColor: COLORS.error + '20',
  },
  notificationItem: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.primary,
  },
  notificationUnread: {
    backgroundColor: COLORS.surface,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconContainerUnread: {
    backgroundColor: COLORS.primaryLight,
  },
  notificationContent: {
    flex: 1,
  },
  notificationTitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  notificationTitleUnread: {
    color: COLORS.text,
    fontWeight: '600',
  },
  notificationBody: {
    color: COLORS.textMuted,
    fontSize: 14,
    marginTop: 2,
  },
  notificationFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  notificationTime: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  actionLabel: {
    fontSize: 12,
    color: COLORS.accent,
    fontWeight: '600',
  },
  deleteBtn: {
    padding: 8,
    marginLeft: 8,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
    alignSelf: 'center',
    marginLeft: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 16,
    marginTop: 12,
  },
  // Match Availability Modal
  availabilityModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  availabilityModalContent: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    width: '100%',
    maxWidth: 400,
  },
  availabilityModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  availabilityModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  matchDetails: {
    padding: 20,
  },
  matchTeams: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  matchDateTime: {
    fontSize: 14,
    color: COLORS.accent,
    textAlign: 'center',
    marginBottom: 4,
  },
  matchLocation: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  availabilityQuestion: {
    fontSize: 15,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 16,
  },
  availabilityOptions: {
    gap: 12,
  },
  availabilityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 10,
  },
  availableYes: {
    backgroundColor: COLORS.success,
  },
  availableMaybe: {
    backgroundColor: COLORS.warning,
  },
  availableNo: {
    backgroundColor: COLORS.error,
  },
  availabilityOptionText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Confirm Attendance Options (for assigned players)
  confirmOptions: {
    flexDirection: 'row',
    gap: 12,
  },
  confirmOption: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    borderRadius: 12,
    gap: 8,
  },
  confirmYes: {
    backgroundColor: COLORS.success,
  },
  confirmNo: {
    backgroundColor: COLORS.error,
  },
  confirmOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
    textAlign: 'center',
  },
  // Request Modal Styles
  requestModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  requestModalContent: {
    flex: 1,
    backgroundColor: COLORS.primary,
    marginTop: Platform.OS === 'ios' ? 100 : 60,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  requestModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  requestModalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '600',
  },
  requestModalSubtitle: {
    color: COLORS.accent,
    fontSize: 14,
    marginTop: 4,
  },
  requestList: {
    flex: 1,
    padding: 16,
  },
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  requestInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  requestAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
  },
  requestAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  requestDetails: {
    flex: 1,
  },
  requestName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  requestDate: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  requestButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  approveButton: {
    backgroundColor: COLORS.success,
  },
  denyButton: {
    backgroundColor: COLORS.error,
  },
  noRequestsContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  noRequestsText: {
    color: COLORS.textMuted,
    fontSize: 16,
    marginTop: 12,
  },
  // Match Results Modal Styles
  matchResultsModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  matchResultsModalContent: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    minHeight: '50%',
  },
  matchResultsModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  matchResultsModalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
  },
  matchResultsLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  matchResultsLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  matchResultsBody: {
    flex: 1,
  },
  matchResultsBodyContent: {
    padding: 20,
    paddingBottom: 40,
  },
  matchResultsHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  matchResultsSeasonName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
    textTransform: 'uppercase',
  },
  matchResultsDateInfo: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  matchResultsLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  matchResultsLocationText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  matchResultsFinalScore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  matchResultsTeam: {
    flex: 1,
    alignItems: 'center',
  },
  matchResultsTeamName: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  matchResultsWinnerText: {
    fontWeight: '700',
    color: COLORS.accent,
  },
  matchResultsWinnerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '20',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    gap: 4,
  },
  matchResultsWinnerBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.warning,
    textTransform: 'uppercase',
  },
  matchResultsScoreNumbers: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  matchResultsScoreValue: {
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.textSecondary,
    minWidth: 36,
    textAlign: 'center',
  },
  matchResultsWinnerScore: {
    color: COLORS.accent,
  },
  matchResultsScoreDivider: {
    fontSize: 24,
    color: COLORS.textMuted,
    marginHorizontal: 6,
  },
  matchResultsStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 10,
    marginBottom: 20,
    gap: 6,
  },
  matchResultsStatusConfirmed: {
    backgroundColor: COLORS.success + '15',
  },
  matchResultsStatusPending: {
    backgroundColor: COLORS.warning + '15',
  },
  matchResultsStatusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  matchResultsGamesSection: {
    marginTop: 8,
  },
  matchResultsGamesSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  matchResultsGameCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accent,
  },
  matchResultsGameHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  matchResultsGameTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matchResultsGameTypeText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
  },
  matchResultsGameScoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  matchResultsGameScoreText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
    minWidth: 18,
    textAlign: 'center',
  },
  matchResultsGameScoreWinner: {
    color: COLORS.accent,
  },
  matchResultsGameScoreDivider: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginHorizontal: 4,
  },
  matchResultsPlayersRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  matchResultsTeamPlayers: {
    flex: 1,
  },
  matchResultsTeamLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  matchResultsVsDivider: {
    paddingHorizontal: 10,
    paddingTop: 20,
  },
  matchResultsVsText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  matchResultsPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  matchResultsPlayerAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 8,
  },
  matchResultsPlayerAvatarPlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  matchResultsPlayerAvatarText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
  },
  matchResultsPlayerName: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.text,
    flex: 1,
  },
  matchResultsNoGames: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    marginTop: 8,
  },
  matchResultsNoGamesText: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 8,
  },
});
