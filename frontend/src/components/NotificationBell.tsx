import React, { useState, useEffect, useCallback } from 'react';
import { TouchableOpacity, View, Text, StyleSheet, Modal, FlatList, Platform, Alert, ScrollView, Image } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../utils/constants';
import { notificationsAPI, teamsAPI, leaguesAPI } from '../services/api';
import { Notification, JoinRequest, LeagueJoinRequest } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useTeam } from '../contexts/TeamContext';

export default function NotificationBell() {
  const { user } = useAuth();
  const { selectedTeam, teams, setSelectedTeam, refreshTeams } = useTeam();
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

  const handleNotificationPress = async (notification: Notification) => {
    // Mark as read
    await handleMarkRead(notification.notification_id);
    
    // Handle navigation based on notification type
    if (notification.type === 'join_request') {
      // Team join request - need to show approve/deny modal
      const teamId = notification.data?.team_id;
      if (teamId) {
        try {
          const requests = await teamsAPI.getJoinRequests(teamId);
          // Find the team name
          const team = teams.find(t => t.team_id === teamId);
          setTeamJoinRequests(requests.filter((r: JoinRequest) => r.status === 'pending'));
          setRequestTargetTeamId(teamId);
          setRequestTargetName(team?.name || 'Team');
          setShowTeamJoinRequests(true);
        } catch (error) {
          console.error('Failed to fetch team join requests:', error);
          Alert.alert('Error', 'Failed to load join requests');
        }
      }
    } else if (notification.type === 'league_join') {
      // League join request - need to show approve/deny modal
      const leagueId = notification.data?.league_id;
      if (leagueId) {
        try {
          const requests = await leaguesAPI.getJoinRequests(leagueId);
          // Fetch league name
          const league = await leaguesAPI.get(leagueId);
          setLeagueJoinRequests(requests.filter((r: LeagueJoinRequest) => r.status === 'pending'));
          setRequestTargetLeagueId(leagueId);
          setRequestTargetName(league?.name || 'League');
          setShowLeagueJoinRequests(true);
        } catch (error) {
          console.error('Failed to fetch league join requests:', error);
          Alert.alert('Error', 'Failed to load join requests');
        }
      }
    }
  };

  const handleRespondTeamRequest = async (request: JoinRequest, action: 'approve' | 'deny') => {
    if (!requestTargetTeamId) return;
    
    setLoading(true);
    try {
      await teamsAPI.respondJoinRequest(requestTargetTeamId, request.request_id, action);
      // Update local state
      setTeamJoinRequests(prev => prev.filter(r => r.request_id !== request.request_id));
      await refreshTeams();
      Alert.alert('Success', `Request ${action === 'approve' ? 'approved' : 'denied'}`);
      
      // Close modal if no more requests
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
      // Update local state
      setLeagueJoinRequests(prev => prev.filter(r => r.request_id !== request.request_id));
      Alert.alert('Success', `Request ${action === 'approve' ? 'approved' : 'denied'}`);
      
      // Close modal if no more requests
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
      case 'join_request':
        return 'account-plus';
      case 'practice':
        return 'calendar-clock';
      case 'chat':
        return 'chat';
      case 'match_assignment':
        return 'account-check';
      case 'match_result':
        return 'trophy';
      case 'league_join':
        return 'shield-account';
      default:
        return 'bell';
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

  const isActionableNotification = (type: string) => {
    return type === 'join_request' || type === 'league_join';
  };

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
                  <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllButton}>
                    <Text style={styles.markAllText}>Mark all read</Text>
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
                    <Text style={styles.notificationTime}>
                      {formatTime(item.created_at)}
                    </Text>
                    {isActionableNotification(item.type) && (
                      <View style={styles.actionHint}>
                        <Text style={styles.actionHintText}>Tap to review request</Text>
                        <MaterialCommunityIcons name="chevron-right" size={16} color={COLORS.accent} />
                      </View>
                    )}
                  </View>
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
    gap: 16,
  },
  markAllButton: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
  },
  markAllText: {
    color: COLORS.accent,
    fontSize: 14,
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
  notificationTime: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 4,
  },
  actionHint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 4,
  },
  actionHintText: {
    fontSize: 12,
    color: COLORS.accent,
    fontWeight: '500',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
    alignSelf: 'center',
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
});
