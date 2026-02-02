import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, Dimensions, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, LOGO_URL, SHADOWS, getErrorMessage } from '../src/utils/constants';
import { useAuth } from '../src/contexts/AuthContext';
import Button from '../src/components/Button';
import Input from '../src/components/Input';

const { width } = Dimensions.get('window');

const FEATURES = [
  {
    icon: 'account-group',
    title: 'Team Management',
    description: 'Create and manage up to 5 teams with custom roles and invite codes',
  },
  {
    icon: 'calendar-clock',
    title: 'Practice Scheduling',
    description: 'Schedule practices and track attendance with real-time RSVPs',
  },
  {
    icon: 'chat',
    title: 'Team Chat',
    description: 'Stay connected with your team through instant messaging',
  },
  {
    icon: 'trophy',
    title: 'League Play',
    description: 'Manage leagues, seasons, matches, and track standings',
  },
];

export default function SplashScreen() {
  const { user, loading, login, register, loginWithGoogle } = useAuth();
  const [showAuth, setShowAuth] = useState(false);
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [duprRating, setDuprRating] = useState('');
  const [error, setError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (user && !loading) {
      router.replace('/(tabs)');
    }
  }, [user, loading]);

  const handleEmailAuth = async () => {
    setError('');
    setAuthLoading(true);
    
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        if (!name.trim()) {
          setError('Please enter your name');
          setAuthLoading(false);
          return;
        }
        const duprValue = duprRating ? parseFloat(duprRating) : undefined;
        await register(email, password, name, duprValue);
      }
      router.replace('/(tabs)');
    } catch (err: any) {
      // Handle different error formats
      const detail = err.response?.data?.detail;
      if (typeof detail === 'string') {
        setError(detail);
      } else if (Array.isArray(detail)) {
        // Pydantic validation errors
        setError(detail.map((e: any) => e.msg || e.message || 'Validation error').join(', '));
      } else if (detail && typeof detail === 'object') {
        // Single error object
        setError(detail.msg || detail.message || 'Authentication failed');
      } else {
        setError('Authentication failed');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await loginWithGoogle();
    } catch (err: any) {
      // Handle different error formats
      const detail = err.response?.data?.detail;
      if (typeof detail === 'string') {
        setError(detail);
      } else if (Array.isArray(detail)) {
        setError(detail.map((e: any) => e.msg || e.message || 'Validation error').join(', '));
      } else if (detail && typeof detail === 'object') {
        setError(detail.msg || detail.message || 'Google login failed');
      } else {
        setError('Google login failed');
      }
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    );
  }

  if (user) {
    return null;
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Hero Section */}
        <View style={styles.heroSection}>
          <View style={styles.logoContainer}>
            <Image
              source={{ uri: LOGO_URL }}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.appName}>GRUDGE</Text>
          <Text style={styles.tagline}>Sports Team Management</Text>
          <Text style={styles.subtitle}>
            Organize your team, schedule practices, manage leagues, and dominate the competition
          </Text>
        </View>

        {!showAuth ? (
          <>
            {/* Features Section */}
            <View style={styles.featuresSection}>
              {FEATURES.map((feature, index) => (
                <View key={index} style={styles.featureCard}>
                  <LinearGradient
                    colors={[COLORS.surfaceLight, COLORS.surface]}
                    style={styles.featureCardGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <View style={styles.featureIconContainer}>
                      <MaterialCommunityIcons
                        name={feature.icon as any}
                        size={28}
                        color={COLORS.accent}
                      />
                    </View>
                    <View style={styles.featureContent}>
                      <Text style={styles.featureTitle}>{feature.title}</Text>
                      <Text style={styles.featureDescription}>{feature.description}</Text>
                    </View>
                  </LinearGradient>
                </View>
              ))}
            </View>

            {/* CTA Section */}
            <View style={styles.ctaSection}>
              <Button
                title="Get Started"
                onPress={() => setShowAuth(true)}
                size="large"
                style={styles.ctaButton}
              />
              <Text style={styles.ctaSubtext}>Join thousands of sports teams worldwide</Text>
            </View>
          </>
        ) : (
          /* Auth Section */
          <View style={styles.authSection}>
            <View style={styles.authCard}>
              <Text style={styles.authTitle}>
                {isLogin ? 'Welcome Back' : 'Create Account'}
              </Text>

              {!isLogin && (
                <Input
                  label="Name"
                  placeholder="Enter your name"
                  value={name}
                  onChangeText={setName}
                  leftIcon={<MaterialCommunityIcons name="account" size={20} color={COLORS.textMuted} />}
                />
              )}

              {!isLogin && (
                <Input
                  label="DUPR Rating (Optional)"
                  placeholder="e.g., 3.5"
                  value={duprRating}
                  onChangeText={setDuprRating}
                  keyboardType="decimal-pad"
                  leftIcon={<MaterialCommunityIcons name="star" size={20} color={COLORS.textMuted} />}
                />
              )}

              <Input
                label="Email"
                placeholder="Enter your email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                leftIcon={<MaterialCommunityIcons name="email" size={20} color={COLORS.textMuted} />}
              />

              <Input
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                leftIcon={<MaterialCommunityIcons name="lock" size={20} color={COLORS.textMuted} />}
              />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Button
                title={isLogin ? 'Sign In' : 'Sign Up'}
                onPress={handleEmailAuth}
                loading={authLoading}
                style={styles.authButton}
              />

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              <Button
                title="Continue with Google"
                onPress={handleGoogleLogin}
                variant="outline"
                icon={<MaterialCommunityIcons name="google" size={20} color={COLORS.accent} style={{ marginRight: 8 }} />}
                style={styles.googleButton}
              />

              <View style={styles.switchAuth}>
                <Text style={styles.switchAuthText}>
                  {isLogin ? "Don't have an account? " : "Already have an account? "}
                </Text>
                <Text
                  style={styles.switchAuthLink}
                  onPress={() => {
                    setIsLogin(!isLogin);
                    setError('');
                  }}
                >
                  {isLogin ? 'Sign Up' : 'Sign In'}
                </Text>
              </View>

              <Button
                title="Back"
                onPress={() => setShowAuth(false)}
                variant="secondary"
                size="small"
                style={styles.backButton}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  heroSection: {
    alignItems: 'center',
    paddingTop: 32,
    paddingBottom: 24,
  },
  logoContainer: {
    width: 140,
    height: 140,
    marginBottom: 16,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  appName: {
    fontSize: 42,
    fontWeight: 'bold',
    color: COLORS.text,
    letterSpacing: 6,
  },
  tagline: {
    fontSize: 16,
    color: COLORS.accent,
    marginTop: 4,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 22,
    maxWidth: 300,
  },
  featuresSection: {
    marginTop: 16,
  },
  featureCard: {
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  featureCardGradient: {
    flexDirection: 'row',
    padding: 18,
    alignItems: 'center',
  },
  featureIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  featureContent: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 4,
  },
  featureDescription: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  ctaSection: {
    marginTop: 24,
    alignItems: 'center',
  },
  ctaButton: {
    width: '100%',
    maxWidth: 300,
  },
  ctaSubtext: {
    color: COLORS.textMuted,
    fontSize: 14,
    marginTop: 12,
  },
  authSection: {
    marginTop: 16,
  },
  authCard: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 24,
    padding: 24,
    ...SHADOWS.medium,
  },
  authTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 24,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  authButton: {
    marginTop: 8,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.textMuted,
    marginHorizontal: 16,
    fontSize: 14,
  },
  googleButton: {
    borderColor: COLORS.accent,
  },
  switchAuth: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
  switchAuthText: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  switchAuthLink: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  backButton: {
    marginTop: 16,
  },
});
