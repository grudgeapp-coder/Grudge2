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
import { chatAPI, leaguesAPI, usersAPI, practicesAPI } from '../../src/services/api';
import { Chat, ChatMessage, League, Practice } from '../../src/types';

type ChatMode = 'conversations' | 'chat';
type ChatType = 'team' | 'league' | 'inter-team' | 'dm' | 'practice';

interface LeagueTeamInfo {
  team_id: string;
  team_name: string;
}

interface DmConversation {
  other_user_id: string;
  other_user_name: string;
  other_user_picture?: string;
  last_message?: string;
  last_message_time?: string;
  unread_count?: number;
}

interface TeamUser {
  user_id: string;
  name: string;
  picture?: string;
  team_name?: string;  // For league members from other teams
  isLeagueMember?: boolean;  // Flag to indicate this is from league, not team
}

export default function ChatScreen() {
  const { user } = useAuth();
  const { selectedTeam } = useTeam();
  
  // Mode state - conversations list or active chat
  const [mode, setMode] = useState<ChatMode>('conversations');
  const [chatType, setChatType] = useState<ChatType>('team');
  
  // Chat data
  const [chat, setChat] = useState<Chat | null>(null);
  const [message, setMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const flatListRef = useRef<FlatList>(null);
  
  // Conversations data
  const [dmConversations, setDmConversations] = useState<DmConversation[]>([]);
  const [practices, setPractices] = useState<Practice[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [leagueTeams, setLeagueTeams] = useState<LeagueTeamInfo[]>([]);
  
  // Selected items for active chat
  const [selectedDmUser, setSelectedDmUser] = useState<DmConversation | null>(null);
  const [selectedPractice, setSelectedPractice] = useState<Practice | null>(null);
  const [selectedLeague, setSelectedLeague] = useState<League | null>(null);
  const [selectedInterTeam, setSelectedInterTeam] = useState<LeagueTeamInfo | null>(null);
  
  // Modals
  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [teamUsers, setTeamUsers] = useState<TeamUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  
  // Unread counts
  const [unreadCounts, setUnreadCounts] = useState<{[key: string]: number}>({});
  const [totalUnread, setTotalUnread] = useState(0);

  // Fetch unread counts
  const fetchUnreadCounts = useCallback(async () => {
    try {
      const data = await chatAPI.getUnreadCounts();
      setUnreadCounts(data.counts || {});
      setTotalUnread(data.total_unread || 0);
    } catch (error) {
      console.error('Failed to fetch unread counts:', error);
    }
  }, []);

  // Mark chat as read when opening
  const markChatAsRead = useCallback(async (type: string, referenceId: string) => {
    try {
      await chatAPI.markAsRead(type, referenceId);
      // Update local counts
      const chatKey = `${type}:${referenceId}`;
      setUnreadCounts(prev => {
        const newCounts = { ...prev };
        delete newCounts[chatKey];
        return newCounts;
      });
      // Recalculate total
      setTotalUnread(prev => Math.max(0, prev - (unreadCounts[chatKey] || 0)));
    } catch (error) {
      console.error('Failed to mark chat as read:', error);
    }
  }, [unreadCounts]);

  // Get unread count for a specific chat
  const getUnreadCount = useCallback((type: string, referenceId: string) => {
    const chatKey = `${type}:${referenceId}`;
    return unreadCounts[chatKey] || 0;
  }, [unreadCounts]);

  // Fetch all conversations data for a specific team
  const fetchConversationsForTeam = async (teamId: string, teamLeagueId: string | null | undefined) => {
    if (!teamId) return;
    
    console.log('[CHAT DEBUG] Fetching conversations for team:', teamId, 'team league_id:', teamLeagueId);
    
    try {
      // Fetch DM conversations
      const dmsRaw = await chatAPI.getDmConversations();
      // Transform backend format to frontend format
      const dms = dmsRaw.map((dm: any) => ({
        chat_id: dm.chat_id,
        reference_id: dm.reference_id,
        other_user_id: dm.other_user?.user_id || dm.other_user_id,
        other_user_name: dm.other_user?.name || dm.other_user_name,
        other_user_picture: dm.other_user?.picture || dm.other_user_picture,
        last_message: typeof dm.last_message === 'object' ? dm.last_message?.content : dm.last_message,
        last_message_time: dm.last_message_time,
      }));
      setDmConversations(dms);
      
      // Fetch practices user is attending (for practice chats)
      const practiceData = await practicesAPI.getAll(teamId);
      const attendingPractices = practiceData.filter((p: Practice) => 
        p.attendees.some(a => a.user_id === user?.user_id && a.status === 'going')
      );
      setPractices(attendingPractices);
      
      // IMPORTANT: If the team is not in any league, don't show any league options
      if (!teamLeagueId) {
        console.log('[CHAT DEBUG] Team has no league_id, clearing all league state');
        setLeagues([]);
        setLeagueTeams([]);
        setSelectedLeague(null);
        return;
      }
      
      // Team IS in a league - fetch that specific league
      try {
        const leagueData = await leaguesAPI.get(teamLeagueId);
        console.log('[CHAT DEBUG] Fetched league:', leagueData.name, 'teams:', leagueData.teams?.map((t: any) => t.team_id));
        
        // Verify this team is actually in this league
        const isTeamInLeague = leagueData.teams && leagueData.teams.some((t: LeagueTeamInfo) => t.team_id === teamId);
        console.log('[CHAT DEBUG] Is team in league?', isTeamInLeague);
        
        if (isTeamInLeague) {
          setLeagues([leagueData]);
          setSelectedLeague(leagueData);
          
          // Get other teams in the league
          const otherTeams = leagueData.teams.filter(
            (t: LeagueTeamInfo) => t.team_id !== teamId
          );
          setLeagueTeams(otherTeams);
          console.log('[CHAT DEBUG] Set league and', otherTeams.length, 'other teams');
        } else {
          // Team not actually in this league (data inconsistency)
          console.log('[CHAT DEBUG] Team not found in league, clearing state');
          setLeagues([]);
          setLeagueTeams([]);
          setSelectedLeague(null);
        }
      } catch (error) {
        console.log('[CHAT DEBUG] Failed to fetch league, clearing state');
        setLeagues([]);
        setLeagueTeams([]);
        setSelectedLeague(null);
      }
    } catch (error) {
      console.error('Failed to fetch conversations:', error);
      // Clear on error too
      setLeagues([]);
      setLeagueTeams([]);
      setSelectedLeague(null);
    }
  };

  // Clear state and refetch when team changes
  useEffect(() => {
    console.log('[CHAT DEBUG] useEffect triggered - selectedTeam changed to:', selectedTeam?.team_id, selectedTeam?.name, 'league_id:', selectedTeam?.league_id);
    
    // Immediately clear all conversation state to prevent stale data
    setDmConversations([]);
    setPractices([]);
    setLeagues([]);
    setLeagueTeams([]);
    setSelectedLeague(null);
    setChat(null);
    setMode('conversations');
    
    // Then fetch new data for the selected team using the current team_id and league_id
    if (selectedTeam?.team_id) {
      fetchConversationsForTeam(selectedTeam.team_id, selectedTeam.league_id);
      fetchUnreadCounts();
    }
  }, [selectedTeam?.team_id, selectedTeam?.league_id, user?.user_id]); // Trigger on team_id, league_id, or user change

  // Fetch active chat messages
  const fetchChat = useCallback(async () => {
    if (!selectedTeam || mode !== 'chat') return;
    
    try {
      let data;
      let chatRef = '';
      let type = chatType;
      
      if (chatType === 'dm' && selectedDmUser) {
        data = await chatAPI.getDmChat(selectedDmUser.other_user_id);
        // Extract reference ID from DM data
        if (data?.reference_id) {
          chatRef = data.reference_id;
          type = 'dm';
        }
      } else if (chatType === 'practice' && selectedPractice) {
        data = await chatAPI.getPracticeAttendeeChat(selectedPractice.practice_id);
        chatRef = selectedPractice.practice_id;
        type = 'practice';
      } else if (chatType === 'team') {
        data = await chatAPI.get('team', selectedTeam.team_id);
        chatRef = selectedTeam.team_id;
        type = 'team';
      } else if (chatType === 'league' && selectedLeague) {
        data = await chatAPI.get('league', selectedLeague.league_id);
        chatRef = selectedLeague.league_id;
        type = 'league';
      } else if (chatType === 'inter-team' && selectedInterTeam) {
        const ids = [selectedTeam.team_id, selectedInterTeam.team_id].sort();
        const interteamRef = `interteam_${ids[0]}_${ids[1]}`;
        data = await chatAPI.get('interteam', interteamRef);
        chatRef = interteamRef;
        type = 'interteam' as any; // Backend uses 'interteam', frontend uses 'inter-team'
      }
      
      // Mark chat as read when opening
      if (chatRef && type) {
        markChatAsRead(type, chatRef);
      }
      
      setChat(data || { chat_id: '', chat_type: chatType as any, reference_id: '', messages: [], team_ids: [] });
    } catch (error: any) {
      if (error.response?.status === 404) {
        setChat({ chat_id: '', chat_type: chatType as any, reference_id: '', messages: [], team_ids: [] });
      } else {
        console.error('Failed to fetch chat:', error);
      }
    }
  }, [selectedTeam, mode, chatType, selectedDmUser, selectedPractice, selectedLeague, selectedInterTeam, markChatAsRead]);

  useEffect(() => {
    if (mode === 'chat') {
      fetchChat();
      const interval = setInterval(fetchChat, 5000);
      return () => clearInterval(interval);
    }
  }, [mode, fetchChat]);

  const onRefresh = async () => {
    setRefreshing(true);
    if (mode === 'conversations' && selectedTeam?.team_id) {
      await fetchConversationsForTeam(selectedTeam.team_id, selectedTeam.league_id);
    } else {
      await fetchChat();
    }
    setRefreshing(false);
  };

  // Send message
  const handleSend = async () => {
    if (!selectedTeam || !message.trim()) return;
    
    try {
      if (chatType === 'dm' && selectedDmUser) {
        await chatAPI.sendDm(selectedDmUser.other_user_id, message.trim());
      } else if (chatType === 'practice' && selectedPractice) {
        await chatAPI.sendPracticeAttendeeMessage(selectedPractice.practice_id, message.trim());
      } else if (chatType === 'team') {
        await chatAPI.sendMessage('team', selectedTeam.team_id, message.trim());
      } else if (chatType === 'league' && selectedLeague) {
        await chatAPI.sendMessage('league', selectedLeague.league_id, message.trim());
      } else if (chatType === 'inter-team' && selectedInterTeam) {
        const ids = [selectedTeam.team_id, selectedInterTeam.team_id].sort();
        await chatAPI.sendMessage('interteam', `interteam_${ids[0]}_${ids[1]}`, message.trim());
      }
      setMessage('');
      await fetchChat();
      setTimeout(() => flatListRef.current?.scrollToEnd(), 100);
    } catch (error) {
      console.error('Failed to send message:', error);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  // Clear chat
  const handleClearChat = async () => {
    if (!selectedTeam) return;
    
    try {
      if (chatType === 'team') {
        await chatAPI.clearMessages('team', selectedTeam.team_id);
      } else if (chatType === 'league' && selectedLeague) {
        await chatAPI.clearMessages('league', selectedLeague.league_id);
      } else if (chatType === 'inter-team' && selectedInterTeam) {
        const ids = [selectedTeam.team_id, selectedInterTeam.team_id].sort();
        await chatAPI.clearMessages('interteam', `interteam_${ids[0]}_${ids[1]}`);
      }
      setChat(prev => prev ? { ...prev, messages: [] } : null);
      setShowClearConfirm(false);
      Alert.alert('Success', 'Chat cleared');
    } catch (error) {
      console.error('Failed to clear chat:', error);
      Alert.alert('Error', 'Failed to clear chat');
    }
  };

  // Navigate to chat
  const openChat = (type: ChatType, data?: any) => {
    setChatType(type);
    if (type === 'dm') setSelectedDmUser(data);
    if (type === 'practice') setSelectedPractice(data);
    if (type === 'inter-team') setSelectedInterTeam(data);
    setMode('chat');
    setChat(null);
  };

  // Back to conversations
  const goBack = () => {
    setMode('conversations');
    setChat(null);
    if (selectedTeam?.team_id) {
      fetchConversationsForTeam(selectedTeam.team_id, selectedTeam.league_id);
    }
  };

  // New DM modal - fetch both team members and league members
  const openNewDmModal = async () => {
    if (!selectedTeam) return;
    setLoadingUsers(true);
    setShowNewDmModal(true);
    try {
      // Fetch team members
      const teamUsersData = await usersAPI.getTeamUsers(selectedTeam.team_id);
      const filteredTeamUsers = teamUsersData.filter((u: TeamUser) => u.user_id !== user?.user_id);
      
      // If team is in a league, also fetch league members
      if (selectedTeam.league_id) {
        const leagueUsersData = await usersAPI.getLeagueUsers(selectedTeam.league_id);
        
        // Combine and dedupe - league members marked with team name
        const allUsers: TeamUser[] = [...filteredTeamUsers];
        const teamUserIds = new Set(filteredTeamUsers.map((u: TeamUser) => u.user_id));
        
        for (const leagueUser of leagueUsersData) {
          if (!teamUserIds.has(leagueUser.user_id)) {
            allUsers.push({
              ...leagueUser,
              isLeagueMember: true, // Flag to show team name
            });
          }
        }
        
        setTeamUsers(allUsers);
      } else {
        setTeamUsers(filteredTeamUsers);
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
      setTeamUsers([]);
    } finally {
      setLoadingUsers(false);
    }
  };

  const startNewDm = (targetUser: TeamUser) => {
    setShowNewDmModal(false);
    setSelectedDmUser({
      other_user_id: targetUser.user_id,
      other_user_name: targetUser.name,
      other_user_picture: targetUser.picture,
    });
    setChatType('dm');
    setMode('chat');
  };

  // Get chat title
  const getChatTitle = () => {
    if (chatType === 'team') return 'Team Chat';
    if (chatType === 'dm' && selectedDmUser) return selectedDmUser.other_user_name;
    if (chatType === 'practice' && selectedPractice) return `Practice - ${selectedPractice.date}`;
    if (chatType === 'league' && selectedLeague) return selectedLeague.name;
    if (chatType === 'inter-team' && selectedInterTeam) return selectedInterTeam.team_name;
    return 'Chat';
  };

  // Format time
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

  // Get a consistent color for a user based on their ID
  const getSenderColor = (senderId: string) => {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', 
      '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
    ];
    let hash = 0;
    for (let i = 0; i < senderId.length; i++) {
      hash = senderId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  // Determine if sender should be on left or right (alternating for non-current users)
  const getSenderPosition = (senderId: string): 'left' | 'right' => {
    if (senderId === user?.user_id) return 'right';
    
    // Get unique senders from messages (excluding current user)
    const messages = chat?.messages || [];
    const otherSenders = [...new Set(messages
      .filter(m => m.sender_id !== user?.user_id)
      .map(m => m.sender_id))];
    
    const senderIndex = otherSenders.indexOf(senderId);
    // Alternate left/right for different senders
    return senderIndex % 2 === 0 ? 'left' : 'right';
  };

  // Render message with grouping
  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    const isCurrentUser = item.sender_id === user?.user_id;
    const messages = chat?.messages || [];
    const prevMessage = index > 0 ? messages[index - 1] : null;
    const nextMessage = index < messages.length - 1 ? messages[index + 1] : null;
    
    // Determine if this is the first message in a group from this sender
    const isFirstInGroup = !prevMessage || prevMessage.sender_id !== item.sender_id;
    // Determine if this is the last message in a group from this sender
    const isLastInGroup = !nextMessage || nextMessage.sender_id !== item.sender_id;
    
    // Get position for this sender (staggered left/right)
    const position = getSenderPosition(item.sender_id);
    const isRightAligned = position === 'right';
    
    // Get sender's unique color
    const senderColor = getSenderColor(item.sender_id);
    
    return (
      <View style={[
        styles.messageGroup,
        isFirstInGroup && styles.messageGroupFirst,
      ]}>
        {/* Show sender info only for first message in group (non-current users) */}
        {!isCurrentUser && isFirstInGroup && (
          <View style={[
            styles.senderRow,
            isRightAligned && styles.senderRowRight,
          ]}>
            {item.sender_picture ? (
              <Image source={{ uri: item.sender_picture }} style={[styles.senderAvatar, { borderColor: senderColor }]} />
            ) : (
              <View style={[styles.senderAvatarPlaceholder, { backgroundColor: senderColor + '30', borderColor: senderColor }]}>
                <Text style={[styles.senderAvatarText, { color: senderColor }]}>
                  {item.sender_name?.charAt(0)?.toUpperCase() || '?'}
                </Text>
              </View>
            )}
            <Text style={[styles.senderName, { color: senderColor }]}>{item.sender_name || 'Unknown'}</Text>
          </View>
        )}
        
        <View style={[
          styles.messageContainer,
          isRightAligned ? styles.messageContainerRight : styles.messageContainerLeft,
        ]}>
          <View style={[
            styles.messageBubble,
            isRightAligned ? styles.messageBubbleRight : styles.messageBubbleLeft,
            !isCurrentUser && { borderLeftWidth: 3, borderLeftColor: senderColor },
            isFirstInGroup && styles.messageBubbleFirst,
            !isFirstInGroup && styles.messageBubbleContinue,
          ]}>
            <Text style={[
              styles.messageText,
              isRightAligned ? styles.messageTextRight : styles.messageTextLeft,
            ]}>
              {item.content}
            </Text>
            <Text style={[
              styles.messageTime,
              isRightAligned ? styles.messageTimeRight : styles.messageTimeLeft,
            ]}>
              {formatTime(item.created_at)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  // Render conversation item
  const renderConversationItem = (type: string, icon: string, title: string, subtitle: string, onPress: () => void, referenceId?: string) => {
    // Get unread count for this chat
    const unread = referenceId ? getUnreadCount(type, referenceId) : 0;
    
    return (
      <TouchableOpacity style={styles.conversationItem} onPress={onPress} activeOpacity={0.7}>
        <View style={[styles.conversationIcon, type === 'dm' && styles.dmIcon, type === 'practice' && styles.practiceIcon]}>
          <MaterialCommunityIcons name={icon as any} size={24} color={COLORS.white} />
          {unread > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          )}
        </View>
        <View style={styles.conversationContent}>
          <View style={styles.conversationHeader}>
            <Text style={[styles.conversationTitle, unread > 0 && styles.conversationTitleUnread]} numberOfLines={1}>{title}</Text>
          </View>
          <Text style={styles.conversationSubtitle} numberOfLines={1}>{subtitle}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.textMuted} />
      </TouchableOpacity>
    );
  };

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

  // CONVERSATIONS LIST VIEW
  if (mode === 'conversations') {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
          <TouchableOpacity style={styles.newDmButton} onPress={openNewDmModal}>
            <MaterialCommunityIcons name="message-plus" size={24} color={COLORS.accent} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.conversationsList}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.accent} />}
        >
          {/* Team Chat */}
          <Text style={styles.sectionTitle}>Team & League</Text>
          {renderConversationItem('team', 'account-group', 'Team Chat', `${selectedTeam.name} members`, () => openChat('team'), selectedTeam.team_id)}
          
          {/* League Chat */}
          {selectedLeague && renderConversationItem('league', 'trophy', 'League Chat', selectedLeague.name, () => openChat('league'), selectedLeague.league_id)}
          
          {/* Inter-team Chats */}
          {leagueTeams.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Other Teams</Text>
              {leagueTeams.map(team => {
                const ids = [selectedTeam.team_id, team.team_id].sort();
                const interteamRef = `interteam_${ids[0]}_${ids[1]}`;
                return (
                  <View key={team.team_id}>
                    {renderConversationItem('interteam', 'account-multiple', team.team_name || 'Unknown Team', 'Private team-to-team', () => openChat('inter-team', team), interteamRef)}
                  </View>
                );
              })}
            </>
          )}

          {/* Direct Messages */}
          <Text style={styles.sectionTitle}>Direct Messages</Text>
          {dmConversations.length > 0 ? (
            dmConversations.map(dm => {
              // Calculate DM reference ID (sorted user IDs)
              const dmRefIds = [user?.user_id || '', dm.other_user_id].sort();
              const dmRefId = `${dmRefIds[0]}_${dmRefIds[1]}`;
              const dmUnread = getUnreadCount('dm', dmRefId);
              
              return (
                <TouchableOpacity 
                  key={dm.other_user_id} 
                  style={styles.conversationItem}
                  onPress={() => openChat('dm', dm)}
                  activeOpacity={0.7}
                >
                  <View style={styles.dmAvatarContainer}>
                    {dm.other_user_picture ? (
                      <Image source={{ uri: dm.other_user_picture }} style={styles.dmAvatar} />
                    ) : (
                      <View style={styles.dmAvatarPlaceholder}>
                        <Text style={styles.dmAvatarText}>{dm.other_user_name?.charAt(0)?.toUpperCase() || '?'}</Text>
                      </View>
                    )}
                    {dmUnread > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadBadgeText}>{dmUnread > 99 ? '99+' : dmUnread}</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.conversationContent}>
                    <Text style={[styles.conversationTitle, dmUnread > 0 && styles.conversationTitleUnread]}>{dm.other_user_name}</Text>
                    <Text style={styles.conversationSubtitle} numberOfLines={1}>
                      {typeof dm.last_message === 'object' ? dm.last_message?.content : (dm.last_message || 'Start a conversation')}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={24} color={COLORS.textMuted} />
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={styles.emptySection}>
              <Text style={styles.emptySectionText}>No conversations yet</Text>
              <TouchableOpacity style={styles.startDmButton} onPress={openNewDmModal}>
                <Text style={styles.startDmButtonText}>Start a conversation</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Practice Chats */}
          {practices.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Practice Chats</Text>
              {practices.map(practice => (
                <View key={practice.practice_id}>
                  {renderConversationItem(
                    'practice',
                    'calendar-clock',
                    `${practice.date} Practice`,
                    `${practice.attendees.filter(a => a.status === 'going').length} attending`,
                    () => openChat('practice', practice),
                    practice.practice_id
                  )}
                </View>
              ))}
            </>
          )}
          
          <View style={{ height: 40 }} />
        </ScrollView>

        {/* New DM Modal */}
        <Modal visible={showNewDmModal} transparent animationType="slide">
          <View style={styles.newDmModalContainer}>
            <View style={styles.newDmModalContent}>
              <View style={styles.newDmModalHeader}>
                <Text style={styles.newDmModalTitle}>New Message</Text>
                <TouchableOpacity onPress={() => setShowNewDmModal(false)}>
                  <MaterialCommunityIcons name="close" size={24} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              
              {loadingUsers ? (
                <View style={styles.loadingContainer}>
                  <Text style={styles.loadingText}>Loading members...</Text>
                </View>
              ) : teamUsers.length > 0 ? (
                <ScrollView style={styles.usersList}>
                  {/* Team Members Section */}
                  {teamUsers.filter(u => !u.isLeagueMember).length > 0 && (
                    <Text style={styles.dmSectionTitle}>Team Members</Text>
                  )}
                  {teamUsers.filter(u => !u.isLeagueMember).map(teamUser => (
                    <TouchableOpacity
                      key={teamUser.user_id}
                      style={styles.userItem}
                      onPress={() => startNewDm(teamUser)}
                    >
                      {teamUser.picture ? (
                        <Image source={{ uri: teamUser.picture }} style={styles.userAvatar} />
                      ) : (
                        <View style={styles.userAvatarPlaceholder}>
                          <Text style={styles.userAvatarText}>{teamUser.name?.charAt(0)?.toUpperCase() || '?'}</Text>
                        </View>
                      )}
                      <Text style={styles.userName}>{teamUser.name}</Text>
                      <MaterialCommunityIcons name="message-outline" size={22} color={COLORS.accent} />
                    </TouchableOpacity>
                  ))}
                  
                  {/* League Members Section */}
                  {teamUsers.filter(u => u.isLeagueMember).length > 0 && (
                    <Text style={styles.dmSectionTitle}>League Members</Text>
                  )}
                  {teamUsers.filter(u => u.isLeagueMember).map(teamUser => (
                    <TouchableOpacity
                      key={teamUser.user_id}
                      style={styles.userItem}
                      onPress={() => startNewDm(teamUser)}
                    >
                      {teamUser.picture ? (
                        <Image source={{ uri: teamUser.picture }} style={styles.userAvatar} />
                      ) : (
                        <View style={styles.userAvatarPlaceholder}>
                          <Text style={styles.userAvatarText}>{teamUser.name?.charAt(0)?.toUpperCase() || '?'}</Text>
                        </View>
                      )}
                      <View style={styles.userNameContainer}>
                        <Text style={styles.userName}>{teamUser.name}</Text>
                        {teamUser.team_name && (
                          <Text style={styles.userTeamName}>{teamUser.team_name}</Text>
                        )}
                      </View>
                      <MaterialCommunityIcons name="message-outline" size={22} color={COLORS.accent} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : (
                <View style={styles.emptyUsersContainer}>
                  <MaterialCommunityIcons name="account-off" size={48} color={COLORS.textMuted} />
                  <Text style={styles.emptyUsersText}>No members found</Text>
                </View>
              )}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // ACTIVE CHAT VIEW
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={100}
      >
        {/* Chat Header */}
        <View style={styles.chatHeader}>
          <TouchableOpacity style={styles.backButton} onPress={goBack}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <View style={styles.chatHeaderContent}>
            <Text style={styles.chatHeaderTitle} numberOfLines={1}>{getChatTitle()}</Text>
            <Text style={styles.chatHeaderSubtitle}>
              {chatType === 'dm' ? 'Direct message' : 
               chatType === 'practice' ? 'Practice attendees' :
               chatType === 'league' ? 'All league teams' :
               chatType === 'inter-team' ? 'Team-to-team' : 'Team members'}
            </Text>
          </View>
          {chatType !== 'dm' && chatType !== 'practice' && (
            <TouchableOpacity style={styles.clearButton} onPress={() => setShowClearConfirm(true)}>
              <MaterialCommunityIcons name="delete-outline" size={22} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Messages */}
        <FlatList
          ref={flatListRef}
          data={chat?.messages || []}
          keyExtractor={(item) => item.message_id}
          renderItem={renderMessage}
          contentContainerStyle={styles.messagesList}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.accent} />}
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

      {/* Clear Chat Confirmation Modal */}
      <Modal visible={showClearConfirm} transparent animationType="fade">
        <View style={styles.confirmModalOverlay}>
          <View style={styles.confirmModalContent}>
            <MaterialCommunityIcons name="delete-alert" size={48} color={COLORS.error} />
            <Text style={styles.confirmModalTitle}>Clear Chat?</Text>
            <Text style={styles.confirmModalText}>
              This will clear all messages from this chat. This action cannot be undone.
            </Text>
            <View style={styles.confirmModalButtons}>
              <TouchableOpacity style={styles.confirmCancelButton} onPress={() => setShowClearConfirm(false)}>
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmDeleteButton} onPress={handleClearChat}>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  newDmButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  conversationsList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 20,
    marginBottom: 12,
    paddingLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
  },
  conversationIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  dmIcon: {
    backgroundColor: COLORS.success,
  },
  practiceIcon: {
    backgroundColor: COLORS.warning,
  },
  conversationContent: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  conversationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    flex: 1,
  },
  conversationSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  badge: {
    backgroundColor: COLORS.warning + '30',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.warning,
  },
  dmAvatarContainer: {
    position: 'relative',
    marginRight: 14,
  },
  dmAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  dmAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dmAvatarText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.white,
  },
  unreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  unreadBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  conversationTitleUnread: {
    fontWeight: '700',
    color: COLORS.white,
  },
  emptySection: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  emptySectionText: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginBottom: 12,
  },
  startDmButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
  },
  startDmButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.white,
  },
  // Chat View Styles
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatHeaderContent: {
    flex: 1,
  },
  chatHeaderTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  chatHeaderSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  clearButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexGrow: 1,
  },
  // Message group styles
  messageGroup: {
    marginBottom: 4,
  },
  messageGroupFirst: {
    marginTop: 12,
  },
  messageContainer: {
    marginBottom: 3,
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
    marginBottom: 6,
    marginLeft: 4,
    gap: 8,
  },
  senderRowRight: {
    flexDirection: 'row-reverse',
    marginLeft: 0,
    marginRight: 4,
  },
  senderAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
  },
  senderAvatarPlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  senderAvatarText: {
    fontSize: 13,
    fontWeight: '600',
  },
  senderName: {
    fontSize: 13,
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
  messageBubbleRight: {
    backgroundColor: COLORS.accent,
    borderTopRightRadius: 4,
  },
  messageBubbleFirst: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  messageBubbleContinue: {
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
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
  // New DM Modal
  newDmModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  newDmModalContent: {
    flex: 1,
    backgroundColor: COLORS.primary,
    marginTop: Platform.OS === 'ios' ? 60 : 40,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  newDmModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  newDmModalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: COLORS.textMuted,
  },
  usersList: {
    flex: 1,
    padding: 16,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 14,
  },
  userAvatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  userAvatarText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.white,
  },
  userName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: COLORS.text,
  },
  emptyUsersContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyUsersText: {
    fontSize: 16,
    color: COLORS.textMuted,
    marginTop: 12,
  },
  // Confirm Modal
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
  // DM Modal styles
  dmSectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 16,
    marginBottom: 8,
    paddingLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  userNameContainer: {
    flex: 1,
  },
  userTeamName: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
