import { useState, useEffect, useRef } from 'react';
import { Platform, Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { authAPI } from '../services/api';

// Configure how notifications should be handled when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PushNotificationData {
  type?: string;
  team_id?: string;
  league_id?: string;
  match_id?: string;
  practice_id?: string;
  chat_id?: string;
  [key: string]: any;
}

export interface PushTokens {
  expoPushToken: string | null;
  fcmToken: string | null;
}

export function usePushNotifications() {
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  useEffect(() => {
    // Register for push notifications
    registerForPushNotificationsAsync().then(tokens => {
      if (tokens.expoPushToken) {
        setExpoPushToken(tokens.expoPushToken);
      }
      if (tokens.fcmToken) {
        setFcmToken(tokens.fcmToken);
      }
      // Send tokens to backend (send FCM token if available, otherwise Expo token)
      const tokenToSend = tokens.fcmToken || tokens.expoPushToken;
      if (tokenToSend) {
        authAPI.updatePushToken(tokenToSend, tokens.fcmToken ? 'fcm' : 'expo').catch(err => {
          console.log('Failed to update push token on server:', err);
        });
      }
    });

    // Listen for incoming notifications while app is foregrounded
    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      setNotification(notification);
      console.log('Notification received:', notification);
    });

    // Listen for user interaction with notification
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      handleNotificationResponse(response);
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  const handleNotificationResponse = (response: Notifications.NotificationResponse) => {
    const data = response.notification.request.content.data as PushNotificationData;
    console.log('Notification tapped with data:', data);

    // Navigate based on notification type
    if (data.type) {
      switch (data.type) {
        case 'chat_message':
          // Navigate to chat tab
          router.push('/(tabs)/chat');
          break;
        case 'practice_created':
        case 'practice_reminder':
          // Navigate to practices tab
          router.push('/(tabs)/practices');
          break;
        case 'match_scheduled':
        case 'match_assignment':
        case 'match_result':
        case 'score_confirmation':
          // Navigate to league tab
          router.push('/(tabs)/league');
          break;
        case 'join_request':
        case 'team_join':
          // Navigate to roster tab
          router.push('/(tabs)/roster');
          break;
        case 'league_join':
          // Navigate to league tab
          router.push('/(tabs)/league');
          break;
        default:
          // Default to dashboard
          router.push('/(tabs)');
      }
    }
  };

  return {
    expoPushToken,
    fcmToken,
    notification,
  };
}

async function registerForPushNotificationsAsync(): Promise<PushTokens> {
  const tokens: PushTokens = {
    expoPushToken: null,
    fcmToken: null,
  };

  // Push notifications only work on physical devices
  if (!Device.isDevice) {
    console.log('Push notifications require a physical device');
    return tokens;
  }

  // Check for Android-specific setup
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF8C42',
    });
  }

  // Check and request permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Failed to get push notification permissions');
    return tokens;
  }

  // Get the push tokens
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    
    // Get Expo Push Token (works with Expo's push service)
    if (projectId) {
      const expoTokenResponse = await Notifications.getExpoPushTokenAsync({
        projectId,
      });
      tokens.expoPushToken = expoTokenResponse.data;
      console.log('Expo Push Token:', tokens.expoPushToken);
    } else {
      // Fallback for development
      const expoTokenResponse = await Notifications.getExpoPushTokenAsync({});
      tokens.expoPushToken = expoTokenResponse.data;
      console.log('Expo Push Token (dev):', tokens.expoPushToken);
    }

    // Get native FCM token for Android (for direct FCM messaging)
    if (Platform.OS === 'android') {
      try {
        const fcmTokenResponse = await Notifications.getDevicePushTokenAsync();
        tokens.fcmToken = fcmTokenResponse.data as string;
        console.log('FCM Token:', tokens.fcmToken);
      } catch (fcmError) {
        console.log('Could not get FCM token (might be in development):', fcmError);
      }
    }
  } catch (error) {
    console.log('Error getting push tokens:', error);
  }

  return tokens;
}

// Helper function to schedule a local notification (for testing)
export async function scheduleLocalNotification(title: string, body: string, data?: PushNotificationData) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data || {},
      sound: true,
    },
    trigger: null, // Show immediately
  });
}
