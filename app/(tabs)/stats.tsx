import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
  Platform,
  Alert,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect, Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { StorageService, Task } from '@/utils/storage';
import { AuthService } from '@/utils/auth';
import { StreakDisplay } from '@/components/StreakDisplay';
import { ContributionGraph } from '@/components/ContributionGraph';
import { LinearGradient } from 'expo-linear-gradient';
import { logger } from '@/utils/logger';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { FREE_LIMITS } from '@/constants/subscription';

export default function StatsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [tasks, setTasks] = useState<Task[]>([]); // Today's tasks for Task History
  const [allTasks, setAllTasks] = useState<Task[]>([]); // All tasks for ContributionGraph
  const [totalTasks, setTotalTasks] = useState(0);
  const [completedTasks, setCompletedTasks] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const { isPro, historyDays } = useSubscription();

  const loadStats = useCallback(async () => {
    try {
      const streakData = await StorageService.getStreakData();
      const loadedTasks = await StorageService.getTasks();
      
      logger.log('Stats screen - All loaded tasks:', loadedTasks.length);
      logger.log('Stats screen - Task details:', loadedTasks.map(t => ({ name: t.name, type: t.type })));
      
      setCurrentStreak(streakData.currentStreak);
      setBestStreak(streakData.bestStreak);
      setAllTasks(loadedTasks); // Store all tasks for ContributionGraph
      
      // Filter tasks for today's day of week for Task History section
      const today = new Date();
      const todayDayOfWeek = today.getDay();
      const todayDate = today.toISOString().split('T')[0];
      const todayTasks = loadedTasks.filter(task => {
        // For habits: check if scheduled for today
        if (!task.type || task.type === 'habit') {
          return !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(todayDayOfWeek);
        }
        // For todos: check if due date is today
        if (task.type === 'todo') {
          return task.dueDate === todayDate;
        }
        return false;
      });
      
      logger.log('Stats screen - Today tasks:', todayTasks.length);
      setTasks(todayTasks); // Today's tasks for Task History
      setTotalTasks(loadedTasks.length);
      logger.log('Stats screen - Total tasks set to:', loadedTasks.length);
      
      // Calculate total completed tasks (across all dates)
      const allCompletedDates = new Set<string>();
      loadedTasks.forEach(task => {
        task.completedDates.forEach(date => allCompletedDates.add(date));
      });
      setCompletedTasks(allCompletedDates.size);
    } catch (error) {
      logger.error('Error loading stats:', error);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Reload stats when screen comes into focus (e.g., after adding habits)
  useFocusEffect(
    useCallback(() => {
      logger.log('Stats screen focused - reloading stats');
      const timer = setTimeout(() => {
        loadStats();
      }, 100);
      return () => clearTimeout(timer);
    }, [loadStats])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  }, [loadStats]);

  const handleShareStreak = async () => {
    try {
      const message = `🔥 I'm on a ${currentStreak}-day streak in FlowState! My best streak is ${bestStreak} days. Keep the flow going! 💪`;
      
      if (Platform.OS === 'web') {
        if (navigator.share) {
          await navigator.share({ text: message });
        } else {
          // Fallback for browsers without Web Share API
          await navigator.clipboard.writeText(message);
          alert('Streak message copied to clipboard!');
        }
      } else {
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Share.share({ message });
        } else {
          await Share.share({ message });
        }
      }
    } catch (error) {
      logger.error('Error sharing streak:', error);
    }
  };

  const getCompletionRate = () => {
    if (totalTasks === 0) return 0;
    const today = new Date().toISOString().split('T')[0];
    const todayCompleted = tasks.filter(task => 
      task.completedDates.includes(today)
    ).length;
    return Math.round((todayCompleted / totalTasks) * 100);
  };

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await AuthService.signOut();
            router.replace('/login');
          },
        },
      ]
    );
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
        <Text style={[styles.pageTitle, { color: colors.text }]}>Stats</Text>
        <StreakDisplay currentStreak={currentStreak} bestStreak={bestStreak} />

        <TouchableOpacity
          style={styles.shareButton}
          onPress={handleShareStreak}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={colorScheme === 'dark' 
              ? ['#4A90E2', '#357ABD'] 
              : ['#5BA3F5', '#4A90E2']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shareButtonGradient}
          >
            <Ionicons name="share-social" size={20} color="#FFFFFF" />
            <Text style={styles.shareButtonText}>Share Streak</Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}>
            <Ionicons name="checkmark-circle" size={32} color={colors.tint} />
            <Text style={[styles.statValue, { color: colors.text }]}>{totalTasks}</Text>
            <Text style={[styles.statLabel, { color: colors.icon }]}>Total Tasks</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}>
            <Ionicons name="calendar" size={32} color={colors.tint} />
            <Text style={[styles.statValue, { color: colors.text }]}>{completedTasks}</Text>
            <Text style={[styles.statLabel, { color: colors.icon }]}>Days Completed</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}>
            <Ionicons name="trending-up" size={32} color={colors.tint} />
            <Text style={[styles.statValue, { color: colors.text }]}>{getCompletionRate()}%</Text>
            <Text style={[styles.statLabel, { color: colors.icon }]}>Today&apos;s Rate</Text>
          </View>
        </View>

        <View style={styles.historySection}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Consistency History</Text>
          {!isPro && (
            <TouchableOpacity
              style={[styles.historyBanner, { backgroundColor: Brand.primary + '10', borderColor: Brand.primary + '30' }]}
              onPress={() => router.push('/paywall' as Href)}
            >
              <Ionicons name="lock-closed" size={16} color={Brand.primary} />
              <Text style={[styles.historyBannerText, { color: colors.text }]}>
                Free: {FREE_LIMITS.historyDays}-day view. Upgrade for full year.
              </Text>
            </TouchableOpacity>
          )}
          {allTasks.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={[styles.emptyText, { color: colors.icon }]}>
                No tasks yet. Start adding tasks to see your history!
              </Text>
            </View>
          ) : (
            <>
              <ContributionGraph tasks={allTasks} daysToShow={historyDays} />
              <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 24 }]}>Task History</Text>
              {tasks.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={[styles.emptyText, { color: colors.icon }]}>
                    No tasks scheduled for today
                  </Text>
                </View>
              ) : (
                tasks.map((task) => {
                  // Count only today's completions for display
                  const today = new Date().toISOString().split('T')[0];
                  const todayCompletions = task.completedDates.filter(date => date === today).length;
                  
                  return (
                    <View
                      key={task.id}
                      style={[styles.historyCard, { backgroundColor: colors.background, borderColor: colors.icon + '20' }]}
                    >
                      <View style={styles.historyCardContent}>
                        <Text style={[styles.historyTaskName, { color: colors.text }]}>
                          {task.name}
                        </Text>
                        <Text style={[styles.historyTaskTime, { color: colors.icon }]}>
                          {task.scheduledTime}
                        </Text>
                      </View>
                      <View style={styles.historyStats}>
                        <Text style={[styles.historyStatValue, { color: colors.tint }]}>
                          {todayCompletions}
                        </Text>
                        <Text style={[styles.historyStatLabel, { color: colors.icon }]}>
                          {todayCompletions === 1 ? 'completion' : 'completions'} today
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          )}
        </View>

        <TouchableOpacity
          style={[styles.settingsButton, { borderColor: colors.icon + '40' }]}
          onPress={() => router.push('/(tabs)/settings')}
        >
          <Ionicons name="settings-outline" size={20} color={colors.text} />
          <Text style={[styles.settingsButtonText, { color: colors.text }]}>Settings</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.logoutButton, { borderColor: colors.icon + '40' }]}
          onPress={handleLogout}
        >
          <Ionicons name="log-out-outline" size={20} color="#FF3B30" />
          <Text style={[styles.logoutButtonText, { color: '#FF3B30' }]}>Sign Out</Text>
        </TouchableOpacity>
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
  pageTitle: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  shareButton: {
    marginVertical: 16,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  shareButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  shareButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  statCard: {
    width: '30%',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: 12,
    elevation: 2,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  statValue: {
    fontSize: 26,
    fontWeight: '800',
    marginTop: 8,
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '600',
  },
  historySection: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
  },
  historyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  historyBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  historyCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
  },
  historyCardContent: {
    flex: 1,
  },
  historyTaskName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  historyTaskTime: {
    fontSize: 14,
  },
  historyStats: {
    alignItems: 'flex-end',
  },
  historyStatValue: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  historyStatLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginTop: 32,
    gap: 8,
  },
  settingsButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    gap: 8,
  },
  logoutButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
