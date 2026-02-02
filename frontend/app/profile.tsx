import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Platform,
  KeyboardAvoidingView,
  Modal,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { COLORS, SHADOWS, LOGO_URL } from '../src/utils/constants';
import { useAuth } from '../src/contexts/AuthContext';
import Button from '../src/components/Button';
import Input from '../src/components/Input';
import api from '../src/services/api';

// Skill level options
const SKILL_LEVELS = [
  { value: '', label: 'Not Set' },
  { value: 'Beginner', label: 'Beginner' },
  { value: 'Intermediate', label: 'Intermediate' },
  { value: 'Advanced', label: 'Advanced' },
  { value: 'Pro', label: 'Pro' },
  { value: '0', label: '0.0' },
  { value: '0.5', label: '0.5' },
  { value: '1', label: '1.0' },
  { value: '1.5', label: '1.5' },
  { value: '2', label: '2.0' },
  { value: '2.5', label: '2.5' },
  { value: '3', label: '3.0' },
  { value: '3.5', label: '3.5' },
  { value: '4', label: '4.0' },
  { value: '4.5', label: '4.5' },
  { value: '5', label: '5.0' },
  { value: '5.5', label: '5.5' },
  { value: '6', label: '6.0' },
  { value: '6.5', label: '6.5' },
  { value: '7', label: '7.0' },
  { value: '7.5', label: '7.5' },
  { value: '8', label: '8.0' },
  { value: '8.5', label: '8.5' },
  { value: '9', label: '9.0' },
  { value: '9.5', label: '9.5' },
  { value: '10', label: '10.0' },
];

export default function ProfileScreen() {
  const { user, logout, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState('');
  const [skillLevel, setSkillLevel] = useState('');
  const [showSkillPicker, setShowSkillPicker] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(user?.picture || null);
  const [loading, setLoading] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const response = await api.get('/auth/me');
      setName(response.data.name || '');
      setPhone(response.data.phone || '');
      // Handle both numeric and string skill levels
      const rating = response.data.dupr_rating;
      if (rating !== null && rating !== undefined) {
        setSkillLevel(rating.toString());
      } else {
        setSkillLevel('');
      }
      setProfileImage(response.data.picture || null);
    } catch (error) {
      console.error('Failed to fetch profile:', error);
    }
  };

  const getSkillLevelDisplay = () => {
    if (!skillLevel) return 'Not Set';
    const found = SKILL_LEVELS.find(s => s.value === skillLevel);
    return found ? found.label : skillLevel;
  };

  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please allow access to your photo library to change your profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      const base64Image = `data:image/jpeg;base64,${result.assets[0].base64}`;
      setProfileImage(base64Image);
      setHasChanges(true);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Name is required');
      return;
    }

    setLoading(true);
    try {
      // Convert skill level to a value the backend can store
      // For numeric values, parse as float; for text values, store as string
      let skillValue: number | string | null = null;
      if (skillLevel) {
        const numValue = parseFloat(skillLevel);
        skillValue = isNaN(numValue) ? skillLevel : numValue;
      }
      
      await api.put('/auth/profile', {
        name: name.trim(),
        phone: phone.trim() || null,
        picture: profileImage,
        dupr_rating: skillValue,
      });
      
      await refreshUser();
      setHasChanges(false);
      Alert.alert('Success', 'Profile updated successfully');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to log out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/');
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'Are you sure you want to permanently delete your account? This action cannot be undone. All your data, team memberships, and match history will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: () => {
            // Second confirmation
            Alert.alert(
              'Final Confirmation',
              'Type DELETE to confirm account deletion.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'I Understand, Delete',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      setLoading(true);
                      await api.delete('/auth/account');
                      await logout();
                      Alert.alert('Account Deleted', 'Your account has been permanently deleted.');
                      router.replace('/');
                    } catch (error: any) {
                      Alert.alert('Error', error.response?.data?.detail || 'Failed to delete account');
                    } finally {
                      setLoading(false);
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView 
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => router.back()}
            >
              <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Profile Settings</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Profile Picture */}
          <View style={styles.profileSection}>
            <TouchableOpacity 
              style={styles.avatarContainer}
              onPress={handlePickImage}
            >
              {profileImage ? (
                <Image 
                  source={{ uri: profileImage }} 
                  style={styles.avatar}
                />
              ) : (
                <LinearGradient
                  colors={[COLORS.surfaceLight, COLORS.surface]}
                  style={styles.avatarPlaceholder}
                >
                  <MaterialCommunityIcons name="account" size={60} color={COLORS.accent} />
                </LinearGradient>
              )}
              <View style={styles.editBadge}>
                <MaterialCommunityIcons name="camera" size={16} color={COLORS.white} />
              </View>
            </TouchableOpacity>
            <Text style={styles.editPhotoText}>Tap to change photo</Text>
          </View>

          {/* Form */}
          <View style={styles.formSection}>
            <Input
              label="Name"
              placeholder="Enter your name"
              value={name}
              onChangeText={(text) => {
                setName(text);
                setHasChanges(true);
              }}
              leftIcon={<MaterialCommunityIcons name="account" size={20} color={COLORS.textMuted} />}
            />

            <Input
              label="Email"
              placeholder="Email"
              value={user?.email || ''}
              editable={false}
              leftIcon={<MaterialCommunityIcons name="email" size={20} color={COLORS.textMuted} />}
              containerStyle={{ opacity: 0.6 }}
            />

            <Input
              label="Phone Number (Optional)"
              placeholder="Enter phone number"
              value={phone}
              onChangeText={(text) => {
                setPhone(text);
                setHasChanges(true);
              }}
              keyboardType="phone-pad"
              leftIcon={<MaterialCommunityIcons name="phone" size={20} color={COLORS.textMuted} />}
            />

            {/* Skill Level Picker */}
            <View style={styles.skillLevelSection}>
              <Text style={styles.skillLevelLabel}>Skill Level</Text>
              <TouchableOpacity 
                style={styles.skillLevelButton}
                onPress={() => setShowSkillPicker(true)}
              >
                <MaterialCommunityIcons name="star" size={20} color={COLORS.textMuted} />
                <Text style={[
                  styles.skillLevelButtonText,
                  !skillLevel && styles.skillLevelPlaceholder
                ]}>
                  {getSkillLevelDisplay()}
                </Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              <Text style={styles.skillLevelHelper}>Select your skill/rating level (optional)</Text>
            </View>

            {hasChanges && (
              <Button
                title="Save Changes"
                onPress={handleSave}
                loading={loading}
                style={styles.saveButton}
              />
            )}
          </View>

          {/* App Info */}
          <View style={styles.appInfoSection}>
            <Image
              source={{ uri: LOGO_URL }}
              style={styles.appLogo}
              resizeMode="contain"
            />
            <Text style={styles.appName}>GRUDGE</Text>
            <Text style={styles.appVersion}>Version 1.0.0</Text>
          </View>

          {/* Logout Button */}
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <MaterialCommunityIcons name="logout" size={22} color={COLORS.error} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
          
          {/* Delete Account Link */}
          <TouchableOpacity style={styles.deleteAccountButton} onPress={handleDeleteAccount}>
            <MaterialCommunityIcons name="account-remove" size={18} color={COLORS.textMuted} />
            <Text style={styles.deleteAccountText}>Delete Account</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
      
      {/* Skill Level Picker Modal */}
      <Modal visible={showSkillPicker} transparent animationType="slide">
        <TouchableOpacity 
          style={styles.pickerOverlay}
          activeOpacity={1}
          onPress={() => setShowSkillPicker(false)}
        >
          <View style={styles.pickerContainer}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Select Skill Level</Text>
              <TouchableOpacity onPress={() => setShowSkillPicker(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            
            {/* Category Headers */}
            <View style={styles.pickerCategories}>
              <Text style={styles.pickerCategoryTitle}>Experience Level</Text>
            </View>
            
            <FlatList
              data={SKILL_LEVELS}
              keyExtractor={(item) => item.value}
              renderItem={({ item, index }) => (
                <>
                  {index === 5 && (
                    <View style={styles.pickerCategories}>
                      <Text style={styles.pickerCategoryTitle}>Numeric Rating (0-10)</Text>
                    </View>
                  )}
                  <TouchableOpacity
                    style={[
                      styles.pickerOption,
                      skillLevel === item.value && styles.pickerOptionSelected
                    ]}
                    onPress={() => {
                      setSkillLevel(item.value);
                      setHasChanges(true);
                      setShowSkillPicker(false);
                    }}
                  >
                    <Text style={[
                      styles.pickerOptionText,
                      skillLevel === item.value && styles.pickerOptionTextSelected
                    ]}>
                      {item.label}
                    </Text>
                    {skillLevel === item.value && (
                      <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                    )}
                  </TouchableOpacity>
                </>
              )}
              style={styles.pickerList}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  profileSection: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: COLORS.accent,
  },
  avatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.accent,
  },
  editBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.small,
  },
  editPhotoText: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  formSection: {
    paddingHorizontal: 24,
    marginTop: 8,
  },
  inputHint: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    marginLeft: 4,
  },
  saveButton: {
    marginTop: 8,
  },
  appInfoSection: {
    alignItems: 'center',
    paddingVertical: 32,
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginHorizontal: 24,
  },
  appLogo: {
    width: 60,
    height: 60,
    marginBottom: 8,
  },
  appName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text,
    letterSpacing: 2,
  },
  appVersion: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.error,
    gap: 8,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.error,
  },
  deleteAccountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    marginTop: 16,
    gap: 6,
  },
  deleteAccountText: {
    fontSize: 14,
    color: COLORS.textMuted,
    textDecorationLine: 'underline',
  },
  // Skill Level Picker Styles
  skillLevelSection: {
    marginTop: 8,
  },
  skillLevelLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  skillLevelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  skillLevelButtonText: {
    flex: 1,
    fontSize: 16,
    color: COLORS.text,
  },
  skillLevelPlaceholder: {
    color: COLORS.textMuted,
  },
  skillLevelHelper: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  pickerContainer: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  pickerCategories: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.background,
  },
  pickerCategoryTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  pickerList: {
    maxHeight: 400,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pickerOptionSelected: {
    backgroundColor: COLORS.accent + '15',
  },
  pickerOptionText: {
    fontSize: 16,
    color: COLORS.text,
  },
  pickerOptionTextSelected: {
    color: COLORS.accent,
    fontWeight: '600',
  },
});
