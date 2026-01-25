import React, { useState, useEffect } from 'react';
import { TouchableOpacity, View, Text, StyleSheet, Modal, FlatList, Platform, Alert } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../utils/constants';
import { notificationsAPI, teamsAPI, leaguesAPI } from '../services/api';
import { Notification, JoinRequest, LeagueJoinRequest } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useTeam } from '../contexts/TeamContext';

export default function NotificationBell() {
  const { user } = useAuth();
  const { selectedTeam, teams, setSelectedTeam } = useTeam();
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
                  onPress={() => handleMarkRead(item.notification_id)}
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
});
