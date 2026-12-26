import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { StorageService, Task } from '@/utils/storage';
import {
  markTaskComplete,
  checkAndUpdateStreak,
  getTodayDate,
  isTaskCompletedToday,
} from '@/utils/streak';
import { rescheduleAllNotifications, requestNotificationPermissions } from '@/utils/notifications';
import { StreakDisplay } from '@/components/StreakDisplay';
import { TaskCard } from '@/components/TaskCard';
import { ProgressBar } from '@/components/ProgressBar';
import { logger } from '@/utils/logger';

const priorityRank = {
  high: 0,
  medium: 1,
  low: 2,
};

export default function HomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const loadedTasks = await StorageService.getTasks();
    const streakData = await StorageService.getStreakData();
    
    // Filter tasks for today's day of week (0=Sunday, 1=Monday, ..., 6=Saturday)
    // For backward compatibility, if repeatDays is missing, show the task (old tasks)
    const today = new Date();
    const todayDayOfWeek = today.getDay();
    const todayTasks = loadedTasks.filter(task => 
      !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(todayDayOfWeek)
    );
    
    todayTasks.sort((a, b) => {
      const priorityDiff = priorityRank[a.priority ?? 'medium'] - priorityRank[b.priority ?? 'medium'];
      if (priorityDiff !== 0) return priorityDiff;
      return a.scheduledTime.localeCompare(b.scheduledTime);
    });
    
    setTasks(todayTasks);
    setCurrentStreak(streakData.currentStreak);
    setBestStreak(streakData.bestStreak);
    
    // Check and update streak
    await checkAndUpdateStreak();
    const updatedStreakData = await StorageService.getStreakData();
    setCurrentStreak(updatedStreakData.currentStreak);
    setBestStreak(updatedStreakData.bestStreak);
    
    // Ensure notifications are scheduled (use all tasks, not just today's)
    await requestNotificationPermissions();
    await rescheduleAllNotifications(loadedTasks);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reload data when screen comes into focus (e.g., returning from add-task screen)
  useFocusEffect(
    useCallback(() => {
      // Force reload when screen comes into focus
      logger.log('Index screen focused - reloading data');
      // Use setTimeout to ensure navigation has completed
      const timer = setTimeout(() => {
        loadData();
      }, 100);
      return () => clearTimeout(timer);
    }, [loadData])
  );

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    await markTaskComplete(taskId, completed);
    await loadData();
    
    // Check if all tasks are completed today
    const updatedTasks = await StorageService.getTasks();
    const todayDayOfWeek = new Date().getDay();
    const todayTasks = updatedTasks.filter(task =>
      !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(todayDayOfWeek)
    );
    const allCompleted = todayTasks.length > 0 && todayTasks.every(task =>
      isTaskCompletedToday(task)
    );
    
    if (allCompleted) {
      // Update streak at end of day, but show immediate feedback
      await checkAndUpdateStreak();
      const updatedStreakData = await StorageService.getStreakData();
      setCurrentStreak(updatedStreakData.currentStreak);
      setBestStreak(updatedStreakData.bestStreak);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    Alert.alert(
      'Delete Task',
      'Are you sure you want to delete this task?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await StorageService.deleteTask(taskId);
            await loadData();
            await rescheduleAllNotifications(tasks.filter(t => t.id !== taskId));
          },
        },
      ]
    );
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const completedCount = tasks.filter(task => isTaskCompletedToday(task)).length;
  const totalCount = tasks.length;
  const openTasks = tasks.filter(task => !isTaskCompletedToday(task));
  const nextTask = openTasks[0];
  const focusMinutes = openTasks.reduce((sum, task) => sum + (task.estimateMinutes ?? 25), 0);
  const highPriorityCount = openTasks.filter(task => (task.priority ?? 'medium') === 'high').length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingTop: insets.top + 20 }
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>FlowState</Text>
          <Text style={[styles.subtitle, { color: colors.icon }]}>
            {getTodayDate()}
          </Text>
        </View>

        <StreakDisplay currentStreak={currentStreak} bestStreak={bestStreak} />

        {totalCount > 0 && (
          <ProgressBar completed={completedCount} total={totalCount} />
        )}

        <View style={styles.summaryGrid}>
          <View style={[styles.summaryCard, { borderColor: colors.icon + '20' }]}>
            <Ionicons name="analytics-outline" size={20} color={Brand.cyan} />
            <Text style={[styles.summaryValue, { color: colors.text }]}>{progressPercent}%</Text>
            <Text style={[styles.summaryLabel, { color: colors.icon }]}>done</Text>
          </View>
          <View style={[styles.summaryCard, { borderColor: colors.icon + '20' }]}>
            <Ionicons name="timer-outline" size={20} color={Brand.primary} />
            <Text style={[styles.summaryValue, { color: colors.text }]}>{focusMinutes}m</Text>
            <Text style={[styles.summaryLabel, { color: colors.icon }]}>left</Text>
          </View>
          <View style={[styles.summaryCard, { borderColor: colors.icon + '20' }]}>
            <Ionicons name="alert-circle-outline" size={20} color="#D64545" />
            <Text style={[styles.summaryValue, { color: colors.text }]}>{highPriorityCount}</Text>
            <Text style={[styles.summaryLabel, { color: colors.icon }]}>urgent</Text>
          </View>
        </View>

        {nextTask && (
          <TouchableOpacity
            style={[styles.focusCard, { borderColor: colors.icon + '20' }]}
            activeOpacity={0.85}
            onPress={() => handleToggleTask(nextTask.id, true)}
          >
            <View style={styles.focusIcon}>
              <Ionicons name="play" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.focusCopy}>
              <Text style={[styles.focusLabel, { color: colors.icon }]}>Next focus</Text>
              <Text style={[styles.focusTitle, { color: colors.text }]} numberOfLines={1}>
                {nextTask.name}
              </Text>
            </View>
            <Text style={[styles.focusMeta, { color: colors.icon }]}>
              {nextTask.estimateMinutes ?? 25}m
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.tasksContainer}>
          {tasks.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="checkmark-circle-outline" size={64} color={colors.icon} />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                No tasks yet
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.icon }]}>
                Add your first task to get started!
              </Text>
            </View>
          ) : (
            tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={handleToggleTask}
                onDelete={handleDeleteTask}
              />
            ))
          )}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/add-task')}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={32} color="#FFFFFF" />
      </TouchableOpacity>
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
    paddingBottom: 100,
  },
  header: {
    marginBottom: 8,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
  },
  tasksContainer: {
    marginTop: 8,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 10,
  },
  summaryCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  summaryValue: {
    fontSize: 19,
    fontWeight: '800',
    marginTop: 8,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  focusCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  focusIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Brand.cyan,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  focusCopy: {
    flex: 1,
  },
  focusLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
    textTransform: 'uppercase',
  },
  focusTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  focusMeta: {
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 10,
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
    backgroundColor: Brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
});
