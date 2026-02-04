import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/contexts/AuthContext';
import { TeamProvider } from '../src/contexts/TeamContext';
import { COLORS } from '../src/utils/constants';

export default function RootLayout() {
  return (
    <AuthProvider>
      <TeamProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: COLORS.background },
            animation: 'slide_from_right',
          }}
        />
      </TeamProvider>
    </AuthProvider>
  );
}
