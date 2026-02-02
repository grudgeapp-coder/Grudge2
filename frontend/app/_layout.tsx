import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/contexts/AuthContext';
import { TeamProvider } from '../src/contexts/TeamContext';
import { COLORS } from '../src/utils/constants';
import { usePushNotifications } from '../src/hooks/usePushNotifications';

// Wrapper component to use hooks
function PushNotificationHandler({ children }: { children: React.ReactNode }) {
  // This hook registers for push notifications and handles responses
  usePushNotifications();
  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <TeamProvider>
        <PushNotificationHandler>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: COLORS.background },
              animation: 'slide_from_right',
            }}
          />
        </PushNotificationHandler>
      </TeamProvider>
    </AuthProvider>
  );
}
