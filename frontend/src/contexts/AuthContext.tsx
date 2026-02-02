import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { authAPI } from '../services/api';
import { User } from '../types';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, duprRating?: number) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Check for existing session on mount
  useEffect(() => {
    checkExistingSession();
    handleDeepLink();
  }, []);

  const handleDeepLink = async () => {
    // Handle cold start
    const initialUrl = await Linking.getInitialURL();
    if (initialUrl) {
      processAuthUrl(initialUrl);
    }

    // Handle hot link
    const subscription = Linking.addEventListener('url', ({ url }) => {
      processAuthUrl(url);
    });

    // Web platform
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (hash.includes('session_id=')) {
        const sessionId = hash.split('session_id=')[1]?.split('&')[0];
        if (sessionId) {
          exchangeSessionId(sessionId);
          // Clean URL
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
    }

    return () => subscription.remove();
  };

  const processAuthUrl = (url: string) => {
    const sessionId = extractSessionId(url);
    if (sessionId) {
      exchangeSessionId(sessionId);
    }
  };

  const extractSessionId = (url: string): string | null => {
    // Check hash
    const hashMatch = url.match(/[#?]session_id=([^&]+)/);
    if (hashMatch) return hashMatch[1];
    
    // Check query params
    const queryMatch = url.match(/[?&]session_id=([^&#]+)/);
    if (queryMatch) return queryMatch[1];
    
    return null;
  };

  const exchangeSessionId = async (sessionId: string) => {
    try {
      setLoading(true);
      const userData = await authAPI.googleSession(sessionId);
      // Small delay to ensure token is saved
      await new Promise(resolve => setTimeout(resolve, 100));
      setUser({
        user_id: userData.user_id,
        email: userData.email,
        name: userData.name,
        picture: userData.picture,
      });
      setIsAuthenticated(true);
    } catch (error) {
      console.error('Failed to exchange session:', error);
      setIsAuthenticated(false);
    } finally {
      setLoading(false);
    }
  };

  const checkExistingSession = async () => {
    try {
      const token = await authAPI.getToken();
      if (token) {
        const userData = await authAPI.getMe();
        setUser(userData);
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Session check failed:', error);
      await authAPI.removeToken();
      setIsAuthenticated(false);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const userData = await authAPI.login(email, password);
      // Small delay to ensure token is saved before triggering team fetch
      await new Promise(resolve => setTimeout(resolve, 100));
      setUser({
        user_id: userData.user_id,
        email: userData.email,
        name: userData.name,
        picture: userData.picture,
      });
      setIsAuthenticated(true);
    } catch (error) {
      setIsAuthenticated(false);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const register = async (email: string, password: string, name: string, duprRating?: number) => {
    setLoading(true);
    try {
      const userData = await authAPI.register(email, password, name, duprRating);
      // Small delay to ensure token is saved before triggering team fetch
      await new Promise(resolve => setTimeout(resolve, 100));
      setUser({
        user_id: userData.user_id,
        email: userData.email,
        name: userData.name,
        picture: userData.picture,
        dupr_rating: userData.dupr_rating,
      });
      setIsAuthenticated(true);
    } catch (error) {
      setIsAuthenticated(false);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    const redirectUrl = Platform.OS === 'web'
      ? `${window.location.origin}/`
      : Linking.createURL('/');
    
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    
    if (Platform.OS === 'web') {
      window.location.href = authUrl;
    } else {
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      
      if (result.type === 'success' && result.url) {
        const sessionId = extractSessionId(result.url);
        if (sessionId) {
          await exchangeSessionId(sessionId);
        }
      }
    }
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    }
    setUser(null);
    setIsAuthenticated(false);
  };

  const refreshUser = useCallback(async () => {
    try {
      const userData = await authAPI.getMe();
      setUser(userData);
      setIsAuthenticated(true);
    } catch (error) {
      console.error('Failed to refresh user:', error);
      setIsAuthenticated(false);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, isAuthenticated, login, register, loginWithGoogle, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
