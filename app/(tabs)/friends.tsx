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
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { FriendsService, Friend } from '@/utils/auth';
import { AuthService, User } from '@/utils/auth';
import { logger } from '@/utils/logger';

export default function FriendsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [friends, setFriends] = useState<Friend[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Friend[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [shareLink, setShareLink] = useState('');

  const loadFriends = useCallback(async () => {
    const loadedFriends = await FriendsService.getFriends();
    // Sort by current streak (highest first)
    loadedFriends.sort((a, b) => b.currentStreak - a.currentStreak);
    setFriends(loadedFriends);
  }, []);

  useEffect(() => {
    loadFriends();
    loadCurrentUser();
  }, [loadFriends]);

  const loadCurrentUser = async () => {
    const user = await AuthService.getCurrentUser();
    setCurrentUser(user);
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
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Friends</Text>
          <Text style={[styles.subtitle, { color: colors.icon }]}>
            Compete with friends and stay motivated
          </Text>
        </View>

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
                  <View style={[styles.avatar, { backgroundColor: '#FF8C42' + '30' }]}>
                    <Text style={[styles.avatarText, { color: '#FF8C42' }]}>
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
                  style={[styles.addButton, { backgroundColor: '#FF8C42' }]}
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
                  <View style={[styles.avatar, { backgroundColor: '#FF8C42' + '30' }]}>
                    <Text style={[styles.avatarText, { color: '#FF8C42' }]}>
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
                  style={[styles.shareButton, { backgroundColor: '#FF8C42' }]}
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
    padding: 20,
  },
  header: {
    marginTop: 20,
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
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
    bottom: 20,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FF8C42',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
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
