import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  Alert,
  Modal,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../../src/utils/constants';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTeam } from '../../src/contexts/TeamContext';
import { chatAPI, leaguesAPI } from '../../src/services/api';
import { Chat, ChatMessage, League } from '../../src/types';

type ChatScope = 'team' | 'league' | 'inter-team';
type ChatFilter = 'all' | 'today' | 'week' | 'month';

interface LeagueTeamInfo {
  team_id: string;
  team_name: string;
}

export default function ChatScreen() {
  const { user } = useAuth();
  const { selectedTeam } = useTeam();
  const [chat, setChat] = useState<Chat | null>(null);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  
  // Chat scope state
  const [chatScope, setChatScope] = useState<ChatScope>('team');
  const [showScopeModal, setShowScopeModal] = useState(false);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedLeague, setSelectedLeague] = useState<League | null>(null);
  const [leagueTeams, setLeagueTeams] = useState<LeagueTeamInfo[]>([]);
  const [selectedInterTeam, setSelectedInterTeam] = useState<LeagueTeamInfo | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Fetch leagues to determine if inter-team/league chat is available
  const fetchLeagues = useCallback(async () => {
    try {
      const data = await leaguesAPI.getAll();
      setLeagues(data);
      if (data.length > 0) {
        setSelectedLeague(data[0]);
        // Get other teams in the league (excluding current team)
        const otherTeams = data[0].teams.filter(
          (t: LeagueTeamInfo) => t.team_id !== selectedTeam?.team_id
        );
        setLeagueTeams(otherTeams);
      }
    } catch (error) {
      console.error('Failed to fetch leagues:', error);
    }
  }, [selectedTeam]);

  useEffect(() => {
    if (selectedTeam) {
      fetchLeagues();
    }
  }, [selectedTeam, fetchLeagues]);

  const getChatReferenceId = useCallback(() => {
    if (chatScope === 'team') {
      return selectedTeam?.team_id || '';
    } else if (chatScope === 'league') {
      return selectedLeague?.league_id || '';
    } else if (chatScope === 'inter-team' && selectedInterTeam) {
      // For inter-team chat, use a combined ID (sorted to ensure consistency)
      const ids = [selectedTeam?.team_id, selectedInterTeam.team_id].sort();
      return `interteam_${ids[0]}_${ids[1]}`;
    }
    return selectedTeam?.team_id || '';
  }, [chatScope, selectedTeam, selectedLeague, selectedInterTeam]);

  const getChatType = useCallback(() => {
    if (chatScope === 'league') return 'league';
    if (chatScope === 'inter-team') return 'interteam';
    return 'team';
  }, [chatScope]);

  const fetchChat = useCallback(async () => {
    if (!selectedTeam) return;
    
    const refId = getChatReferenceId();
    if (!refId) return;
    
    try {
      const data = await chatAPI.get(getChatType(), refId);
      setChat(data);
    } catch (error: any) {
      // If chat doesn't exist yet, set empty
      if (error.response?.status === 404) {
        setChat({ chat_id: '', chat_type: getChatType(), reference_id: refId, messages: [], team_ids: [] });
      } else {
        console.error('Failed to fetch chat:', error);
      }
    }
  }, [selectedTeam, getChatReferenceId, getChatType]);

  useEffect(() => {
    fetchChat();
    
    // Poll for new messages
    const interval = setInterval(fetchChat, 5000);
    return () => clearInterval(interval);
  }, [fetchChat]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchChat();
    setRefreshing(false);
  };

  const handleSend = async () => {
    if (!selectedTeam || !message.trim()) return;
    
    const refId = getChatReferenceId();
    if (!refId) return;
    
    try {
      await chatAPI.sendMessage(getChatType(), refId, message.trim());
      setMessage('');
      await fetchChat();
      setTimeout(() => flatListRef.current?.scrollToEnd(), 100);
    } catch (error) {
      console.error('Failed to send message:', error);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  const handleClearChat = async () => {
    if (!selectedTeam) return;
    
    const refId = getChatReferenceId();
    if (!refId) return;
    
    try {
      await chatAPI.clearMessages(getChatType(), refId);
      setChat(prev => prev ? { ...prev, messages: [] } : null);
      setShowClearConfirm(false);
      Alert.alert('Success', 'Chat cleared');
    } catch (error) {
      console.error('Failed to clear chat:', error);
      Alert.alert('Error', 'Failed to clear chat');
    }
  };

  const handleScopeChange = (scope: ChatScope, interTeam?: LeagueTeamInfo) => {
    setChatScope(scope);
    if (scope === 'inter-team' && interTeam) {
      setSelectedInterTeam(interTeam);
    } else {
      setSelectedInterTeam(null);
    }
    setShowScopeModal(false);
    setChat(null); // Clear current chat while loading new one
  };

  const filterMessages = (messages: ChatMessage[]): ChatMessage[] => {
    if (filter === 'all') return messages;
    
    const now = new Date();
    let cutoff: Date;
    
    switch (filter) {
      case 'today':
        cutoff = new Date(now.setHours(0, 0, 0, 0));
        break;
      case 'week':
        cutoff = new Date(now.setDate(now.getDate() - 7));
        break;
      case 'month':
        cutoff = new Date(now.setMonth(now.getMonth() - 1));
        break;
      default:
        return messages;
    }
    
    return messages.filter(m => new Date(m.created_at) >= cutoff);
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / 86400000);
    
    if (diffDays === 0) {
      return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return date.toLocaleDateString('en-US', { weekday: 'short' });
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  };

  const getScopeTitle = () => {
    if (chatScope === 'team') return 'Team Chat';
    if (chatScope === 'league') return 'League Chat';
    if (chatScope === 'inter-team' && selectedInterTeam) {
      return `Chat with ${selectedInterTeam.team_name}`;
    }
    return 'Chat';
  };

  const getScopeIcon = () => {
    if (chatScope === 'team') return 'account-group';
    if (chatScope === 'league') return 'trophy';
    if (chatScope === 'inter-team') return 'account-multiple';
    return 'chat';
  };

  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    const isCurrentUser = item.sender_id === user?.user_id;
    const messages = filterMessages(chat?.messages || []);
    const prevMessage = index > 0 ? messages[index - 1] : null;
    const showName = !prevMessage || prevMessage.sender_id !== item.sender_id;
    
    return (
      <View style={[
        styles.messageContainer,
        isCurrentUser ? styles.messageContainerRight : styles.messageContainerLeft,
      ]}>
        {!isCurrentUser && showName && (
          <View style={styles.senderRow}>
            {item.sender_picture ? (
              <Image source={{ uri: item.sender_picture }} style={styles.senderAvatar} />
            ) : (
              <View style={styles.senderAvatarPlaceholder}>
                <Text style={styles.senderAvatarText}>
                  {item.sender_name.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <Text style={styles.senderName}>{item.sender_name}</Text>
          </View>
        )}
        <View style={[
          styles.messageBubble,
          isCurrentUser ? styles.messageBubbleRight : styles.messageBubbleLeft,
          !isCurrentUser && !showName && styles.messageBubbleLeftContinue,
        ]}>
          <Text style={[
            styles.messageText,
            isCurrentUser ? styles.messageTextRight : styles.messageTextLeft,
          ]}>
            {item.content}
          </Text>
          <Text style={[
            styles.messageTime,
            isCurrentUser ? styles.messageTimeRight : styles.messageTimeLeft,
          ]}>
            {formatTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  const isInLeague = leagues.length > 0;

  if (!selectedTeam) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="chat" size={80} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No Team Selected</Text>
          <Text style={styles.emptyText}>Join or create a team to start chatting</Text>
        </View>
      </SafeAreaView>
    );
  }

  const filteredMessages = filterMessages(chat?.messages || []);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={100}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <TouchableOpacity 
              style={styles.scopeSelector}
              onPress={() => isInLeague && setShowScopeModal(true)}
              disabled={!isInLeague}
            >
              <MaterialCommunityIcons name={getScopeIcon()} size={20} color={COLORS.accent} />
              <Text style={styles.headerTitle}>{getScopeTitle()}</Text>
              {isInLeague && (
                <MaterialCommunityIcons name="chevron-down" size={20} color={COLORS.textMuted} />
              )}
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.clearButton}
              onPress={() => setShowClearConfirm(true)}
            >
              <MaterialCommunityIcons name="delete-outline" size={22} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          
          <View style={styles.filterContainer}>
            {(['all', 'today', 'week', 'month'] as ChatFilter[]).map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.filterButton, filter === f && styles.filterButtonActive]}
                onPress={() => setFilter(f)}
              >
                <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Messages */}
        <FlatList
          ref={flatListRef}
          data={filteredMessages}
          keyExtractor={(item) => item.message_id}
          renderItem={renderMessage}
          contentContainerStyle={styles.messagesList}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.accent}
            />
          }
          onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
          ListEmptyComponent={
            <View style={styles.emptyMessages}>
              <MaterialCommunityIcons name="chat-outline" size={48} color={COLORS.textMuted} />
              <Text style={styles.emptyMessagesText}>No messages yet</Text>
              <Text style={styles.emptyMessagesSubtext}>Start the conversation!</Text>
            </View>
          }
        />

        {/* Input */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Type a message..."
            placeholderTextColor={COLORS.textMuted}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity
            style={[styles.sendButton, !message.trim() && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={!message.trim()}
          >
            <MaterialCommunityIcons
              name="send"
              size={24}
              color={message.trim() ? COLORS.white : COLORS.textMuted}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Chat Scope Selection Modal */}
      <Modal visible={showScopeModal} transparent animationType="fade">
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowScopeModal(false)}
        >
          <View style={styles.scopeModalContent}>
            <Text style={styles.scopeModalTitle}>Select Chat</Text>
            
            {/* Team Chat Option */}
            <TouchableOpacity 
              style={[styles.scopeOption, chatScope === 'team' && styles.scopeOptionActive]}
              onPress={() => handleScopeChange('team')}
            >
              <View style={styles.scopeOptionIcon}>
                <MaterialCommunityIcons name="account-group" size={24} color={chatScope === 'team' ? COLORS.accent : COLORS.textSecondary} />
              </View>
              <View style={styles.scopeOptionContent}>
                <Text style={[styles.scopeOptionTitle, chatScope === 'team' && styles.scopeOptionTitleActive]}>
                  Team Chat
                </Text>
                <Text style={styles.scopeOptionSubtitle}>Chat with your team members</Text>
              </View>
              {chatScope === 'team' && (
                <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
              )}
            </TouchableOpacity>

            {/* League Chat Option */}
            {selectedLeague && (
              <TouchableOpacity 
                style={[styles.scopeOption, chatScope === 'league' && styles.scopeOptionActive]}
                onPress={() => handleScopeChange('league')}
              >
                <View style={styles.scopeOptionIcon}>
                  <MaterialCommunityIcons name="trophy" size={24} color={chatScope === 'league' ? COLORS.accent : COLORS.textSecondary} />
                </View>
                <View style={styles.scopeOptionContent}>
                  <Text style={[styles.scopeOptionTitle, chatScope === 'league' && styles.scopeOptionTitleActive]}>
                    League Chat
                  </Text>
                  <Text style={styles.scopeOptionSubtitle}>{selectedLeague.name} - All teams</Text>
                </View>
                {chatScope === 'league' && (
                  <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                )}
              </TouchableOpacity>
            )}

            {/* Inter-team Chat Options */}
            {leagueTeams.length > 0 && (
              <>
                <Text style={styles.scopeSectionTitle}>Chat with Other Teams</Text>
                <ScrollView style={styles.teamsList} showsVerticalScrollIndicator={false}>
                  {leagueTeams.map((team) => (
                    <TouchableOpacity 
                      key={team.team_id}
                      style={[
                        styles.scopeOption, 
                        chatScope === 'inter-team' && selectedInterTeam?.team_id === team.team_id && styles.scopeOptionActive
                      ]}
                      onPress={() => handleScopeChange('inter-team', team)}
                    >
                      <View style={styles.scopeOptionIcon}>
                        <MaterialCommunityIcons 
                          name="account-multiple" 
                          size={24} 
                          color={chatScope === 'inter-team' && selectedInterTeam?.team_id === team.team_id ? COLORS.accent : COLORS.textSecondary} 
                        />
                      </View>
                      <View style={styles.scopeOptionContent}>
                        <Text style={[
                          styles.scopeOptionTitle, 
                          chatScope === 'inter-team' && selectedInterTeam?.team_id === team.team_id && styles.scopeOptionTitleActive
                        ]}>
                          {team.team_name}
                        </Text>
                        <Text style={styles.scopeOptionSubtitle}>Private team-to-team chat</Text>
                      </View>
                      {chatScope === 'inter-team' && selectedInterTeam?.team_id === team.team_id && (
                        <MaterialCommunityIcons name="check" size={20} color={COLORS.accent} />
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Clear Chat Confirmation Modal */}
      <Modal visible={showClearConfirm} transparent animationType="fade">
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalContent}>
            <MaterialCommunityIcons name="delete-alert" size={48} color={COLORS.error} />
            <Text style={styles.confirmModalTitle}>Clear Chat?</Text>
            <Text style={styles.confirmModalText}>
              This will clear all messages from this chat view. This action cannot be undone.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity 
                style={styles.confirmCancelButton}
                onPress={() => setShowClearConfirm(false)}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.confirmDeleteButton}
                onPress={handleClearChat}
              >
                <Text style={styles.confirmDeleteText}>Clear</Text>
              </TouchableOpacity>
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
  keyboardView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  scopeSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  clearButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  filterButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
  },
  filterButtonActive: {
    backgroundColor: COLORS.accent,
  },
  filterText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexGrow: 1,
  },
  messageContainer: {
    marginBottom: 8,
    maxWidth: '80%',
  },
  messageContainerLeft: {
    alignSelf: 'flex-start',
  },
  messageContainerRight: {
    alignSelf: 'flex-end',
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    marginLeft: 4,
    gap: 8,
  },
  senderAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  senderAvatarPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.accent + '40',
    justifyContent: 'center',
    alignItems: 'center',
  },
  senderAvatarText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
  },
  senderName: {
    fontSize: 12,
    color: COLORS.accent,
    fontWeight: '600',
  },
  messageBubble: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  messageBubbleLeft: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 4,
  },
  messageBubbleLeftContinue: {
    marginLeft: 32,
  },
  messageBubbleRight: {
    backgroundColor: COLORS.accent,
    borderTopRightRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  messageTextLeft: {
    color: COLORS.text,
  },
  messageTextRight: {
    color: COLORS.white,
  },
  messageTime: {
    fontSize: 10,
    marginTop: 4,
  },
  messageTimeLeft: {
    color: COLORS.textMuted,
  },
  messageTimeRight: {
    color: COLORS.white + '99',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 12,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 15,
    maxHeight: 100,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: COLORS.surfaceLight,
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
  emptyMessages: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyMessagesText: {
    fontSize: 18,
    color: COLORS.textSecondary,
    marginTop: 16,
  },
  emptyMessagesSubtext: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  scopeModalContent: {
    backgroundColor: COLORS.primaryLight,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '70%',
  },
  scopeModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 20,
  },
  scopeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    marginBottom: 8,
  },
  scopeOptionActive: {
    backgroundColor: COLORS.accentGlow,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  scopeOptionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  scopeOptionContent: {
    flex: 1,
  },
  scopeOptionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  scopeOptionTitleActive: {
    color: COLORS.accent,
  },
  scopeOptionSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  scopeSectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 16,
    marginBottom: 12,
    paddingLeft: 4,
  },
  teamsList: {
    maxHeight: 200,
  },
  confirmModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  confirmModalContent: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    ...SHADOWS.large,
  },
  confirmModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 16,
  },
  confirmModalText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  confirmModalButtons: {
    flexDirection: 'row',
    marginTop: 24,
    gap: 12,
  },
  confirmCancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  confirmCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  confirmDeleteButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.error,
    alignItems: 'center',
  },
  confirmDeleteText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
  },
});
