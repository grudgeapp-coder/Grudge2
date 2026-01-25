import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, FlatList, Platform, TextInput, Alert } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { COLORS, SHADOWS } from '../utils/constants';
import { useTeam } from '../contexts/TeamContext';
import { teamsAPI } from '../services/api';
import { Team } from '../types';

export default function TeamSelector() {
  const { teams, selectedTeam, selectTeam, refreshTeams } = useTeam();
  const [modalVisible, setModalVisible] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);

  const handleSelect = (team: Team) => {
    selectTeam(team);
    setModalVisible(false);
  };

  const handleJoinTeam = async () => {
    if (!inviteCode.trim()) {
      Alert.alert('Error', 'Please enter an invite code');
      return;
    }

    setJoining(true);
    try {
      await teamsAPI.joinRequest(inviteCode.trim().toUpperCase());
      Alert.alert('Success', 'Join request sent! Wait for admin approval.');
      setInviteCode('');
      setShowJoinModal(false);
      await refreshTeams();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to join team');
    } finally {
      setJoining(false);
    }
  };

  const handleGoToProfile = () => {
    setModalVisible(false);
    router.push('/profile');
  };

  return (
    <>
      <TouchableOpacity
        style={styles.selector}
        onPress={() => setModalVisible(true)}
      >
        <MaterialCommunityIcons name="account-group" size={20} color={COLORS.accent} />
        <Text style={styles.teamName} numberOfLines={1}>
          {selectedTeam?.name || 'No Team'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textSecondary} />
      </TouchableOpacity>

      {/* Team Selection Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Team Menu</Text>
            
            {/* Teams List */}
            {teams.length > 0 ? (
              <>
                <Text style={styles.sectionLabel}>Your Teams</Text>
                <FlatList
                  data={teams}
                  keyExtractor={(item) => item.team_id}
                  style={styles.teamsList}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={[
                        styles.teamItem,
                        selectedTeam?.team_id === item.team_id && styles.teamItemSelected,
                      ]}
                      onPress={() => handleSelect(item)}
                    >
                      <MaterialCommunityIcons
                        name="account-group"
                        size={24}
                        color={selectedTeam?.team_id === item.team_id ? COLORS.accent : COLORS.textSecondary}
                      />
                      <Text style={[
                        styles.teamItemText,
                        selectedTeam?.team_id === item.team_id && styles.teamItemTextSelected,
                      ]}>
                        {item.name}
                      </Text>
                      {selectedTeam?.team_id === item.team_id && (
                        <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                      )}
                    </TouchableOpacity>
                  )}
                />
              </>
            ) : (
              <View style={styles.emptyTeams}>
                <MaterialCommunityIcons name="account-group-outline" size={48} color={COLORS.textMuted} />
                <Text style={styles.emptyTeamsText}>You're not part of any team yet</Text>
              </View>
            )}
            
            {/* Actions */}
            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  setModalVisible(false);
                  setShowJoinModal(true);
                }}
              >
                <MaterialCommunityIcons name="account-plus" size={20} color={COLORS.accent} />
                <Text style={styles.actionButtonText}>Join Team</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  setModalVisible(false);
                  router.push('/(tabs)/roster');
                }}
              >
                <MaterialCommunityIcons name="plus-circle" size={20} color={COLORS.accent} />
                <Text style={styles.actionButtonText}>Create Team</Text>
              </TouchableOpacity>
            </View>
            
            {/* Profile Link */}
            <TouchableOpacity
              style={styles.profileButton}
              onPress={handleGoToProfile}
            >
              <MaterialCommunityIcons name="account-circle" size={20} color={COLORS.text} />
              <Text style={styles.profileButtonText}>Profile Settings</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Join Team Modal */}
      <Modal
        visible={showJoinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowJoinModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowJoinModal(false)}
        >
          <View style={[styles.modalContent, styles.joinModalContent]}>
            <Text style={styles.modalTitle}>Join a Team</Text>
            <Text style={styles.joinDescription}>
              Enter the invite code shared by your team admin
            </Text>
            
            <View style={styles.inputContainer}>
              <MaterialCommunityIcons name="key-variant" size={20} color={COLORS.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter invite code"
                placeholderTextColor={COLORS.textMuted}
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            </View>
            
            <View style={styles.joinButtons}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => {
                  setShowJoinModal(false);
                  setInviteCode('');
                }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.joinButton, joining && styles.joinButtonDisabled]}
                onPress={handleJoinTeam}
                disabled={joining}
              >
                <Text style={styles.joinButtonText}>
                  {joining ? 'Joining...' : 'Join Team'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    maxWidth: 160,
  },
  teamName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '500',
    marginHorizontal: 8,
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 400,
    maxHeight: '60%',
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
    textAlign: 'center',
  },
  teamItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: COLORS.surface,
  },
  teamItemSelected: {
    backgroundColor: COLORS.surfaceLight,
    borderColor: COLORS.accent,
    borderWidth: 1,
  },
  teamItemText: {
    color: COLORS.text,
    fontSize: 16,
    marginLeft: 12,
    flex: 1,
  },
  teamItemTextSelected: {
    color: COLORS.accent,
    fontWeight: '600',
  },
});
