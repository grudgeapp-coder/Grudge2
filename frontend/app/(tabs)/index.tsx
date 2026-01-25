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
  Share,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, ROLE_BADGES } from '../../src/utils/constants';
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
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [teamName, setTeamName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);

  const isAdmin = selectedTeam?.members.find(m => m.user_id === user?.user_id)?.is_admin ?? false;

  const fetchJoinRequests = useCallback(async () => {
    if (!selectedTeam || !isAdmin) return;
    try {
      const requests = await teamsAPI.getJoinRequests(selectedTeam.team_id);
      setJoinRequests(requests);
    } catch (error) {
      console.error('Failed to fetch join requests:', error);
    }
  }, [selectedTeam, isAdmin]);

  useEffect(() => {
    if (selectedTeam && isAdmin) {
      fetchJoinRequests();
    }
  }, [selectedTeam, isAdmin, fetchJoinRequests]);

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

  const handleShareInvite = async () => {
    if (!selectedTeam) return;
    
    try {
      await Share.share({
        message: `Join my pickleball team "${selectedTeam.name}" on Grudge!\n\nInvite Code: ${selectedTeam.invite_code}`,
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
      >
        <View style={styles.memberAvatar}>
          <MaterialCommunityIcons
            name="account"
            size={32}
            color={COLORS.textSecondary}
          />
        </View>
        
        <View style={styles.memberInfo}>
          <View style={styles.memberNameRow}>
            <Text style={styles.memberName}>{item.name}</Text>
            {isCurrentUser && <Text style={styles.youBadge}>(You)</Text>}
          </View>
          <View style={styles.memberBadges}>
            <View style={[styles.roleBadge, { backgroundColor: badge?.color + '30' }]}>
              <MaterialCommunityIcons
                name={badge?.icon as any || 'account'}
                size={14}
                color={badge?.color || COLORS.textSecondary}
              />
              <Text style={[styles.roleText, { color: badge?.color }]}>{item.role}</Text>
            </View>
            {item.is_admin && (
              <View style={styles.adminBadge}>
                <MaterialCommunityIcons name="shield-star" size={14} color={COLORS.accent} />
                <Text style={styles.adminText}>Admin</Text>
              </View>
            )}
          </View>
        </View>
        
        {isAdmin && !isCurrentUser && (
          <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.textMuted} />
        )}
      </TouchableOpacity>
    );
  };

  // No team selected
  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="account-group" size={80} color={COLORS.textMuted} />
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
        <Text style={styles.teamName}>{selectedTeam.name}</Text>
        <Text style={styles.memberCount}>
          {selectedTeam.members.length} member{selectedTeam.members.length !== 1 ? 's' : ''}
        </Text>
      </View>

      {/* Admin Actions */}
      {isAdmin && (
        <View style={styles.adminActions}>
          <TouchableOpacity style={styles.adminButton} onPress={() => setShowInviteModal(true)}>
            <MaterialCommunityIcons name="account-plus" size={20} color={COLORS.accent} />
            <Text style={styles.adminButtonText}>Invite</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.adminButton}
            onPress={() => setShowJoinRequestsModal(true)}
          >
            <MaterialCommunityIcons name="account-clock" size={20} color={COLORS.accent} />
            <Text style={styles.adminButtonText}>Requests</Text>
            {joinRequests.length > 0 && (
              <View style={styles.requestBadge}>
                <Text style={styles.requestBadgeText}>{joinRequests.length}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.adminButton}
            onPress={() => {
              setTeamName('');
              setShowCreateModal(true);
            }}
          >
            <MaterialCommunityIcons name="plus" size={20} color={COLORS.accent} />
            <Text style={styles.adminButtonText}>New Team</Text>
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
      />

      {/* Member Actions Modal */}
      <Modal visible={!!selectedMember && !showRoleModal} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedMember(null)}
        >
          <View style={styles.actionSheet}>
            <Text style={styles.actionSheetTitle}>{selectedMember?.name}</Text>
            
            <TouchableOpacity
              style={styles.actionItem}
              onPress={() => setShowRoleModal(true)}
            >
              <MaterialCommunityIcons name="account-badge" size={24} color={COLORS.text} />
              <Text style={styles.actionItemText}>Change Role</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.actionItem}
              onPress={() => {
                if (selectedMember) handleToggleAdmin(selectedMember);
                setSelectedMember(null);
              }}
            >
              <MaterialCommunityIcons
                name={selectedMember?.is_admin ? 'shield-off' : 'shield-star'}
                size={24}
                color={COLORS.text}
              />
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
              <MaterialCommunityIcons name="account-remove" size={24} color={COLORS.error} />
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
                  <MaterialCommunityIcons
                    name={badge?.icon as any || 'account'}
                    size={24}
                    color={badge?.color || COLORS.textSecondary}
                  />
                  <Text style={styles.roleItemText}>{role}</Text>
                  {selectedMember?.role === role && (
                    <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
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
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Invite to Team</Text>
            <View style={styles.inviteCodeContainer}>
              <Text style={styles.inviteCodeLabel}>Invite Code</Text>
              <Text style={styles.inviteCode}>{selectedTeam.invite_code}</Text>
            </View>
            <Button
              title="Share Invite"
              onPress={handleShareInvite}
              icon={<MaterialCommunityIcons name="share" size={20} color={COLORS.white} style={{ marginRight: 8 }} />}
            />
            <Button
              title="Close"
              onPress={() => setShowInviteModal(false)}
              variant="secondary"
              style={{ marginTop: 12 }}
            />
          </View>
        </View>
      </Modal>

      {/* Join Requests Modal */}
      <Modal visible={showJoinRequestsModal} transparent animationType="slide">
        <View style={styles.fullModalContainer}>
          <View style={styles.fullModalHeader}>
            <Text style={styles.fullModalTitle}>Join Requests</Text>
            <TouchableOpacity onPress={() => setShowJoinRequestsModal(false)}>
              <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
          <FlatList
            data={joinRequests}
            keyExtractor={(item) => item.request_id}
            renderItem={({ item }) => (
              <View style={styles.requestCard}>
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
    paddingTop: 16,
    paddingBottom: 12,
  },
  teamName: {
    fontSize: 24,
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
    gap: 12,
  },
  adminButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  adminButtonText: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '500',
  },
  requestBadge: {
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginLeft: 4,
  },
  requestBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  memberAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  memberInfo: {
    flex: 1,
  },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  youBadge: {
    fontSize: 12,
    color: COLORS.accent,
    marginLeft: 8,
  },
  memberBadges: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 8,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    gap: 4,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '500',
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accent + '30',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    gap: 4,
  },
  adminText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.accent,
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
    marginTop: 16,
  },
  actionSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.primary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  actionSheetTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 20,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 16,
  },
  actionItemDanger: {
    borderBottomWidth: 0,
  },
  actionItemText: {
    fontSize: 16,
    color: COLORS.text,
  },
  cancelButton: {
    marginTop: 16,
  },
  roleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: COLORS.surface,
    gap: 12,
  },
  roleItemSelected: {
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  roleItemText: {
    flex: 1,
    fontSize: 16,
    color: COLORS.text,
  },
  inviteCodeContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  inviteCodeLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  inviteCode: {
    fontSize: 32,
    fontWeight: 'bold',
    color: COLORS.accent,
    letterSpacing: 4,
  },
  fullModalContainer: {
    flex: 1,
    backgroundColor: COLORS.primary,
    marginTop: 50,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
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
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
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
    borderRadius: 20,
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
});
