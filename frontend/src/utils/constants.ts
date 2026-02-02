export const COLORS = {
  // Primary colors - Dark blue theme
  primary: '#0A1929',
  primaryLight: '#132F4C',
  primaryDark: '#001E3C',
  
  // Accent colors - Orange/Fire theme from logo
  accent: '#FF6B35',
  accentLight: '#FF8A5B',
  accentDark: '#E55A25',
  accentGlow: 'rgba(255, 107, 53, 0.3)',
  
  // Background and surface
  background: '#0A1929',
  surface: '#132F4C',
  surfaceLight: '#1A3A5C',
  surfaceElevated: '#1E4976',
  
  // Card gradients
  cardGradientStart: '#132F4C',
  cardGradientEnd: '#0A1929',
  
  // Text colors
  text: '#FFFFFF',
  textSecondary: '#B0C4DE',
  textMuted: '#6B8299',
  
  // Status colors
  success: '#00C853',
  successLight: '#69F0AE',
  warning: '#FFB300',
  warningLight: '#FFE57F',
  error: '#FF5252',
  errorLight: '#FF8A80',
  
  // Utility colors
  border: '#1E4976',
  borderLight: '#2A5A8A',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.6)',
  
  // Tab bar specific
  tabBarBackground: '#001E3C',
  tabBarBorder: '#132F4C',
  tabActive: '#FF6B35',
  tabInactive: '#6B8299',
};

// Helper to safely extract error message from API responses
export const getErrorMessage = (error: any, fallback: string = 'An error occurred'): string => {
  const detail = error?.response?.data?.detail;
  
  if (!detail) {
    return error?.message || fallback;
  }
  
  if (typeof detail === 'string') {
    return detail;
  }
  
  if (Array.isArray(detail)) {
    // Pydantic validation errors array
    return detail
      .map((e: any) => e.msg || e.message || 'Validation error')
      .join(', ');
  }
  
  if (typeof detail === 'object') {
    // Single error object
    return detail.msg || detail.message || fallback;
  }
  
  return fallback;
};

export const ROLE_BADGES: Record<string, { icon: string; color: string }> = {
  Captain: { icon: 'star', color: '#FFD700' },
  'Co-Captain': { icon: 'star-half-full', color: '#C0C0C0' },
  Coach: { icon: 'whistle', color: '#FF6B35' },
  Player: { icon: 'account', color: '#00C853' },
  Coordinator: { icon: 'clipboard-account', color: '#2196F3' },
};

export const SHADOWS = {
  small: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 2,
  },
  medium: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 4,
  },
  large: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.37,
    shadowRadius: 7.49,
    elevation: 8,
  },
  glow: {
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 10,
  },
};

export const API_BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

export const LOGO_URL = 'https://customer-assets.emergentagent.com/job_sportsquad-10/artifacts/zl2dyon8_Grudge%20Logo.png';
