import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View, StyleSheet, Platform, TouchableOpacity, Image, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/utils/constants';
import TeamSelector from '../../src/components/TeamSelector';
import NotificationBell from '../../src/components/NotificationBell';
import { useAuth } from '../../src/contexts/AuthContext';
import { chatAPI } from '../../src/services/api';
// Push notifications will be initialized when user is authenticated
// import { usePushNotifications } from '../../src/hooks/usePushNotifications';

function ProfileAvatar() {
  const router = useRouter();
  const { user } = useAuth();
  
  const getInitials = (name: string) => {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <TouchableOpacity 
      style={styles.profileAvatarContainer}
      onPress={() => router.push('/profile')}
      activeOpacity={0.7}
    >
      {user?.picture ? (
        <Image source={{ uri: user.picture }} style={styles.profileAvatar} />
      ) : (
        <View style={styles.profileAvatarPlaceholder}>
          <Text style={styles.profileAvatarInitials}>
            {getInitials(user?.name || '')}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

// Hook to get total unread chat count
function useUnreadChatCount() {
  const { user, isAuthenticated } = useAuth();
  const [totalUnread, setTotalUnread] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    if (!user || !isAuthenticated) {
      setTotalUnread(0);
      return;
    }
    
    try {
      const data = await chatAPI.getUnreadCounts();
      setTotalUnread(data.total_unread || 0);
    } catch (error) {
      // Silently fail - don't log auth errors during initial load
    }
  }, [user, isAuthenticated]);

  useEffect(() => {
    fetchUnreadCount();
    // Poll every 30 seconds
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  return totalUnread;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const unreadChatCount = useUnreadChatCount();
  
  // Push notifications are initialized in the dashboard screen after auth
  // usePushNotifications();
  
  // Calculate proper tab bar height based on device safe area
  // Handles both iOS (home indicator) and Android (gesture navigation bar)
  const baseTabHeight = 60;
  const minBottomPadding = Platform.select({
    ios: 20,      // Minimum for iOS devices without home indicator
    android: 16,  // Minimum for Android devices without gesture nav
    default: 10,
  });
  
  // Use the larger of: device safe area inset OR minimum padding
  const bottomPadding = Math.max(insets.bottom, minBottomPadding);
  
  // Total tab bar height = base height + bottom padding
  const tabBarHeight = baseTabHeight + bottomPadding;

  return (
    <Tabs
      screenOptions={{
        tabBarStyle: {
          backgroundColor: COLORS.tabBarBackground,
          borderTopColor: COLORS.tabBarBorder,
          borderTopWidth: 1,
          height: tabBarHeight,
          paddingTop: 8,
          paddingBottom: bottomPadding,
          paddingHorizontal: 4,
        },
        tabBarActiveTintColor: COLORS.tabActive,
        tabBarInactiveTintColor: COLORS.tabInactive,
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarIconStyle: styles.tabBarIcon,
        tabBarItemStyle: styles.tabBarItem,
        headerStyle: {
          backgroundColor: COLORS.primary,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: COLORS.border,
          height: Platform.OS === 'ios' ? 100 : 70,
        },
        headerTintColor: COLORS.text,
        headerTitleStyle: styles.headerTitle,
        headerLeft: () => (
          <View style={styles.headerLeft}>
            <ProfileAvatar />
            <TeamSelector />
          </View>
        ),
        headerRight: () => (
          <View style={styles.headerRight}>
            <NotificationBell />
          </View>
        ),
        headerTitle: '',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <MaterialCommunityIcons name="view-dashboard" size={24} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="roster"
        options={{
          title: 'Roster',
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <MaterialCommunityIcons name="account-group" size={24} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="practices"
        options={{
          title: 'Practices',
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <MaterialCommunityIcons name="calendar-clock" size={24} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <MaterialCommunityIcons name="chat" size={24} color={color} />
              {unreadChatCount > 0 && (
                <View style={styles.chatBadge}>
                  <Text style={styles.chatBadgeText}>
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </Text>
                </View>
              )}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="league"
        options={{
          title: 'League',
          tabBarIcon: ({ color, size, focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <MaterialCommunityIcons name="trophy" size={24} color={color} />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tabBarIcon: {
    marginBottom: 0,
  },
  tabBarItem: {
    paddingVertical: 4,
  },
  iconWrapper: {
    width: 40,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  iconWrapperActive: {
    backgroundColor: COLORS.accentGlow,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 16,
    gap: 10,
  },
  headerRight: {
    marginRight: 16,
  },
  profileAvatarContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.accent,
  },
  profileAvatar: {
    width: '100%',
    height: '100%',
  },
  profileAvatarPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.accent + '30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileAvatarInitials: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.accent,
  },
  chatBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: COLORS.tabBarBackground,
  },
  chatBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: COLORS.white,
  },
});
