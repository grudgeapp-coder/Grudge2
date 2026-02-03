import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Pressable,
  Modal,
  Alert,
  RefreshControl,
  Share,
  Image,
  Clipboard,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, ROLE_BADGES, SHADOWS } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { teamsAPI } from '../../src/services/api';
import { TeamMember, JoinRequest } from '../../src/types';
import Button from '../../src/components/Button';
import Input from '../../src/components/Input';

const ROLES = ['Captain', 'Co-Captain', 'Coach', 'Player', 'Coordinator'] as const;

export default function RosterScreen() {
  const { user } = useAuth();
  const { teams, selectedTeam, refreshTeams, refreshSelectedTeam } = useTeam();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showJoinRequestsModal, setShowJoinRequestsModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showTransferAdminModal, setShowTransferAdminModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [teamName, setTeamName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);

  const isAdmin = selectedTeam?.members.find(m => m.user_id === user?.user_id)?.is_admin ?? false;

  const fetchJoinRequests = useCallback(async () => {
    if (!selectedTeam || !isAdmin) {
      setJoinRequests([]);
      return;
    }
    try {
      const requests = await teamsAPI.getJoinRequests(selectedTeam.team_id);
      setJoinRequests(requests);
    } catch (error) {
      console.error('Failed to fetch join requests:', error);
      setJoinRequests([]);
    }
  }, [selectedTeam, isAdmin]);

  // Clear state and refetch when team changes
  useEffect(() => {
    // Immediately clear state to prevent stale data
    setJoinRequests([]);
    setShowRoleModal(false);
    setSelectedMember(null);
    
    // Then fetch new data if applicable
    if (selectedTeam && isAdmin) {
      fetchJoinRequests();
    }
  }, [selectedTeam?.team_id]); // Only trigger on team_id change

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshTeams(), fetchJoinRequests()]);
    setRefreshing(false);
  };

  const handleCreateTeam = async () => {
    if (!teamName.trim()) {
      Alert.alert('Error', 'Please enter a team name');
      return;
    }
    
    setLoading(true);
    try {
      await teamsAPI.create(teamName.trim());
      await refreshTeams();
      setShowCreateModal(false);
      setTeamName('');
      Alert.alert('Success', 'Team created successfully!');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create team');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinTeam = async () => {
    if (!inviteCode.trim()) {
      Alert.alert('Error', 'Please enter an invite code');
      return;
    }
    
    setLoading(true);
    try {
      const result = await teamsAPI.joinRequest(inviteCode.trim().toUpperCase());
      setShowJoinModal(false);
      setInviteCode('');
      Alert.alert('Success', `Request sent to join ${result.team_name}`);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to join team');
    } finally {
      setLoading(false);
    }
  };

  const handleRespondRequest = async (request: JoinRequest, action: 'approve' | 'deny') => {
    if (!selectedTeam) return;
    
    try {
      await teamsAPI.respondJoinRequest(selectedTeam.team_id, request.request_id, action);
      await Promise.all([refreshSelectedTeam(), fetchJoinRequests()]);
      Alert.alert('Success', `Request ${action}d`);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || `Failed to ${action} request`);
    }
  };

  const handleUpdateRole = async (role: string) => {
    if (!selectedTeam || !selectedMember) return;
    
    try {
      await teamsAPI.updateMemberRole(selectedTeam.team_id, selectedMember.user_id, role);
      await refreshSelectedTeam();
      setShowRoleModal(false);
      setSelectedMember(null);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update role');
    }
  };

  const handleToggleAdmin = async (member: TeamMember) => {
    if (!selectedTeam) return;
    
    Alert.alert(
      member.is_admin ? 'Remove Admin' : 'Make Admin',
      `${member.is_admin ? 'Remove' : 'Grant'} admin access for ${member.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              await teamsAPI.toggleMemberAdmin(selectedTeam.team_id, member.user_id, !member.is_admin);
              await refreshSelectedTeam();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to update admin status');
            }
          },
        },
      ]
    );
  };

  const handleRemoveMember = async (member: TeamMember) => {
    if (!selectedTeam) return;
    
    Alert.alert(
      'Remove Member',
      `Remove ${member.name} from the team?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await teamsAPI.removeMember(selectedTeam.team_id, member.user_id);
              await refreshSelectedTeam();
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to remove member');
            }
          },
        },
      ]
    );
  };

  const handleLeaveTeam = async () => {
    if (!selectedTeam || !user) return;
    
    // Check if user is the only admin
    const currentMember = selectedTeam.members.find(m => m.user_id === user.user_id);
    const isOnlyAdmin = currentMember?.is_admin && 
      selectedTeam.members.filter(m => m.is_admin).length === 1;
    const hasOtherMembers = selectedTeam.members.length > 1;
    
    if (isOnlyAdmin) {
      // Show options for only admin
      if (hasOtherMembers) {
        // Has other members - can transfer admin or delete
        Alert.alert(
          'You are the only admin',
          'As the only administrator, you must either transfer admin rights to another member or delete the team.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Transfer Admin & Leave',
              onPress: () => showTransferAdminModalUI(),
            },
            {
              text: 'Delete Team',
              style: 'destructive',
              onPress: () => confirmDeleteTeam(),
            },
          ]
        );
      } else {
        // No other members - can only delete
        Alert.alert(
          'Delete Team',
          `You are the only member of "${selectedTeam.name}". Leaving will permanently delete the team and all its data.\n\nThis action cannot be undone.`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete Team',
              style: 'destructive',
              onPress: () => handleDeleteTeam(),
            },
          ]
        );
      }
    } else {
      // Regular member - simple leave
      Alert.alert(
        'Leave Team',
        `Are you sure you want to leave "${selectedTeam.name}"? This action cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Leave Team',
            style: 'destructive',
            onPress: async () => {
              try {
                setLoading(true);
                await teamsAPI.leaveTeam(selectedTeam.team_id);
                await refreshTeams();
                Alert.alert('Success', 'You have left the team');
              } catch (error: any) {
                Alert.alert('Error', error.response?.data?.detail || 'Failed to leave team');
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
    }
  };

  const showTransferAdminModalUI = () => {
    if (!selectedTeam || !user) return;
    
    // Get non-admin members who can be promoted
    const nonAdminMembers = selectedTeam.members.filter(
      m => m.user_id !== user.user_id && !m.is_admin
    );
    
    if (nonAdminMembers.length === 0) {
      Alert.alert('No Members', 'There are no other members to transfer admin rights to.');
      return;
    }
    
    // Show the transfer admin modal
    setShowTransferAdminModal(true);
  };

  const handleTransferAndLeave = async (newAdminId: string, newAdminName: string) => {
    if (!selectedTeam) return;
    
    Alert.alert(
      'Confirm Transfer',
      `Transfer admin rights to ${newAdminName} and leave the team?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Transfer & Leave',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              // First make the new member an admin
              await teamsAPI.toggleMemberAdmin(selectedTeam.team_id, newAdminId, true);
              // Then leave the team
              await teamsAPI.leaveTeam(selectedTeam.team_id);
              await refreshTeams();
              Alert.alert('Success', `Admin rights transferred to ${newAdminName}. You have left the team.`);
            } catch (error: any) {
              Alert.alert('Error', error.response?.data?.detail || 'Failed to transfer admin rights');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const confirmDeleteTeam = () => {
    if (!selectedTeam) return;
    
    Alert.alert(
      'Delete Team',
      `Are you sure you want to permanently delete "${selectedTeam.name}"?\n\nThis will delete:\n• All team practices\n• All team matches\n• All team chats\n\nThis action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Team',
          style: 'destructive',
          onPress: () => handleDeleteTeam(),
        },
      ]
    );
  };

  const handleDeleteTeam = async () => {
    if (!selectedTeam) return;
    
    try {
      setLoading(true);
      await teamsAPI.deleteTeam(selectedTeam.team_id);
      await refreshTeams();
      Alert.alert('Success', 'Team has been permanently deleted');
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Failed to delete team');
    } finally {
      setLoading(false);
    }
  };

  const handleShareInvite = async () => {
    if (!selectedTeam) return;
    
    try {
      await Share.share({
        message: `Join my sports team "${selectedTeam.name}" on Grudge!\n\nInvite Code: ${selectedTeam.invite_code}`,
      });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const renderMember = ({ item }: { item: TeamMember }) => {
    const badge = ROLE_BADGES[item.role];
    const isCurrentUser = item.user_id === user?.user_id;
    
    return (
      <TouchableOpacity
        style={styles.memberCard}
        onPress={() => isAdmin && !isCurrentUser ? setSelectedMember(item) : null}
        disabled={!isAdmin || isCurrentUser}
        activeOpacity={0.7}
      >
        <LinearGradient
          colors={[COLORS.surfaceLight, COLORS.surface]}
          style={styles.memberCardGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {item.picture ? (
            <Image 
              source={{ uri: item.picture }} 
              style={styles.memberAvatarImage}
            />
          ) : (
            <View style={[styles.memberAvatar, { backgroundColor: badge?.color + '30' }]}>
              <MaterialCommunityIcons
                name={badge?.icon as any || 'account'}
                size={28}
                color={badge?.color || COLORS.textSecondary}
              />
            </View>
          )}
          
          <View style={styles.memberInfo}>
            <View style={styles.memberNameRow}>
              <Text style={styles.memberName}>{item.name}</Text>
              {item.dupr_rating && (
                <View style={styles.duprBadge}>
                  <MaterialCommunityIcons name="star" size={12} color={COLORS.warning} />
                  <Text style={styles.duprText}>{item.dupr_rating.toFixed(2)}</Text>
                </View>
              )}
              {isCurrentUser && (
                <View style={styles.youBadge}>
                  <Text style={styles.youBadgeText}>You</Text>
                </View>
              )}
            </View>
            <View style={styles.memberBadges}>
              <View style={[styles.roleBadge, { backgroundColor: badge?.color + '20' }]}>
                <Text style={[styles.roleText, { color: badge?.color }]}>{item.role}</Text>
              </View>
              {item.is_admin && (
                <View style={styles.adminBadge}>
                  <MaterialCommunityIcons name="shield-star" size={12} color={COLORS.accent} />
                  <Text style={styles.adminText}>Admin</Text>
                </View>
              )}
            </View>
            {item.phone && (
              <View style={styles.memberPhoneRow}>
                <MaterialCommunityIcons name="phone" size={14} color={COLORS.textMuted} />
                <Text style={styles.memberPhoneText}>{item.phone}</Text>
              </View>
            )}
          </View>
          
          {isAdmin && !isCurrentUser && (
            <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.textMuted} />
          )}
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  // No team selected
  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <MaterialCommunityIcons name="account-group" size={64} color={COLORS.accent} />
          </View>
          <Text style={styles.emptyTitle}>No Team Yet</Text>
          <Text style={styles.emptyText}>
            Create a new team or join an existing one to get started
          </Text>
          <View style={styles.emptyActions}>
            <Button
              title="Create Team"
              onPress={() => setShowCreateModal(true)}
              style={styles.emptyButton}
            />
            <Button
              title="Join Team"
              onPress={() => setShowJoinModal(true)}
              variant="outline"
              style={styles.emptyButton}
            />
          </View>
        </View>

        {/* Create Team Modal */}
        <Modal visible={showCreateModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Create Team</Text>
              <Input
                label="Team Name"
                placeholder="Enter team name"
                value={teamName}
                onChangeText={setTeamName}
              />
              <View style={styles.modalButtons}>
                <Button
                  title="Cancel"
                  onPress={() => setShowCreateModal(false)}
                  variant="secondary"
                  style={{ flex: 1, marginRight: 8 }}
                />
                <Button
                  title="Create"
                  onPress={handleCreateTeam}
                  loading={loading}
                  style={{ flex: 1, marginLeft: 8 }}
                />
              </View>
            </View>
          </View>
        </Modal>

        {/* Join Team Modal */}
        <Modal visible={showJoinModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Join Team</Text>
              <Input
                label="Invite Code"
                placeholder="Enter invite code"
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
              />
              <View style={styles.modalButtons}>
                <Button
                  title="Cancel"
                  onPress={() => setShowJoinModal(false)}
                  variant="secondary"
                  style={{ flex: 1, marginRight: 8 }}
                />
                <Button
                  title="Join"
                  onPress={handleJoinTeam}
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

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Team Header */}
      <View style={styles.teamHeader}>
        <View style={styles.teamHeaderInfo}>
          <Text style={styles.teamName}>{selectedTeam.name}</Text>
          <Text style={styles.memberCount}>
            {selectedTeam.members.length} member{selectedTeam.members.length !== 1 ? 's' : ''}
          </Text>
        </View>
      </View>

      {/* Admin Actions */}
      {isAdmin && (
        <View style={styles.adminActions}>
          <Pressable 
            style={({ pressed }) => [
              styles.adminButton,
              pressed && { opacity: 0.7 }
            ]}
            onPress={() => setShowInviteModal(true)}
          >
            <View style={[styles.adminButtonGradient, { backgroundColor: COLORS.accent }]}>
              <MaterialCommunityIcons name="account-plus" size={18} color={COLORS.white} />
              <Text style={styles.adminButtonText}>Invite</Text>
            </View>
          </Pressable>
          <TouchableOpacity
            style={styles.adminButtonOutline}
            onPress={() => setShowJoinRequestsModal(true)}
          >
            <MaterialCommunityIcons name="account-clock" size={18} color={COLORS.accent} />
            <Text style={styles.adminButtonTextOutline}>Requests</Text>
            {joinRequests.length > 0 && (
              <View style={styles.requestBadge}>
                <Text style={styles.requestBadgeText}>{joinRequests.length}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.adminButtonOutline}
            onPress={() => {
              setTeamName('');
              setShowCreateModal(true);
            }}
          >
            <MaterialCommunityIcons name="plus" size={18} color={COLORS.accent} />
            <Text style={styles.adminButtonTextOutline}>New</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Members List */}
      <FlatList
        data={selectedTeam.members}
        keyExtractor={(item) => item.user_id}
        renderItem={renderMember}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.accent}
          />
        }
        ListFooterComponent={() => (
          <View style={styles.leaveTeamContainer}>
            <TouchableOpacity 
              style={styles.leaveTeamButton} 
              onPress={handleLeaveTeam}
              disabled={loading}
            >
              <MaterialCommunityIcons name="exit-run" size={20} color={COLORS.error} />
              <Text style={styles.leaveTeamText}>Leave Team</Text>
            </TouchableOpacity>
          </View>
        )}
      />

      {/* Member Actions Modal */}
      <Modal visible={!!selectedMember && !showRoleModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedMember(null)}
        >
          <View style={styles.actionSheet}>
            <View style={styles.actionSheetHandle} />
            <Text style={styles.actionSheetTitle}>{selectedMember?.name}</Text>
            
            <TouchableOpacity
              style={styles.actionItem}
              onPress={() => setShowRoleModal(true)}
            >
              <View style={styles.actionItemIcon}>
                <MaterialCommunityIcons name="account-badge" size={22} color={COLORS.accent} />
              </View>
              <Text style={styles.actionItemText}>Change Role</Text>
              <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.actionItem}
              onPress={() => {
                if (selectedMember) handleToggleAdmin(selectedMember);
                setSelectedMember(null);
              }}
            >
              <View style={styles.actionItemIcon}>
                <MaterialCommunityIcons
                  name={selectedMember?.is_admin ? 'shield-off' : 'shield-star'}
                  size={22}
                  color={COLORS.warning}
                />
              </View>
              <Text style={styles.actionItemText}>
                {selectedMember?.is_admin ? 'Remove Admin' : 'Make Admin'}
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.actionItem, styles.actionItemDanger]}
              onPress={() => {
                if (selectedMember) handleRemoveMember(selectedMember);
                setSelectedMember(null);
              }}
            >
              <View style={[styles.actionItemIcon, styles.actionItemIconDanger]}>
                <MaterialCommunityIcons name="account-remove" size={22} color={COLORS.error} />
              </View>
              <Text style={[styles.actionItemText, { color: COLORS.error }]}>Remove from Team</Text>
            </TouchableOpacity>
            
            <Button
              title="Cancel"
              onPress={() => setSelectedMember(null)}
              variant="secondary"
              style={styles.cancelButton}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Role Selection Modal */}
      <Modal visible={showRoleModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowRoleModal(false)}
        >
          <View style={styles.actionSheet}>
            <View style={styles.actionSheetHandle} />
            <Text style={styles.actionSheetTitle}>Select Role</Text>
            {ROLES.map((role) => {
              const badge = ROLE_BADGES[role];
              return (
                <TouchableOpacity
                  key={role}
                  style={[
                    styles.roleItem,
                    selectedMember?.role === role && styles.roleItemSelected,
                  ]}
                  onPress={() => handleUpdateRole(role)}
                >
                  <View style={[styles.roleItemIcon, { backgroundColor: badge?.color + '20' }]}>
                    <MaterialCommunityIcons
                      name={badge?.icon as any || 'account'}
                      size={22}
                      color={badge?.color || COLORS.textSecondary}
                    />
                  </View>
                  <Text style={styles.roleItemText}>{role}</Text>
                  {selectedMember?.role === role && (
                    <MaterialCommunityIcons name="check-circle" size={22} color={COLORS.accent} />
                  )}
                </TouchableOpacity>
              );
            })}
            <Button
              title="Cancel"
              onPress={() => setShowRoleModal(false)}
              variant="secondary"
              style={styles.cancelButton}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Invite Modal */}
      <Modal visible={showInviteModal} transparent animationType="fade">
        <Pressable 
          style={styles.modalOverlay}
          onPress={() => setShowInviteModal(false)}
        >
          <Pressable style={styles.teamInviteModalContent} onPress={(e) => e.stopPropagation()}>
            <View style={styles.teamInviteHeader}>
              <MaterialCommunityIcons name="account-group" size={48} color={COLORS.accent} />
              <Text style={styles.teamInviteTitle}>Invite to Team</Text>
              <Text style={styles.teamInviteSubtitle}>
                Share this code to invite new members to {selectedTeam?.name}
              </Text>
            </View>
            
            <Pressable 
              style={({ pressed }) => [
                styles.teamInviteCodeContainer,
                pressed && { opacity: 0.7 }
              ]}
              onPress={async () => {
                try {
                  if (Platform.OS === 'web') {
                    await navigator.clipboard.writeText(selectedTeam?.invite_code || '');
                  } else {
                    Clipboard.setString(selectedTeam?.invite_code || '');
                  }
                  Alert.alert('Copied!', 'Invite code copied to clipboard');
                } catch (error) {
                  Alert.alert('Invite Code', selectedTeam?.invite_code || '');
                }
              }}
            >
              <Text style={styles.teamInviteCodeLabel}>Invite Code (tap to copy)</Text>
              <View style={styles.teamInviteCodeRow}>
                <Text style={styles.teamInviteCode}>{selectedTeam?.invite_code}</Text>
                <MaterialCommunityIcons name="content-copy" size={24} color={COLORS.accent} />
              </View>
            </Pressable>
            
            <Pressable 
              style={({ pressed }) => [
                styles.teamInviteShareButton,
                pressed && { opacity: 0.7 }
              ]}
              onPress={handleShareInvite}
            >
              <MaterialCommunityIcons name="share-variant" size={20} color={COLORS.white} />
              <Text style={styles.teamInviteShareText}>Share Invite</Text>
            </Pressable>
            
            <Pressable 
              style={({ pressed }) => [
                styles.teamInviteCloseButton,
                pressed && { opacity: 0.7 }
              ]}
              onPress={() => setShowInviteModal(false)}
            >
              <Text style={styles.teamInviteCloseText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Join Requests Modal */}
      <Modal visible={showJoinRequestsModal} transparent animationType="slide">
        <View style={styles.fullModalContainer}>
          <LinearGradient
            colors={[COLORS.primaryLight, COLORS.primary]}
            style={styles.fullModalGradient}
          >
            <View style={styles.fullModalHeader}>
              <Text style={styles.fullModalTitle}>Join Requests</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowJoinRequestsModal(false)}
              >
                <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={joinRequests}
              keyExtractor={(item) => item.request_id}
              renderItem={({ item }) => (
                <View style={styles.requestCard}>
                  <View style={styles.requestAvatar}>
                    <MaterialCommunityIcons name="account" size={24} color={COLORS.accent} />
                  </View>
                  <View style={styles.requestInfo}>
                    <Text style={styles.requestName}>{item.user_name}</Text>
                    <Text style={styles.requestDate}>
                      {new Date(item.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                  <View style={styles.requestActions}>
                    <TouchableOpacity
                      style={[styles.requestButton, styles.approveButton]}
                      onPress={() => handleRespondRequest(item, 'approve')}
                    >
                      <MaterialCommunityIcons name="check" size={20} color={COLORS.white} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.requestButton, styles.denyButton]}
                      onPress={() => handleRespondRequest(item, 'deny')}
                    >
                      <MaterialCommunityIcons name="close" size={20} color={COLORS.white} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
              ListEmptyComponent={
                <View style={styles.emptyRequests}>
                  <MaterialCommunityIcons name="account-clock" size={48} color={COLORS.textMuted} />
                  <Text style={styles.emptyRequestsText}>No pending requests</Text>
                </View>
              }
              contentContainerStyle={{ flexGrow: 1, padding: 16 }}
            />
          </LinearGradient>
        </View>
      </Modal>

      {/* Create Team Modal */}
      <Modal visible={showCreateModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Create Team</Text>
            <Input
              label="Team Name"
              placeholder="Enter team name"
              value={teamName}
              onChangeText={setTeamName}
            />
            <View style={styles.modalButtons}>
              <Button
                title="Cancel"
                onPress={() => setShowCreateModal(false)}
                variant="secondary"
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                title="Create"
                onPress={handleCreateTeam}
                loading={loading}
                style={{ flex: 1, marginLeft: 8 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Join Team Modal */}
      <Modal visible={showJoinModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Join Team</Text>
            <Input
              label="Invite Code"
              placeholder="Enter invite code"
              value={inviteCode}
              onChangeText={setInviteCode}
              autoCapitalize="characters"
            />
            <View style={styles.modalButtons}>
              <Button
                title="Cancel"
                onPress={() => setShowJoinModal(false)}
                variant="secondary"
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                title="Join"
                onPress={handleJoinTeam}
                loading={loading}
                style={{ flex: 1, marginLeft: 8 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Transfer Admin Modal */}
      <Modal visible={showTransferAdminModal} transparent animationType="slide">
        <View style={styles.transferAdminModalOverlay}>
          <View style={styles.transferAdminModalContent}>
            <View style={styles.transferAdminHeader}>
              <View style={styles.transferAdminIconContainer}>
                <MaterialCommunityIcons name="shield-account" size={40} color={COLORS.warning} />
              </View>
              <Text style={styles.transferAdminTitle}>Transfer Admin Rights</Text>
              <Text style={styles.transferAdminSubtitle}>
                Select a team member to transfer admin rights to before leaving the team.
              </Text>
            </View>
            
            <FlatList
              data={selectedTeam?.members.filter(m => m.user_id !== user?.user_id && !m.is_admin) || []}
              keyExtractor={(item) => item.user_id}
              style={styles.transferAdminList}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.transferAdminMemberCard}
                  onPress={() => {
                    setShowTransferAdminModal(false);
                    handleTransferAndLeave(item.user_id, item.name);
                  }}
                >
                  {item.picture ? (
                    <Image source={{ uri: item.picture }} style={styles.transferAdminAvatar} />
                  ) : (
                    <View style={styles.transferAdminAvatarPlaceholder}>
                      <MaterialCommunityIcons name="account" size={24} color={COLORS.accent} />
                    </View>
                  )}
                  <View style={styles.transferAdminMemberInfo}>
                    <Text style={styles.transferAdminMemberName}>{item.name}</Text>
                    <Text style={styles.transferAdminMemberRole}>{item.role}</Text>
                  </View>
                  <View style={styles.transferAdminSelectButton}>
                    <Text style={styles.transferAdminSelectText}>Select</Text>
                    <MaterialCommunityIcons name="chevron-right" size={18} color={COLORS.accent} />
                  </View>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <View style={styles.transferAdminEmpty}>
                  <MaterialCommunityIcons name="account-off" size={48} color={COLORS.textMuted} />
                  <Text style={styles.transferAdminEmptyText}>No eligible members</Text>
                </View>
              }
            />
            
            <TouchableOpacity
              style={styles.transferAdminCancelButton}
              onPress={() => setShowTransferAdminModal(false)}
            >
              <Text style={styles.transferAdminCancelText}>Cancel</Text>
            </TouchableOpacity>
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
  teamHeader: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  teamHeaderInfo: {},
  teamName: {
    fontSize: 26,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  memberCount: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  adminActions: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 10,
  },
  adminButton: {
    borderRadius: 10,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  adminButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 6,
  },
  adminButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  adminButtonOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    gap: 6,
  },
  adminButtonTextOutline: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  requestBadge: {
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  requestBadgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: 'bold',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  memberCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    ...SHADOWS.small,
  },
  memberCardGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  memberAvatar: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  memberAvatarImage: {
    width: 52,
    height: 52,
    borderRadius: 14,
    marginRight: 14,
  },
  memberInfo: {
    flex: 1,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  youBadge: {
    backgroundColor: COLORS.accentGlow,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  youBadgeText: {
    fontSize: 11,
    color: COLORS.accent,
    fontWeight: '600',
  },
  duprBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warning + '20',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  duprText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.warning,
  },
  memberBadges: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 8,
  },
  roleBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accentGlow,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    gap: 4,
  },
  adminText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
  },
  memberPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  memberPhoneText: {
    fontSize: 13,
    color: COLORS.textSecondary,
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
    fontSize: 26,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    maxWidth: 280,
  },
  emptyActions: {
    marginTop: 32,
    width: '100%',
    maxWidth: 280,
    gap: 12,
  },
  emptyButton: {
    width: '100%',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.primaryLight,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 24,
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 16,
  },
  actionSheet: {
    backgroundColor: COLORS.primaryLight,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
  },
  actionSheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: COLORS.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  actionSheetTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 20,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  actionItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  actionItemIconDanger: {
    backgroundColor: COLORS.error + '20',
  },
  actionItemDanger: {
    borderBottomWidth: 0,
  },
  actionItemText: {
    flex: 1,
    fontSize: 16,
    color: COLORS.text,
  },
  cancelButton: {
    marginTop: 20,
  },
  roleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: COLORS.surface,
  },
  roleItemSelected: {
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
  },
  roleItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  roleItemText: {
    flex: 1,
    fontSize: 16,
    color: COLORS.text,
    fontWeight: '500',
  },
  inviteCodeContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
  },
  inviteCodeLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  inviteCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inviteCode: {
    fontSize: 36,
    fontWeight: 'bold',
    color: COLORS.accent,
    letterSpacing: 4,
  },
  fullModalContainer: {
    flex: 1,
    marginTop: 60,
  },
  fullModalGradient: {
    flex: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  fullModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  fullModalTitle: {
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
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  requestAvatar: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.accentGlow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  requestInfo: {
    flex: 1,
  },
  requestName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  requestDate: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  requestButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  approveButton: {
    backgroundColor: COLORS.success,
  },
  denyButton: {
    backgroundColor: COLORS.error,
  },
  emptyRequests: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyRequestsText: {
    fontSize: 16,
    color: COLORS.textMuted,
    marginTop: 12,
  },
  // Team Invite Modal styles
  teamInviteModalContent: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 20,
    padding: 24,
    width: '90%',
    maxWidth: 340,
    alignItems: 'center',
  },
  teamInviteHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  teamInviteTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 12,
  },
  teamInviteSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  teamInviteCodeContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    width: '100%',
    marginBottom: 20,
  },
  teamInviteCodeLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  teamInviteCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  teamInviteCode: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.accent,
    letterSpacing: 2,
  },
  teamInviteShareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.accent,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    width: '100%',
    gap: 8,
    marginBottom: 12,
  },
  teamInviteShareText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
  },
  teamInviteCloseButton: {
    backgroundColor: COLORS.surface,
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 12,
  },
  teamInviteCloseText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  leaveTeamContainer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 20,
  },
  leaveTeamButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.error,
    backgroundColor: 'rgba(255, 82, 82, 0.1)',
  },
  leaveTeamText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.error,
  },
  // Transfer Admin Modal Styles
  transferAdminModalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  transferAdminModalContent: {
    backgroundColor: COLORS.primaryLight,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  transferAdminHeader: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  transferAdminIconContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.warning + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  transferAdminTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 8,
  },
  transferAdminSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 20,
  },
  transferAdminList: {
    maxHeight: 300,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  transferAdminMemberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    ...SHADOWS.small,
  },
  transferAdminAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 14,
  },
  transferAdminAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.accentGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  transferAdminMemberInfo: {
    flex: 1,
  },
  transferAdminMemberName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  transferAdminMemberRole: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  transferAdminSelectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accentGlow,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 4,
  },
  transferAdminSelectText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
  },
  transferAdminEmpty: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  transferAdminEmptyText: {
    fontSize: 16,
    color: COLORS.textMuted,
    marginTop: 12,
  },
  transferAdminCancelButton: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 20,
    marginTop: 16,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  transferAdminCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
