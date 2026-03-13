import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { FriendsService, Friend } from '@/utils/auth';
import { AuthService, User } from '@/utils/auth';
import { LinearGradient } from 'expo-linear-gradient';

const { width } = Dimensions.get('window');

export default function PodiumScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [friends, setFriends] = useState<Friend[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const user = await AuthService.getCurrentUser();
    setCurrentUser(user);
    
    const loadedFriends = await FriendsService.getFriends();
    // Sort by current streak (highest first)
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

  // Combine current user with friends for leaderboard
  const leaderboard = currentUser
    ? [
        {
          id: currentUser.id,
          username: currentUser.username,
          currentStreak: currentUser.currentStreak,
          bestStreak: currentUser.bestStreak,
          isCurrentUser: true,
        },
        ...friends.map(f => ({ ...f, isCurrentUser: false })),
      ]
        .sort((a, b) => b.currentStreak - a.currentStreak)
        .slice(0, 10) // Top 10
    : friends.slice(0, 10);

  const getPodiumPosition = (index: number) => {
    if (index === 0) return 'first';
    if (index === 1) return 'second';
    if (index === 2) return 'third';
    return null;
  };

  const getPodiumHeight = (position: string | null) => {
    if (position === 'first') return 120;
    if (position === 'second') return 90;
    if (position === 'third') return 70;
    return 0;
  };

  const topThree = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3);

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
          <Text style={[styles.title, { color: colors.text }]}>Leaderboard</Text>
          <Text style={[styles.subtitle, { color: colors.icon }]}>
            Top performers by streak
          </Text>
        </View>

        {topThree.length > 0 && (
          <View style={styles.podiumContainer}>
            {/* Second Place */}
            {topThree.length > 1 && (
              <View style={styles.podiumItem}>
                <View style={[styles.podiumBase, { height: getPodiumHeight('second') }]}>
                  <LinearGradient
                    colors={['#C0C0C0', '#A0A0A0']}
                    style={styles.podiumGradient}
                  >
                    <View style={styles.medalContainer}>
                      <Ionicons name="medal" size={32} color="#FFFFFF" />
                    </View>
                    <Text style={styles.podiumRank}>2</Text>
                    <View style={[styles.podiumAvatar, { backgroundColor: '#C0C0C0' }]}>
                      <Text style={styles.podiumAvatarText}>
                        {topThree[1].username.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.podiumName} numberOfLines={1}>
                      {topThree[1].username}
                    </Text>
                    <Text style={styles.podiumStreak}>
                      🔥 {topThree[1].currentStreak}
                    </Text>
                  </LinearGradient>
                </View>
              </View>
            )}

            {/* First Place */}
            {topThree.length > 0 && (
              <View style={styles.podiumItem}>
                <View style={[styles.podiumBase, styles.firstPlace, { height: getPodiumHeight('first') }]}>
                  <LinearGradient
                    colors={['#FFD700', '#FFA500']}
                    style={styles.podiumGradient}
                  >
                    <View style={styles.crownContainer}>
                      <Ionicons name="trophy" size={40} color="#FFFFFF" />
                    </View>
                    <Text style={styles.podiumRank}>1</Text>
                    <View style={[styles.podiumAvatar, styles.firstAvatar, { backgroundColor: '#FFD700' }]}>
                      <Text style={styles.podiumAvatarText}>
                        {topThree[0].username.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.podiumName} numberOfLines={1}>
                      {topThree[0].username}
                    </Text>
                    <Text style={styles.podiumStreak}>
                      🔥 {topThree[0].currentStreak}
                    </Text>
                  </LinearGradient>
                </View>
              </View>
            )}

            {/* Third Place */}
            {topThree.length > 2 && (
              <View style={styles.podiumItem}>
                <View style={[styles.podiumBase, { height: getPodiumHeight('third') }]}>
                  <LinearGradient
                    colors={['#CD7F32', '#A0522D']}
                    style={styles.podiumGradient}
                  >
                    <View style={styles.medalContainer}>
                      <Ionicons name="medal" size={32} color="#FFFFFF" />
                    </View>
                    <Text style={styles.podiumRank}>3</Text>
                    <View style={[styles.podiumAvatar, { backgroundColor: '#CD7F32' }]}>
                      <Text style={styles.podiumAvatarText}>
                        {topThree[2].username.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.podiumName} numberOfLines={1}>
                      {topThree[2].username}
                    </Text>
                    <Text style={styles.podiumStreak}>
                      🔥 {topThree[2].currentStreak}
                    </Text>
                  </LinearGradient>
                </View>
              </View>
            )}
          </View>
        )}

        {rest.length > 0 && (
          <View style={styles.restList}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Other Rankings</Text>
            {rest.map((user, index) => (
              <View
                key={user.id}
                style={[
                  styles.rankItem,
                  {
                    backgroundColor: user.isCurrentUser ? '#FF8C42' + '20' : colors.background,
                    borderColor: user.isCurrentUser ? '#FF8C42' : colors.icon + '20',
                  },
                ]}
              >
                <View style={styles.rankLeft}>
                  <Text style={[styles.rankNumber, { color: colors.icon }]}>
                    {index + 4}
                  </Text>
                  <View style={[styles.rankAvatar, { backgroundColor: '#FF8C42' + '30' }]}>
                    <Text style={[styles.rankAvatarText, { color: '#FF8C42' }]}>
                      {user.username.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.rankName, { color: colors.text }]}>
                    {user.username}
                    {user.isCurrentUser && (
                      <Text style={[styles.youLabel, { color: '#FF8C42' }]}> (You)</Text>
                    )}
                  </Text>
                </View>
                <Text style={[styles.rankStreak, { color: colors.text }]}>
                  🔥 {user.currentStreak}
                </Text>
              </View>
            ))}
          </View>
        )}

        {leaderboard.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="trophy-outline" size={64} color={colors.icon} />
            <Text style={[styles.emptyText, { color: colors.text }]}>
              No rankings yet
            </Text>
            <Text style={[styles.emptySubtext, { color: colors.icon }]}>
              Add friends to see the leaderboard!
            </Text>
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
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginTop: 20,
    marginBottom: 32,
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
  },
  podiumContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    marginBottom: 40,
    paddingHorizontal: 10,
  },
  podiumItem: {
    flex: 1,
    alignItems: 'center',
    maxWidth: (width - 60) / 3,
  },
  podiumBase: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  firstPlace: {
    marginHorizontal: 8,
  },
  podiumGradient: {
    padding: 12,
    alignItems: 'center',
    minHeight: 120,
    justifyContent: 'flex-end',
  },
  crownContainer: {
    position: 'absolute',
    top: -20,
  },
  medalContainer: {
    marginBottom: 4,
  },
  podiumRank: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  podiumAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  firstAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 4,
  },
  podiumAvatarText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  podiumName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
    textAlign: 'center',
  },
  podiumStreak: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  restList: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  rankItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
  },
  rankLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rankNumber: {
    fontSize: 16,
    fontWeight: '600',
    width: 30,
  },
  rankAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rankAvatarText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  rankName: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  youLabel: {
    fontSize: 14,
    fontWeight: '400',
  },
  rankStreak: {
    fontSize: 16,
    fontWeight: '600',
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
