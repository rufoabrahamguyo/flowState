import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
  Modal,
  Platform,
  Share,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { AuthService, Friend, FriendsService } from '@/utils/auth';
import { AccountabilitySection } from '@/components/AccountabilitySection';
import { AccountabilityService, AccountabilityPair } from '@/utils/accountability';
import { StorageService } from '@/utils/storage';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { PaywallModal } from '@/components/PaywallModal';
import { ProFeature } from '@/constants/subscription';
import { logger } from '@/utils/logger';

export default function FriendsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ addUserId?: string; addUsername?: string }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  const { isPro } = useSubscription();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [accountabilityPairs, setAccountabilityPairs] = useState<AccountabilityPair[]>([]);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallFeature, setPaywallFeature] = useState<ProFeature>('accountability');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Friend[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLink, setShareLink] = useState('');

  const loadFriends = useCallback(async () => {
    const loadedFriends = await FriendsService.getFriends();
    loadedFriends.sort((a, b) => b.currentStreak - a.currentStreak);
    setFriends(loadedFriends);

    const tasks = await StorageService.getTasks();
    const pairs = await AccountabilityService.getPairs(tasks);
    setAccountabilityPairs(pairs);
  }, []);

  useEffect(() => {
    loadFriends();
    loadCurrentUser();
  }, [loadFriends]);

  useEffect(() => {
    const addUserId = params.addUserId;
    const addUsername = params.addUsername;
    if (!addUserId) return;

    const addFromDeepLink = async () => {
      const currentUser = await AuthService.getCurrentUser();
      if (!currentUser || currentUser.id === addUserId) return;

      const friend: Friend = {
        id: addUserId,
        username: addUsername || 'friend',
        email: '',
        currentStreak: 0,
        bestStreak: 0,
      };

      try {
        await FriendsService.addFriend(friend);
        await loadFriends();
        Alert.alert('Friend added!', `${friend.username} is now on your friends list.`);
      } catch {
        // may already be friends
      }
    };

    addFromDeepLink();
  }, [params.addUserId, params.addUsername, loadFriends]);

  const loadCurrentUser = async () => {
    const user = await AuthService.getCurrentUser();
    if (user) {
      // Generate shareable link with user ID
      const link = `flowstate://add-friend?userId=${user.id}&username=${encodeURIComponent(user.username)}`;
      setShareLink(link);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadFriends();
    }, [loadFriends])
  );

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.trim().length > 0) {
      setIsSearching(true);
      const results = await FriendsService.searchUsers(query);
      // Filter out already added friends
      const currentFriendIds = friends.map(f => f.id);
      const filteredResults = results.filter(r => !currentFriendIds.includes(r.id));
      setSearchResults(filteredResults);
    } else {
      setIsSearching(false);
      setSearchResults([]);
    }
  };

  const handleAddFriend = async (friend: Friend) => {
    try {
      await FriendsService.addFriend(friend);
      await loadFriends();
      setSearchQuery('');
      setIsSearching(false);
      setSearchResults([]);
      Alert.alert('Success', `${friend.username} added as a friend!`);
    } catch (error) {
      Alert.alert('Error', 'Failed to add friend');
      logger.error(error);
    }
  };

  const handleRemoveFriend = async (friendId: string, friendName: string) => {
    Alert.alert(
      'Remove Friend',
      `Are you sure you want to remove ${friendName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await FriendsService.removeFriend(friendId);
            await loadFriends();
          },
        },
      ]
    );
  };

  const handleInviteAccountability = async (friend: Friend) => {
    if (!isPro) {
      setPaywallFeature('accountability');
      setPaywallVisible(true);
      return;
    }

    const tasks = await StorageService.getTasks();
    const habits = tasks.filter(t => !t.type || t.type === 'habit');
    if (habits.length === 0) {
      Alert.alert('No habits', 'Create a habit first, then share it with a partner.');
      return;
    }

    const activePairs = AccountabilityService.getActivePairs(accountabilityPairs);
    if (activePairs.length >= 1) {
      Alert.alert('Limit reached', 'Pro includes one accountability partner. Remove the current pair to add another.');
      return;
    }

    Alert.alert(
      'Share habit',
      `Pick a habit to track with ${friend.username}`,
      [
        ...habits.slice(0, 5).map(h => ({
          text: h.name,
          onPress: async () => {
            const ok = await AccountabilityService.invitePartner(h.id, h.name, friend.id);
            if (ok) {
              Alert.alert('Invite sent!', `${friend.username} will see the invite.`);
              await loadFriends();
            } else {
              Alert.alert('Error', 'Could not send invite.');
            }
          },
        })),
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleAcceptInvite = async (pairId: string) => {
    await AccountabilityService.respondToInvite(pairId, true);
    await loadFriends();
  };

  const handleDeclineInvite = async (pairId: string) => {
    await AccountabilityService.respondToInvite(pairId, false);
    await loadFriends();
  };

  const handleRemovePair = async (pairId: string) => {
    await AccountabilityService.removePair(pairId);
    await loadFriends();
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadFriends();
    await loadCurrentUser();
    setRefreshing(false);
  }, [loadFriends]);

  const handleShareLink = async () => {
    try {
      const message = `Join me on FlowState! Add me as a friend: ${shareLink}`;
      
      if (Platform.OS === 'web') {
        if (navigator.share) {
          await navigator.share({ text: message });
        } else {
          await Clipboard.setStringAsync(shareLink);
          Alert.alert('Success', 'Link copied to clipboard!');
        }
      } else {
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Share.share({ message });
        } else {
          await Clipboard.setStringAsync(shareLink);
          Alert.alert('Success', 'Link copied to clipboard!');
        }
      }
    } catch (error) {
      logger.error('Error sharing link:', error);
    }
  };

  const handleCopyLink = async () => {
    try {
      await Clipboard.setStringAsync(shareLink);
      Alert.alert('Success', 'Link copied to clipboard!');
    } catch (error) {
      Alert.alert('Error', 'Failed to copy link');
      logger.error(error);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.contentContainer, { paddingTop: insets.top + 16 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Friends</Text>
          <Text style={[styles.subtitle, { color: colors.icon }]}>
            Compete and stay accountable
          </Text>
        </View>

        <AccountabilitySection
          pairs={AccountabilityService.getActivePairs(accountabilityPairs)}
          pendingInvites={AccountabilityService.getPendingInvites(accountabilityPairs)}
          colors={colors}
          isPro={isPro}
          onAccept={handleAcceptInvite}
          onDecline={handleDeclineInvite}
          onRemove={handleRemovePair}
          onUpgrade={() => {
            setPaywallFeature('accountability');
            setPaywallVisible(true);
          }}
        />

        <View style={[styles.searchContainer, { backgroundColor: colors.background, borderColor: colors.icon + '40' }]}>
          <Ionicons name="search-outline" size={20} color={colors.icon} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search for friends..."
            placeholderTextColor={colors.icon}
            value={searchQuery}
            onChangeText={handleSearch}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => {
              setSearchQuery('');
              setIsSearching(false);
              setSearchResults([]);
            }}>
              <Ionicons name="close-circle" size={20} color={colors.icon} />
            </TouchableOpacity>
          )}
        </View>

        {isSearching && searchResults.length > 0 && (
          <View style={styles.searchResults}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Search Results</Text>
            {searchResults.map((user) => (
              <View
                key={user.id}
                style={[styles.friendCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}
              >
                <View style={styles.friendInfo}>
                  <View style={[styles.avatar, { backgroundColor: Brand.primary + '30' }]}>
                    <Text style={[styles.avatarText, { color: Brand.primary }]}>
                      {user.username.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.friendDetails}>
                    <Text style={[styles.friendName, { color: colors.text }]}>{user.username}</Text>
                    <Text style={[styles.friendStreak, { color: colors.icon }]}>
                      🔥 {user.currentStreak} day streak
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={[styles.addButton, { backgroundColor: Brand.primary }]}
                  onPress={() => handleAddFriend(user)}
                >
                  <Ionicons name="add" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {friends.length > 0 ? (
          <View style={styles.friendsList}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Your Friends ({friends.length})
            </Text>
            {friends.map((friend) => (
              <View
                key={friend.id}
                style={[styles.friendCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}
              >
                <View style={styles.friendInfo}>
                  <View style={[styles.avatar, { backgroundColor: Brand.primary + '30' }]}>
                    <Text style={[styles.avatarText, { color: Brand.primary }]}>
                      {friend.username.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.friendDetails}>
                    <Text style={[styles.friendName, { color: colors.text }]}>{friend.username}</Text>
                    <Text style={[styles.friendStreak, { color: colors.icon }]}>
                      🔥 {friend.currentStreak} day streak • Best: {friend.bestStreak}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => handleRemoveFriend(friend.id, friend.username)}
                  style={styles.removeButton}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.icon} />
                </TouchableOpacity>
                {isPro && (
                  <TouchableOpacity
                    onPress={() => handleInviteAccountability(friend)}
                    style={[styles.pairBtn, { backgroundColor: Brand.purple + '15' }]}
                  >
                    <Ionicons name="people" size={18} color={Brand.purple} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={64} color={colors.icon} />
            <Text style={[styles.emptyText, { color: colors.text }]}>
              No friends yet
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.icon }]}>
              Search for friends to compete with!
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Add Friend Button */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowShareModal(true)}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={32} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Share Modal */}
      <Modal
        visible={showShareModal}
        transparent={false}
        animationType="slide"
        onRequestClose={() => setShowShareModal(false)}
      >
        <View style={[styles.modalContentInner, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.icon + '20' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Add Friends</Text>
            <TouchableOpacity
              onPress={() => setShowShareModal(false)}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView 
            style={styles.modalScroll} 
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator={true}
          >
              {/* QR Code Section */}
              <View style={styles.qrSection}>
                <Text style={[styles.sectionLabel, { color: colors.text }]}>
                  Scan QR Code
                </Text>
                <Text style={[styles.sectionDescription, { color: colors.icon }]}>
                  Have a friend scan this QR code to add you
                </Text>
                {shareLink && (
                  <View style={[styles.qrContainer, { backgroundColor: '#FFFFFF', borderColor: colors.icon + '20' }]}>
                    <QRCode
                      value={shareLink}
                      size={200}
                      color="#000000"
                      backgroundColor="#FFFFFF"
                    />
                  </View>
                )}
              </View>

              {/* Share Link Section */}
              <View style={styles.linkSection}>
                <Text style={[styles.sectionLabel, { color: colors.text }]}>
                  Share Link
                </Text>
                <Text style={[styles.sectionDescription, { color: colors.icon }]}>
                  Send this link to your friends
                </Text>
                <View style={[styles.linkContainer, { borderColor: colors.icon + '40', backgroundColor: colors.background }]}>
                  <Text style={[styles.linkText, { color: colors.text }]} numberOfLines={1}>
                    {shareLink}
                  </Text>
                  <TouchableOpacity
                    onPress={handleCopyLink}
                    style={styles.copyButton}
                  >
                    <Ionicons name="copy-outline" size={20} color={colors.text} />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={[styles.shareButton, { backgroundColor: Brand.primary }]}
                  onPress={handleShareLink}
                >
                  <Ionicons name="share-social" size={20} color="#FFFFFF" />
                  <Text style={styles.shareButtonText}>Share Link</Text>
                </TouchableOpacity>
              </View>

              {/* Search Option */}
              <View style={styles.searchOption}>
                <Text style={[styles.sectionLabel, { color: colors.text }]}>
                  Or Search
                </Text>
                <Text style={[styles.sectionDescription, { color: colors.icon }]}>
                  Use the search bar above to find friends by username
                </Text>
              </View>
          </ScrollView>
        </View>
      </Modal>

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        feature={paywallFeature}
        colors={colors}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingBottom: 130,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 50,
    marginBottom: 24,
    gap: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  searchResults: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  friendsList: {
    marginTop: 8,
  },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  friendInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  friendDetails: {
    flex: 1,
  },
  friendName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  friendStreak: {
    fontSize: 14,
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButton: {
    padding: 8,
  },
  pairBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 100,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: Brand.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    flex: 1,
    width: '100%',
  },
  modalContentInner: {
    flex: 1,
    width: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 60 : 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  closeButton: {
    padding: 4,
  },
  modalScroll: {
    flex: 1,
  },
  modalScrollContent: {
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 100 : 80,
    flexGrow: 1,
  },
  qrSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  sectionLabel: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  sectionDescription: {
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  qrContainer: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkSection: {
    marginBottom: 32,
  },
  linkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  linkText: {
    flex: 1,
    fontSize: 14,
    marginRight: 8,
  },
  copyButton: {
    padding: 4,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  shareButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  searchOption: {
    alignItems: 'center',
  },
});
