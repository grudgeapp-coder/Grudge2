import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, FlatList, Platform } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../utils/constants';
import { useTeam } from '../contexts/TeamContext';
import { Team } from '../types';

export default function TeamSelector() {
  const { teams, selectedTeam, selectTeam } = useTeam();
  const [modalVisible, setModalVisible] = useState(false);

  // Hide if only one team
  if (teams.length <= 1) {
    return null;
  }

  const handleSelect = (team: Team) => {
    selectTeam(team);
    setModalVisible(false);
  };

  return (
    <>
      <TouchableOpacity
        style={styles.selector}
        onPress={() => setModalVisible(true)}
      >
        <MaterialCommunityIcons name="account-group" size={20} color={COLORS.accent} />
        <Text style={styles.teamName} numberOfLines={1}>
          {selectedTeam?.name || 'Select Team'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textSecondary} />
      </TouchableOpacity>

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
            <Text style={styles.modalTitle}>Select Team</Text>
            <FlatList
              data={teams}
              keyExtractor={(item) => item.team_id}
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
