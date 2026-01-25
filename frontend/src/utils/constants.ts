export const COLORS = {
  primary: '#0A1929',
  primaryLight: '#1E3A5F',
  primaryDark: '#051221',
  accent: '#FF6B35',
  accentLight: '#FF8A5B',
  accentDark: '#E55A25',
  background: '#0A1929',
  surface: '#1E3A5F',
  surfaceLight: '#2A4A6F',
  text: '#FFFFFF',
  textSecondary: '#B0C4DE',
  textMuted: '#8899AA',
  success: '#4CAF50',
  warning: '#FFC107',
  error: '#F44336',
  border: '#2A4A6F',
  white: '#FFFFFF',
  black: '#000000',
};

export const ROLE_BADGES: Record<string, { icon: string; color: string }> = {
  Captain: { icon: 'star', color: '#FFD700' },
  'Co-Captain': { icon: 'star-half-full', color: '#C0C0C0' },
  Coach: { icon: 'whistle', color: '#FF6B35' },
  Player: { icon: 'account', color: '#4CAF50' },
  Coordinator: { icon: 'clipboard-account', color: '#2196F3' },
};

export const API_BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';
