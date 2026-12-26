import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Dimensions,
  TouchableOpacity,
  Share,
  Platform,
  Alert,
  Image,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { AuthService, Friend, FriendsService, User } from '@/utils/auth';
import { UserAvatar } from '@/components/UserAvatar';
import { InviteFriendsCard } from '@/components/InviteFriendsCard';
import { logger } from '@/utils/logger';

const { width } = Dimensions.get('window');
const PODIUM_SLOT_WIDTH = (width - 48) / 3;

type LeaderboardUser = {
  id: string;
  username: string;
  currentStreak: number;
  bestStreak: number;
  photoUri?: string;
  isCurrentUser: boolean;
};

const RANK_TAGLINES = ['Consistent Growth', 'Focus Master', 'Morning Star', 'On a Roll', 'Rising Star'];

const PODIUM_CONFIG = {
  1: { height: 100, borderColor: Brand.primary, blockColor: Brand.primary + '18', accent: Brand.primary },
  2: { height: 72, borderColor: Brand.purple, blockColor: Brand.purple + '18', accent: Brand.purple },
  3: { height: 56, borderColor: Brand.cyan, blockColor: Brand.cyan + '18', accent: Brand.cyan },
} as const;

function PodiumSlot({
  user,
  rank,
  colors,
}: {
  user: LeaderboardUser;
  rank: 1 | 2 | 3;
  colors: (typeof Colors)['light'];
}) {
  const config = PODIUM_CONFIG[rank];
  const avatarSize = rank === 1 ? 72 : 60;
  const displayName = user.isCurrentUser ? user.username : user.username;

  return (
    <View style={styles.podiumSlot}>
      <View style={styles.podiumAvatarWrap}>
        {rank === 1 && (
          <View style={[styles.crownBadge, { backgroundColor: Brand.primary }]}>
            <Ionicons name="star" size={10} color="#FFFFFF" />
          </View>
        )}
        <UserAvatar
          key={`${user.id}-${user.photoUri ?? 'none'}`}
          uri={user.photoUri}
          name={user.username}
          size={avatarSize}
          borderColor={config.borderColor}
          borderWidth={rank === 1 ? 4 : 3}
          textColor={config.accent}
        />
        <View style={[styles.rankBadge, { backgroundColor: config.borderColor }]}>
          <Text style={styles.rankBadgeText}>{rank}</Text>
        </View>
      </View>

      <Text style={[styles.podiumName, { color: colors.text }]} numberOfLines={1}>
        {displayName}
      </Text>
      <Text style={[styles.podiumStreak, { color: config.accent }]}>
        🔥 {user.currentStreak}
      </Text>

      <View
        style={[
          styles.podiumBlock,
          {
            height: config.height,
            backgroundColor: config.blockColor,
            borderColor: config.borderColor + '30',
          },
        ]}
      />
    </View>
  );
}

export default function PodiumScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [friends, setFriends] = useState<Friend[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [shareLink, setShareLink] = useState('');

  const loadData = useCallback(async () => {
    const user = await AuthService.getCurrentUser();
    setCurrentUser(user);

    if (user) {
      setShareLink(
        `flowstate://add-friend?userId=${user.id}&username=${encodeURIComponent(user.username)}`
      );
    }

    const loadedFriends = await FriendsService.getFriends();
    loadedFriends.sort((a, b) => b.currentStreak - a.currentStreak);
    setFriends(loadedFriends);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const leaderboard: LeaderboardUser[] = currentUser
    ? [
        {
          id: currentUser.id,
          username: currentUser.username,
          currentStreak: currentUser.currentStreak,
          bestStreak: currentUser.bestStreak,
          photoUri: currentUser.photoUri,
          isCurrentUser: true,
        },
        ...friends.map(f => ({ ...f, isCurrentUser: false })),
      ]
        .sort((a, b) => b.currentStreak - a.currentStreak)
        .slice(0, 10)
    : friends.map(f => ({ ...f, isCurrentUser: false })).slice(0, 10);

  const topThree = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3);

  const handleShareLink = async () => {
    if (!shareLink) return;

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

  const renderPodium = () => {
    if (topThree.length === 0) return null;

    const first = topThree[0];
    const second = topThree[1];
    const third = topThree[2];

    return (
      <View style={styles.podiumRow}>
        <View style={styles.podiumSlotWrap}>
          {second ? (
            <PodiumSlot user={second} rank={2} colors={colors} />
          ) : (
            <View style={styles.podiumPlaceholder} />
          )}
        </View>
        <View style={styles.podiumSlotWrap}>
          <PodiumSlot user={first} rank={1} colors={colors} />
        </View>
        <View style={styles.podiumSlotWrap}>
          {third ? (
            <PodiumSlot user={third} rank={3} colors={colors} />
          ) : (
            <View style={styles.podiumPlaceholder} />
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.contentContainer, { paddingTop: insets.top + 12 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.header}>
          <Image
            source={require('@/assets/images/logo.png')}
            style={styles.headerLogo}
            resizeMode="contain"
          />
          <Text style={[styles.headerTitle, { color: colors.text }]}>Social</Text>
          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: Brand.primary + '15' }]}
            onPress={() => router.push('/(tabs)/friends')}
          >
            <Ionicons name="add" size={22} color={Brand.primary} />
          </TouchableOpacity>
        </View>

        {leaderboard.length > 0 ? (
          <>
            {renderPodium()}

            {rest.length > 0 && (
              <View style={styles.rankingSection}>
                <Text style={[styles.sectionLabel, { color: colors.icon }]}>GLOBAL RANKING</Text>
                <View style={[styles.rankingCard, { backgroundColor: colors.surface, borderColor: colors.icon + '15' }]}>
                  {rest.map((user, index) => {
                    const rank = index + 4;
                    const tagline = user.isCurrentUser
                      ? 'Keep it up!'
                      : RANK_TAGLINES[index % RANK_TAGLINES.length];

                    return (
                      <View
                        key={user.id}
                        style={[
                          styles.rankRow,
                          user.isCurrentUser && {
                            backgroundColor: Brand.primary + '12',
                            borderRadius: 14,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.rankNumber,
                            { color: user.isCurrentUser ? Brand.primary : colors.icon },
                          ]}
                        >
                          {rank}
                        </Text>
                        <UserAvatar
                          key={`${user.id}-${user.photoUri ?? 'none'}`}
                          uri={user.photoUri}
                          name={user.username}
                          size={44}
                          borderColor={user.isCurrentUser ? Brand.primary : colors.icon + '40'}
                          borderWidth={2}
                          textColor={Brand.primary}
                        />
                        <View style={styles.rankCopy}>
                          <Text
                            style={[
                              styles.rankName,
                              { color: user.isCurrentUser ? Brand.primary : colors.text },
                            ]}
                          >
                            {user.isCurrentUser ? 'You' : user.username}
                          </Text>
                          <Text
                            style={[
                              styles.rankTagline,
                              { color: user.isCurrentUser ? Brand.primary + 'CC' : colors.icon },
                            ]}
                          >
                            {tagline}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.rankStreak,
                            { color: user.isCurrentUser ? Brand.primary : colors.text },
                          ]}
                        >
                          🔥 {user.currentStreak}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            <InviteFriendsCard onShare={handleShareLink} />
          </>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="trophy-outline" size={64} color={colors.icon} />
            <Text style={[styles.emptyText, { color: colors.text }]}>No rankings yet</Text>
            <Text style={[styles.emptySubtext, { color: colors.icon }]}>
              Add friends to see the leaderboard!
            </Text>
            <View style={styles.emptyInviteCard}>
              <InviteFriendsCard onShare={handleShareLink} />
            </View>
          </View>
        )}
      </ScrollView>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  headerLogo: {
    width: 36,
    height: 36,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginBottom: 32,
    gap: 8,
  },
  podiumSlotWrap: {
    width: PODIUM_SLOT_WIDTH,
    alignItems: 'center',
  },
  podiumPlaceholder: {
    width: PODIUM_SLOT_WIDTH,
  },
  podiumSlot: {
    alignItems: 'center',
    width: '100%',
  },
  podiumAvatarWrap: {
    position: 'relative',
    marginBottom: 8,
  },
  crownBadge: {
    position: 'absolute',
    top: -6,
    alignSelf: 'center',
    zIndex: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  rankBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  podiumName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
    maxWidth: PODIUM_SLOT_WIDTH - 4,
    textAlign: 'center',
  },
  podiumStreak: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  podiumBlock: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
  },
  rankingSection: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  rankingCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 8,
    gap: 4,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 12,
  },
  rankNumber: {
    width: 22,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  rankCopy: {
    flex: 1,
  },
  rankName: {
    fontSize: 15,
    fontWeight: '700',
  },
  rankTagline: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  rankStreak: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyInviteCard: {
    width: '100%',
    marginTop: 24,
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
});
