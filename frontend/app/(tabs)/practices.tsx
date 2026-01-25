import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { COLORS } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { practicesAPI } from '../../src/services/api';
import { Practice } from '../../src/types';
import Button from '../../src/components/Button';
import Input from '../../src/components/Input';

export default function PracticesScreen() {
  const { user } = useAuth();
  const { selectedTeam } = useTeam();
  const [practices, setPractices] = useState<Practice[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPractice, setSelectedPractice] = useState<Practice | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Form state
  const [date, setDate] = useState(new Date());
  const [time, setTime] = useState(new Date());
  const [location, setLocation] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const fetchPractices = useCallback(async () => {
    if (!selectedTeam) return;
    try {
      const data = await practicesAPI.getAll(selectedTeam.team_id);
      setPractices(data);
    } catch (error) {
      console.error('Failed to fetch practices:', error);
    }
  }, [selectedTeam]);

  useEffect(() => {
    fetchPractices();
  }, [fetchPractices]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchPractices();
    setRefreshing(false);
  };

  const handleCreatePractice = async () => {
    if (!selectedTeam || !location.trim()) {
      Alert.alert('Error', 'Please enter a location');
      return;
    }
    
    setLoading(true);
    try {
      await practicesAPI.create(selectedTeam.team_id, {
        date: date.toISOString().split('T')[0],
        time: time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        location: location.trim(),
        max_participants: maxParticipants ? parseInt(maxParticipants) : undefined,
      });
      
      await fetchPractices();
      setShowCreateModal(false);
      resetForm();
      Alert.alert('Success', 'Practice scheduled!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create practice');
    } finally {
      setLoading(false);
    }
  };

  const handleRSVP = async (practiceId: string, status: 'going' | 'not_going') => {
    try {
      await practicesAPI.rsvp(practiceId, status);
      await fetchPractices();
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update RSVP');
    }
  };

  const resetForm = () => {
    setDate(new Date());
    setTime(new Date());
    setLocation('');
    setMaxParticipants('');
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const getUserRSVP = (practice: Practice) => {
    return practice.attendees.find(a => a.user_id === user?.user_id)?.status;
  };

  const getAttendanceCounts = (practice: Practice) => {
    const going = practice.attendees.filter(a => a.status === 'going').length;
    const notGoing = practice.attendees.filter(a => a.status === 'not_going').length;
    return { going, notGoing };
  };

  const isPastPractice = (dateStr: string, timeStr: string) => {
    const practiceDate = new Date(`${dateStr}T${timeStr}`);
    return practiceDate < new Date();
  };

  const renderPractice = ({ item }: { item: Practice }) => {
    const userRSVP = getUserRSVP(item);
    const { going, notGoing } = getAttendanceCounts(item);
    const isPast = isPastPractice(item.date, item.time);
    
    return (
      <TouchableOpacity
        style={[styles.practiceCard, isPast && styles.pastPractice]}
        onPress={() => setSelectedPractice(item)}
      >
        <View style={styles.practiceHeader}>
          <View style={styles.dateContainer}>
            <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
            <Text style={styles.dateText}>{formatDate(item.date)}</Text>
          </View>
          <View style={styles.timeContainer}>
            <MaterialCommunityIcons name="clock" size={18} color={COLORS.textSecondary} />
            <Text style={styles.timeText}>{item.time}</Text>
          </View>
        </View>
        
        <View style={styles.locationContainer}>
          <MaterialCommunityIcons name="map-marker" size={18} color={COLORS.textSecondary} />
          <Text style={styles.locationText}>{item.location}</Text>
        </View>
        
        <View style={styles.attendanceRow}>
          <View style={styles.attendanceInfo}>
            <View style={styles.attendanceBadge}>
              <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.success} />
              <Text style={styles.attendanceText}>{going} going</Text>
            </View>
            <View style={styles.attendanceBadge}>
              <MaterialCommunityIcons name="close-circle" size={16} color={COLORS.error} />
              <Text style={styles.attendanceText}>{notGoing} not going</Text>
            </View>
            {item.max_participants && (
              <Text style={styles.maxText}>Max: {item.max_participants}</Text>
            )}
          </View>
        </View>
        
        {!isPast && (
          <View style={styles.rsvpButtons}>
            <TouchableOpacity
              style={[
                styles.rsvpButton,
                styles.goingButton,
                userRSVP === 'going' && styles.rsvpButtonActive,
              ]}
              onPress={() => handleRSVP(item.practice_id, 'going')}
            >
              <MaterialCommunityIcons
                name="check"
                size={20}
                color={userRSVP === 'going' ? COLORS.white : COLORS.success}
              />
              <Text style={[
                styles.rsvpButtonText,
                userRSVP === 'going' && styles.rsvpButtonTextActive,
              ]}>Going</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[
                styles.rsvpButton,
                styles.notGoingButton,
                userRSVP === 'not_going' && styles.rsvpButtonActiveRed,
              ]}
              onPress={() => handleRSVP(item.practice_id, 'not_going')}
            >
              <MaterialCommunityIcons
                name="close"
                size={20}
                color={userRSVP === 'not_going' ? COLORS.white : COLORS.error}
              />
              <Text style={[
                styles.rsvpButtonText,
                userRSVP === 'not_going' && styles.rsvpButtonTextActive,
              ]}>Not Going</Text>
            </TouchableOpacity>
          </View>
        )}
        
        {isPast && (
          <View style={styles.pastBadge}>
            <Text style={styles.pastBadgeText}>Completed</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="calendar-clock" size={80} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No Team Selected</Text>
          <Text style={styles.emptyText}>Join or create a team to schedule practices</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Practices</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setShowCreateModal(true)}
        >
          <MaterialCommunityIcons name="plus" size={24} color={COLORS.white} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={practices}
        keyExtractor={(item) => item.practice_id}
        renderItem={renderPractice}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.accent}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyList}>
            <MaterialCommunityIcons name="calendar-blank" size={48} color={COLORS.textMuted} />
            <Text style={styles.emptyListText}>No practices scheduled</Text>
            <Text style={styles.emptyListSubtext}>Tap + to create one</Text>
          </View>
        }
      />

      {/* Practice Details Modal */}
      <Modal visible={!!selectedPractice} transparent animationType="slide">
        <View style={styles.detailModalContainer}>
          <View style={styles.detailModalHeader}>
            <Text style={styles.detailModalTitle}>Practice Details</Text>
            <TouchableOpacity onPress={() => setSelectedPractice(null)}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          
          {selectedPractice && (
            <View style={styles.detailContent}>
              <View style={styles.detailRow}>
                <MaterialCommunityIcons name="calendar" size={24} color={COLORS.accent} />
                <Text style={styles.detailText}>{formatDate(selectedPractice.date)}</Text>
              </View>
              <View style={styles.detailRow}>
                <MaterialCommunityIcons name="clock" size={24} color={COLORS.accent} />
                <Text style={styles.detailText}>{selectedPractice.time}</Text>
              </View>
              <View style={styles.detailRow}>
                <MaterialCommunityIcons name="map-marker" size={24} color={COLORS.accent} />
                <Text style={styles.detailText}>{selectedPractice.location}</Text>
              </View>
              {selectedPractice.max_participants && (
                <View style={styles.detailRow}>
                  <MaterialCommunityIcons name="account-group" size={24} color={COLORS.accent} />
                  <Text style={styles.detailText}>Max {selectedPractice.max_participants} participants</Text>
                </View>
              )}
              
              <Text style={styles.attendeesTitle}>Attendance</Text>
              
              <View style={styles.attendeesList}>
                <Text style={styles.attendeesSubtitle}>Going</Text>
                {selectedPractice.attendees.filter(a => a.status === 'going').map((attendee) => (
                  <View key={attendee.user_id} style={styles.attendeeItem}>
                    <MaterialCommunityIcons name="check-circle" size={20} color={COLORS.success} />
                    <Text style={styles.attendeeName}>{attendee.name}</Text>
                  </View>
                ))}
                {selectedPractice.attendees.filter(a => a.status === 'going').length === 0 && (
                  <Text style={styles.noAttendees}>No one yet</Text>
                )}
              </View>
              
              <View style={styles.attendeesList}>
                <Text style={styles.attendeesSubtitle}>Not Going</Text>
                {selectedPractice.attendees.filter(a => a.status === 'not_going').map((attendee) => (
                  <View key={attendee.user_id} style={styles.attendeeItem}>
                    <MaterialCommunityIcons name="close-circle" size={20} color={COLORS.error} />
                    <Text style={styles.attendeeName}>{attendee.name}</Text>
                  </View>
                ))}
                {selectedPractice.attendees.filter(a => a.status === 'not_going').length === 0 && (
                  <Text style={styles.noAttendees}>No one yet</Text>
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* Create Practice Modal */}
      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Schedule Practice</Text>
            
            <TouchableOpacity
              style={styles.datePickerButton}
              onPress={() => setShowDatePicker(true)}
            >
              <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
              <Text style={styles.datePickerText}>
                {date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.datePickerButton}
              onPress={() => setShowTimePicker(true)}
            >
              <MaterialCommunityIcons name="clock" size={20} color={COLORS.accent} />
              <Text style={styles.datePickerText}>
                {time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </TouchableOpacity>
            
            {(showDatePicker || showTimePicker) && (
              <DateTimePicker
                value={showDatePicker ? date : time}
                mode={showDatePicker ? 'date' : 'time'}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(event, selectedDate) => {
                  if (showDatePicker) {
                    setShowDatePicker(Platform.OS === 'ios');
                    if (selectedDate) setDate(selectedDate);
                  } else {
                    setShowTimePicker(Platform.OS === 'ios');
                    if (selectedDate) setTime(selectedDate);
                  }
                }}
              />
            )}
            
            <Input
              label="Location"
              placeholder="Enter location"
              value={location}
              onChangeText={setLocation}
              leftIcon={<MaterialCommunityIcons name="map-marker" size={20} color={COLORS.textMuted} />}
            />
            
            <Input
              label="Max Participants (optional)"
              placeholder="Leave empty for unlimited"
              value={maxParticipants}
              onChangeText={setMaxParticipants}
              keyboardType="number-pad"
              leftIcon={<MaterialCommunityIcons name="account-group" size={20} color={COLORS.textMuted} />}
            />
            
            <View style={styles.modalButtons}>
              <Button
                title="Cancel"
                onPress={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                variant="secondary"
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                title="Create"
                onPress={handleCreatePractice}
                loading={loading}
                style={{ flex: 1, marginLeft: 8 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  practiceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  pastPractice: {
    opacity: 0.6,
  },
  practiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  locationText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    flex: 1,
  },
  attendanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  attendanceInfo: {
    flexDirection: 'row',
    gap: 12,
  },
  attendanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  attendanceText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  maxText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  rsvpButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  rsvpButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
  goingButton: {
    borderColor: COLORS.success,
  },
  notGoingButton: {
    borderColor: COLORS.error,
  },
  rsvpButtonActive: {
    backgroundColor: COLORS.success,
  },
  rsvpButtonActiveRed: {
    backgroundColor: COLORS.error,
  },
  rsvpButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  rsvpButtonTextActive: {
    color: COLORS.white,
  },
  pastBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.textMuted + '30',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  pastBadgeText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 16,
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyList: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyListText: {
    fontSize: 18,
    color: COLORS.textSecondary,
    marginTop: 16,
  },
  emptyListSubtext: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 8,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  datePickerText: {
    fontSize: 16,
    color: COLORS.text,
  },
  detailModalContainer: {
    flex: 1,
    backgroundColor: COLORS.primary,
    marginTop: 50,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  detailModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  detailModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  detailContent: {
    padding: 20,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  detailText: {
    fontSize: 16,
    color: COLORS.text,
  },
  attendeesTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 12,
  },
  attendeesList: {
    marginBottom: 16,
  },
  attendeesSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  attendeeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  attendeeName: {
    fontSize: 14,
    color: COLORS.text,
  },
  noAttendees: {
    fontSize: 14,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
});
