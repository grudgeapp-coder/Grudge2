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
  ScrollView,
  TextInput,
  Switch,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Calendar from 'expo-calendar';
import * as Linking from 'expo-linking';
import { COLORS, SHADOWS } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { practicesAPI, leaguesAPI } from '../../src/services/api';
import { Practice, League } from '../../src/types';
import Button from '../../src/components/Button';
import Input from '../../src/components/Input';

// Generate date options for the next 90 days (3 months)
const generateDateOptions = () => {
  const options = [];
  const today = new Date();
  for (let i = 0; i < 90; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    options.push({
      value: date.toISOString().split('T')[0],
      label: date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    });
  }
  return options;
};

// Generate time options in 30-minute increments (12am to 11:30pm - full 24 hours)
const generateTimeOptions = () => {
  const options = [];
  for (let hour = 0; hour < 24; hour++) {
    for (let min = 0; min < 60; min += 30) {
      const hour12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const minStr = min.toString().padStart(2, '0');
      options.push({
        value: `${hour12}:${minStr} ${ampm}`,
        label: `${hour12}:${minStr} ${ampm}`,
      });
    }
  }
  return options;
};

const DATE_OPTIONS = generateDateOptions();
const TIME_OPTIONS = generateTimeOptions();

export default function PracticesScreen() {
  const { user } = useAuth();
  const { selectedTeam } = useTeam();
  const [practices, setPractices] = useState<Practice[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPractice, setSelectedPractice] = useState<Practice | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // League state
  const [leagues, setLeagues] = useState<League[]>([]);
  const [isLeagueWide, setIsLeagueWide] = useState(false);
  
  // Form state - now using Date objects for native pickers
  const [selectedDateObj, setSelectedDateObj] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(DATE_OPTIONS[0].value);
  const [selectedTime, setSelectedTime] = useState(TIME_OPTIONS[8].value); // Default 10:00 AM
  const [location, setLocation] = useState('');
  const [locationName, setLocationName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [maxParticipants, setMaxParticipants] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [savedVenues, setSavedVenues] = useState<Array<{ venue_id: string; name: string; address: string }>>([]);

  // Fetch saved venues for the league
  const fetchSavedVenues = useCallback(async () => {
    if (!selectedTeam?.league_id) {
      setSavedVenues([]);
      return;
    }
    try {
      const venues = await leaguesAPI.getVenues(selectedTeam.league_id);
      setSavedVenues(venues);
    } catch (error) {
      console.error('Failed to fetch saved venues:', error);
      setSavedVenues([]);
    }
  }, [selectedTeam?.league_id]);

  // Fetch leagues to check if team is in a league
  const fetchLeagues = useCallback(async () => {
    try {
      const data = await leaguesAPI.getAll();
      setLeagues(data);
    } catch (error) {
      console.error('Failed to fetch leagues:', error);
    }
  }, []);

  const fetchPractices = useCallback(async () => {
    if (!selectedTeam) {
      setPractices([]);
      return;
    }
    try {
      const data = await practicesAPI.getAll(selectedTeam.team_id);
      setPractices(data);
    } catch (error) {
      console.error('Failed to fetch practices:', error);
      setPractices([]);
    }
  }, [selectedTeam]);

  // Clear state and refetch when team changes
  useEffect(() => {
    // Immediately clear practices to prevent stale data
    setPractices([]);
    setSelectedPractice(null);
    setShowCreateModal(false);
    setIsLeagueWide(false);
    
    // Then fetch new data
    fetchPractices();
    fetchLeagues();
    fetchSavedVenues();
  }, [selectedTeam?.team_id, selectedTeam?.league_id]); // Only trigger on team_id or league_id change

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchPractices();
    await fetchSavedVenues();
    setRefreshing(false);
  };

  // Handle native date picker change
  const onDateChange = (event: any, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (date) {
      setSelectedDateObj(date);
      setSelectedDate(date.toISOString().split('T')[0]);
    }
  };

  // Handle native time picker change
  const onTimeChange = (event: any, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
    }
    if (date) {
      const hours = date.getHours();
      const minutes = date.getMinutes();
      const hour12 = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const timeStr = `${hour12}:${minutes.toString().padStart(2, '0')} ${ampm}`;
      setSelectedTime(timeStr);
      setSelectedDateObj(prev => {
        const newDate = new Date(prev);
        newDate.setHours(hours, minutes);
        return newDate;
      });
    }
  };

  // Open location in maps
  const openInMaps = (address: string) => {
    const encodedAddress = encodeURIComponent(address);
    const url = Platform.select({
      ios: `maps:0,0?q=${encodedAddress}`,
      android: `geo:0,0?q=${encodedAddress}`,
      default: `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`,
    });
    Linking.openURL(url);
  };

  // Add practice to calendar
  const addToCalendar = async (practice: Practice) => {
    try {
      const { status } = await Calendar.requestCalendarPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Calendar access is needed to add events');
        return;
      }

      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const defaultCalendar = calendars.find(c => c.allowsModifications) || calendars[0];
      
      if (!defaultCalendar) {
        Alert.alert('Error', 'No calendar found on this device');
        return;
      }

      // Parse practice date and time
      const [datePart] = practice.date.split('T');
      const [year, month, day] = datePart.split('-').map(Number);
      
      // Parse time like "10:00 AM"
      const timeMatch = practice.time.match(/(\d+):(\d+)\s*(AM|PM)/i);
      let hours = 10, minutes = 0;
      if (timeMatch) {
        hours = parseInt(timeMatch[1]);
        minutes = parseInt(timeMatch[2]);
        if (timeMatch[3].toUpperCase() === 'PM' && hours !== 12) hours += 12;
        if (timeMatch[3].toUpperCase() === 'AM' && hours === 12) hours = 0;
      }

      const startDate = new Date(year, month - 1, day, hours, minutes);
      const endDate = new Date(startDate.getTime() + 90 * 60 * 1000); // 1.5 hours

      await Calendar.createEventAsync(defaultCalendar.id, {
        title: `${selectedTeam?.name || 'Team'} Practice`,
        startDate,
        endDate,
        location: practice.location_address || practice.location_name || practice.location,
        notes: `Practice for ${selectedTeam?.name}`,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });

      Alert.alert('Success', 'Practice added to your calendar!');
    } catch (error) {
      console.error('Calendar error:', error);
      Alert.alert('Error', 'Failed to add event to calendar');
    }
  };

  const handleCreatePractice = async () => {
    if (!selectedTeam || !locationName.trim()) {
      Alert.alert('Error', 'Please enter a venue/location name');
      return;
    }
    
    // Get the league if team is in one
    const teamLeague = leagues.find(l => 
      l.teams.some(t => t.team_id === selectedTeam.team_id)
    );
    
    setLoading(true);
    try {
      await practicesAPI.create(selectedTeam.team_id, {
        date: selectedDate,
        time: selectedTime,
        location: locationName.trim(),  // Use venue name as primary location
        location_name: locationName.trim(),
        location_address: locationAddress.trim() || undefined,
        max_participants: maxParticipants ? parseInt(maxParticipants) : undefined,
        is_league_wide: isLeagueWide,
        league_id: isLeagueWide && teamLeague ? teamLeague.league_id : undefined,
      });
      
      // Save venue to league for future quick selection
      const leagueIdToSave = isLeagueWide && teamLeague ? teamLeague.league_id : selectedTeam?.league_id;
      if (leagueIdToSave && locationName.trim()) {
        try {
          await leaguesAPI.saveVenue(leagueIdToSave, {
            name: locationName.trim(),
            address: locationAddress.trim() || '',
          });
          // Refresh saved venues
          await fetchSavedVenues();
        } catch (e) {
          // Silently fail - venue saving is not critical
        }
      }
      
      await fetchPractices();
      setShowCreateModal(false);
      resetForm();
      Alert.alert('Success', isLeagueWide ? 'League-wide practice scheduled! All league members have been notified.' : 'Practice scheduled!');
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
    setSelectedDate(DATE_OPTIONS[0].value);
    setSelectedTime(TIME_OPTIONS[8].value);
    setSelectedDateObj(new Date());
    setLocation('');
    setLocationName('');
    setLocationAddress('');
    setMaxParticipants('');
    setIsLeagueWide(false);
  };
  
  // Check if team is in a league
  const teamLeague = leagues.find(l => 
    l.teams.some(t => t.team_id === selectedTeam?.team_id)
  );

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const formatSelectedDate = () => {
    return selectedDateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const getUserRSVP = (practice: Practice) => {
    return practice.attendees.find(a => a.user_id === user?.user_id)?.status;
  };

  const getAttendanceCounts = (practice: Practice) => {
    const going = practice.attendees.filter(a => a.status === 'going').length;
    const notGoing = practice.attendees.filter(a => a.status === 'not_going').length;
    return { going, notGoing };
  };

  const isPastPractice = (dateStr: string) => {
    const practiceDate = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return practiceDate < today;
  };

  const getSelectedDateLabel = () => {
    return DATE_OPTIONS.find(d => d.value === selectedDate)?.label || selectedDate;
  };

  const renderPractice = ({ item }: { item: Practice }) => {
    const userRSVP = getUserRSVP(item);
    const { going, notGoing } = getAttendanceCounts(item);
    const isPast = isPastPractice(item.date);
    
    return (
      <TouchableOpacity
        style={styles.practiceCard}
        onPress={() => setSelectedPractice(item)}
        activeOpacity={0.7}
      >
        <LinearGradient
          colors={isPast ? [COLORS.surface, COLORS.primaryDark] : [COLORS.surfaceLight, COLORS.surface]}
          style={styles.practiceCardGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.practiceHeader}>
            <View style={styles.dateContainer}>
              <View style={styles.dateIconContainer}>
                <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
              </View>
              <Text style={styles.dateText}>{formatDate(item.date)}</Text>
              {item.is_league_wide && (
                <View style={styles.leagueWideBadge}>
                  <MaterialCommunityIcons name="trophy" size={12} color={COLORS.warning} />
                  <Text style={styles.leagueWideBadgeText}>League</Text>
                </View>
              )}
            </View>
            <View style={styles.timeContainer}>
              <MaterialCommunityIcons name="clock-outline" size={16} color={COLORS.textSecondary} />
              <Text style={styles.timeText}>{item.time}</Text>
            </View>
          </View>
          
          <View style={styles.locationContainer}>
            <MaterialCommunityIcons name="map-marker" size={16} color={COLORS.textMuted} />
            <Text style={styles.locationText}>{item.location}</Text>
          </View>
          
          <View style={styles.attendanceRow}>
            <View style={styles.attendanceInfo}>
              <View style={styles.attendanceBadge}>
                <MaterialCommunityIcons name="check-circle" size={14} color={COLORS.success} />
                <Text style={[styles.attendanceText, { color: COLORS.success }]}>{going} going</Text>
              </View>
              <View style={styles.attendanceBadge}>
                <MaterialCommunityIcons name="close-circle" size={14} color={COLORS.error} />
                <Text style={[styles.attendanceText, { color: COLORS.error }]}>{notGoing} not going</Text>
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
                  size={18}
                  color={userRSVP === 'going' ? COLORS.white : COLORS.success}
                />
                <Text style={[
                  styles.rsvpButtonText,
                  { color: userRSVP === 'going' ? COLORS.white : COLORS.success },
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
                  size={18}
                  color={userRSVP === 'not_going' ? COLORS.white : COLORS.error}
                />
                <Text style={[
                  styles.rsvpButtonText,
                  { color: userRSVP === 'not_going' ? COLORS.white : COLORS.error },
                ]}>Not Going</Text>
              </TouchableOpacity>
            </View>
          )}
          
          {isPast && (
            <View style={styles.pastBadge}>
              <Text style={styles.pastBadgeText}>Completed</Text>
            </View>
          )}
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <MaterialCommunityIcons name="calendar-clock" size={64} color={COLORS.accent} />
          </View>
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
          <LinearGradient
            colors={[COLORS.accent, COLORS.accentDark]}
            style={styles.addButtonGradient}
          >
            <MaterialCommunityIcons name="plus" size={24} color={COLORS.white} />
          </LinearGradient>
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
          <LinearGradient
            colors={[COLORS.primaryLight, COLORS.primary]}
            style={styles.detailModalGradient}
          >
            <View style={styles.detailModalHeader}>
              <Text style={styles.detailModalTitle}>Practice Details</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setSelectedPractice(null)}
              >
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            
            {selectedPractice && (
              <ScrollView style={styles.detailContent}>
                <View style={styles.detailRow}>
                  <View style={styles.detailIconContainer}>
                    <MaterialCommunityIcons name="calendar" size={22} color={COLORS.accent} />
                  </View>
                  <Text style={styles.detailText}>{formatDate(selectedPractice.date)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <View style={styles.detailIconContainer}>
                    <MaterialCommunityIcons name="clock" size={22} color={COLORS.accent} />
                  </View>
                  <Text style={styles.detailText}>{selectedPractice.time}</Text>
                </View>
                <TouchableOpacity 
                  style={styles.detailRow}
                  onPress={() => {
                    const address = selectedPractice.location_address || selectedPractice.location_name || selectedPractice.location;
                    if (address) openInMaps(address);
                  }}
                >
                  <View style={styles.detailIconContainer}>
                    <MaterialCommunityIcons name="map-marker" size={22} color={COLORS.accent} />
                  </View>
                  <View style={styles.locationDetails}>
                    {selectedPractice.location_name && (
                      <Text style={styles.detailText}>{selectedPractice.location_name}</Text>
                    )}
                    <Text style={selectedPractice.location_name ? styles.locationAddress : styles.detailText}>
                      {selectedPractice.location_address || selectedPractice.location}
                    </Text>
                    <Text style={styles.openMapsText}>Tap to open in Maps →</Text>
                  </View>
                </TouchableOpacity>
                {selectedPractice.max_participants && (
                  <View style={styles.detailRow}>
                    <View style={styles.detailIconContainer}>
                      <MaterialCommunityIcons name="account-group" size={22} color={COLORS.accent} />
                    </View>
                    <Text style={styles.detailText}>Max {selectedPractice.max_participants} participants</Text>
                  </View>
                )}
                
                {/* Add to Calendar Button */}
                {getUserRSVP(selectedPractice) === 'going' && !isPastPractice(selectedPractice.date) && (
                  <TouchableOpacity
                    style={styles.addToCalendarButton}
                    onPress={() => addToCalendar(selectedPractice)}
                  >
                    <MaterialCommunityIcons name="calendar-plus" size={20} color={COLORS.white} />
                    <Text style={styles.addToCalendarText}>Add to Calendar</Text>
                  </TouchableOpacity>
                )}
                
                <Text style={styles.attendeesTitle}>Attendance</Text>
                
                <View style={styles.attendeesList}>
                  <Text style={styles.attendeesSubtitle}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={COLORS.success} /> Going ({selectedPractice.attendees.filter(a => a.status === 'going').length})
                  </Text>
                  {selectedPractice.attendees.filter(a => a.status === 'going').map((attendee) => (
                    <View key={attendee.user_id} style={styles.attendeeItem}>
                      <View style={styles.attendeeAvatar}>
                        <MaterialCommunityIcons name="account" size={16} color={COLORS.success} />
                      </View>
                      <Text style={styles.attendeeName}>{attendee.name}</Text>
                    </View>
                  ))}
                  {selectedPractice.attendees.filter(a => a.status === 'going').length === 0 && (
                    <Text style={styles.noAttendees}>No one yet</Text>
                  )}
                </View>
                
                <View style={styles.attendeesList}>
                  <Text style={styles.attendeesSubtitle}>
                    <MaterialCommunityIcons name="close-circle" size={14} color={COLORS.error} /> Not Going ({selectedPractice.attendees.filter(a => a.status === 'not_going').length})
                  </Text>
                  {selectedPractice.attendees.filter(a => a.status === 'not_going').map((attendee) => (
                    <View key={attendee.user_id} style={styles.attendeeItem}>
                      <View style={[styles.attendeeAvatar, { backgroundColor: COLORS.error + '20' }]}>
                        <MaterialCommunityIcons name="account" size={16} color={COLORS.error} />
                      </View>
                      <Text style={styles.attendeeName}>{attendee.name}</Text>
                    </View>
                  ))}
                  {selectedPractice.attendees.filter(a => a.status === 'not_going').length === 0 && (
                    <Text style={styles.noAttendees}>No one yet</Text>
                  )}
                </View>
              </ScrollView>
            )}
          </LinearGradient>
        </View>
      </Modal>

      {/* Create Practice Modal */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Schedule Practice</Text>
              <TouchableOpacity onPress={() => { setShowCreateModal(false); resetForm(); }}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            
            <ScrollView 
              style={styles.modalScrollView}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
            >
              {/* Date Picker - Native */}
              <Text style={styles.inputLabel}>Date</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => setShowDatePicker(true)}
              >
                <MaterialCommunityIcons name="calendar" size={20} color={COLORS.accent} />
                <Text style={styles.pickerButtonText}>{formatSelectedDate()}</Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              
              {/* Time Picker */}
              <Text style={styles.inputLabel}>Time</Text>
              <TouchableOpacity
                style={styles.pickerButton}
                onPress={() => setShowTimePicker(true)}
              >
                <MaterialCommunityIcons name="clock" size={20} color={COLORS.accent} />
                <Text style={styles.pickerButtonText}>{selectedTime}</Text>
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
              
              {/* Saved Venues Quick Select */}
              {savedVenues.length > 0 && (
                <View style={styles.savedVenuesSection}>
                  <Text style={styles.savedVenuesLabel}>Quick Select Saved Venue</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.savedVenuesScroll}>
                    {savedVenues.map((venue) => (
                      <TouchableOpacity
                        key={venue.venue_id}
                        style={[
                          styles.savedVenueChip,
                          locationName === venue.name && styles.savedVenueChipActive
                        ]}
                        onPress={() => {
                          setLocationName(venue.name);
                          setLocationAddress(venue.address || '');
                        }}
                      >
                        <MaterialCommunityIcons 
                          name="map-marker" 
                          size={16} 
                          color={locationName === venue.name ? COLORS.white : COLORS.accent} 
                        />
                        <Text style={[
                          styles.savedVenueChipText,
                          locationName === venue.name && styles.savedVenueChipTextActive
                        ]}>
                          {venue.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
              
              <Input
                label="Venue/Location Name *"
                placeholder="e.g., Central Park Courts"
                value={locationName}
                onChangeText={setLocationName}
                leftIcon={<MaterialCommunityIcons name="store" size={20} color={COLORS.textMuted} />}
              />
              
              <Input
                label="Address for Maps (optional)"
                placeholder="e.g., 123 Main St, City, State"
                value={locationAddress}
                onChangeText={setLocationAddress}
                leftIcon={<MaterialCommunityIcons name="map-marker" size={20} color={COLORS.textMuted} />}
              />
              
              <Input
                label="Location Notes (optional)"
                placeholder="e.g., Courts 3 & 4, near parking lot"
                value={location}
                onChangeText={setLocation}
                leftIcon={<MaterialCommunityIcons name="information" size={20} color={COLORS.textMuted} />}
              />
              
              <Input
                label="Max Participants (optional)"
                placeholder="Leave empty for unlimited"
                value={maxParticipants}
                onChangeText={setMaxParticipants}
                keyboardType="number-pad"
                leftIcon={<MaterialCommunityIcons name="account-group" size={20} color={COLORS.textMuted} />}
              />
              
              {/* League-Wide Practice Toggle - only show if team is in a league */}
              {teamLeague && (
                <View style={styles.leagueToggleContainer}>
                  <View style={styles.leagueToggleInfo}>
                    <MaterialCommunityIcons name="trophy" size={24} color={COLORS.warning} />
                    <View style={styles.leagueToggleTextContainer}>
                      <Text style={styles.leagueToggleLabel}>League-Wide Practice</Text>
                      <Text style={styles.leagueToggleDescription}>
                        All teams in {teamLeague.name} will be notified
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={isLeagueWide}
                    onValueChange={setIsLeagueWide}
                    trackColor={{ false: COLORS.surface, true: COLORS.warning + '60' }}
                    thumbColor={isLeagueWide ? COLORS.warning : COLORS.textMuted}
                  />
                </View>
              )}
            </ScrollView>
            
            <View style={styles.modalFooter}>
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
        </KeyboardAvoidingView>
      </Modal>

      {/* Date Picker Modal - Works on all platforms including web */}
      <Modal visible={showDatePicker} transparent animationType="fade">
        <View style={styles.nativePickerOverlay}>
          <View style={styles.nativePickerContainer}>
            <View style={styles.nativePickerHeader}>
              <Text style={styles.nativePickerTitle}>Select Date</Text>
              <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                <Text style={styles.nativePickerDone}>Done</Text>
              </TouchableOpacity>
            </View>
            {Platform.OS === 'web' ? (
              <ScrollView style={styles.pickerScrollView}>
                {DATE_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.pickerOption,
                      selectedDate === option.value && styles.pickerOptionSelected,
                    ]}
                    onPress={() => {
                      setSelectedDate(option.value);
                      const [year, month, day] = option.value.split('-').map(Number);
                      setSelectedDateObj(new Date(year, month - 1, day));
                      setShowDatePicker(false);
                    }}
                  >
                    <Text style={[
                      styles.pickerOptionText,
                      selectedDate === option.value && styles.pickerOptionTextSelected,
                    ]}>{option.label}</Text>
                    {selectedDate === option.value && (
                      <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <DateTimePicker
                value={selectedDateObj}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onDateChange}
                minimumDate={new Date()}
                textColor={COLORS.text}
                themeVariant="dark"
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Time Picker Modal - Works on all platforms including web */}
      <Modal visible={showTimePicker} transparent animationType="fade">
        <View style={styles.nativePickerOverlay}>
          <View style={styles.nativePickerContainer}>
            <View style={styles.nativePickerHeader}>
              <Text style={styles.nativePickerTitle}>Select Time</Text>
              <TouchableOpacity onPress={() => setShowTimePicker(false)}>
                <Text style={styles.nativePickerDone}>Done</Text>
              </TouchableOpacity>
            </View>
            {Platform.OS === 'web' ? (
              <ScrollView style={styles.pickerScrollView}>
                {TIME_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.pickerOption,
                      selectedTime === option.value && styles.pickerOptionSelected,
                    ]}
                    onPress={() => {
                      setSelectedTime(option.value);
                      setShowTimePicker(false);
                    }}
                  >
                    <Text style={[
                      styles.pickerOptionText,
                      selectedTime === option.value && styles.pickerOptionTextSelected,
                    ]}>{option.label}</Text>
                    {selectedTime === option.value && (
                      <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <DateTimePicker
                value={selectedDateObj}
                mode="time"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onTimeChange}
                textColor={COLORS.text}
                themeVariant="dark"
              />
            )}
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
    fontSize: 26,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  addButton: {
    borderRadius: 14,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  addButtonGradient: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Saved Venues Styles
  savedVenuesSection: {
    marginBottom: 16,
  },
  savedVenuesLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  savedVenuesScroll: {
    flexDirection: 'row',
  },
  savedVenueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  savedVenueChipActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  savedVenueChipText: {
    fontSize: 14,
    color: COLORS.text,
  },
  savedVenueChipTextActive: {
    color: COLORS.white,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  practiceCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    ...SHADOWS.small,
  },
  practiceCardGradient: {
    padding: 16,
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
    gap: 10,
  },
  dateIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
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
    backgroundColor: COLORS.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  timeText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  locationText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    flex: 1,
  },
  attendanceRow: {
    marginBottom: 12,
  },
  attendanceInfo: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  attendanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  attendanceText: {
    fontSize: 12,
    fontWeight: '500',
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
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 6,
  },
  goingButton: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.success + '10',
  },
  notGoingButton: {
    borderColor: COLORS.error,
    backgroundColor: COLORS.error + '10',
  },
  rsvpButtonActive: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  rsvpButtonActiveRed: {
    backgroundColor: COLORS.error,
    borderColor: COLORS.error,
  },
  rsvpButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  pastBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.textMuted + '30',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  pastBadgeText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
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
    backgroundColor: COLORS.overlay,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.primaryLight,
    marginTop: Platform.OS === 'ios' ? 50 : 30,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    ...SHADOWS.large,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  modalScrollView: {
    flex: 1,
  },
  modalScrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.primaryLight,
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 8,
  },
  inputLabel: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  pickerButtonText: {
    flex: 1,
    fontSize: 16,
    color: COLORS.text,
  },
  pickerModalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  pickerModalContent: {
    backgroundColor: COLORS.primaryLight,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '60%',
  },
  pickerModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pickerScrollView: {
    padding: 12,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 12,
    marginBottom: 4,
  },
  pickerOptionSelected: {
    backgroundColor: COLORS.accentGlow,
  },
  pickerOptionText: {
    fontSize: 16,
    color: COLORS.text,
  },
  pickerOptionTextSelected: {
    color: COLORS.accent,
    fontWeight: '600',
  },
  detailModalContainer: {
    flex: 1,
    marginTop: 60,
  },
  detailModalGradient: {
    flex: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailContent: {
    padding: 20,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 14,
  },
  detailIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailText: {
    fontSize: 16,
    color: COLORS.text,
  },
  locationDetails: {
    flex: 1,
  },
  locationAddress: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  openMapsText: {
    fontSize: 12,
    color: COLORS.accent,
    marginTop: 6,
    fontWeight: '500',
  },
  addToCalendarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.accent,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginTop: 16,
    marginBottom: 8,
    gap: 8,
  },
  addToCalendarText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
  nativePickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  nativePickerContainer: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 30,
  },
  nativePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  nativePickerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.text,
  },
  nativePickerDone: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.accent,
  },
  attendeesTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 20,
    marginBottom: 16,
  },
  attendeesList: {
    marginBottom: 20,
  },
  attendeesSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  attendeeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  attendeeAvatar: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.success + '20',
    justifyContent: 'center',
    alignItems: 'center',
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
  // League-wide practice styles
  leagueWideBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '25',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 4,
    marginLeft: 8,
  },
  leagueWideBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.warning,
  },
  leagueToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  leagueToggleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  leagueToggleTextContainer: {
    flex: 1,
  },
  leagueToggleLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  leagueToggleDescription: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
