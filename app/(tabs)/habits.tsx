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
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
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
import { WeeklyCalendar } from '@/components/WeeklyCalendar';
import { logger } from '@/utils/logger';

export default function HabitsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [allHabits, setAllHabits] = useState<Task[]>([]); // Store all habits
  const [tasks, setTasks] = useState<Task[]>([]); // Filtered habits for selected date
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Debug: Log tasks whenever they change
  useEffect(() => {
    logger.log('Habits screen - Tasks state updated:', tasks.length, 'tasks');
    if (tasks.length > 0) {
      logger.log('Habits screen - Tasks in state:', tasks.map(t => ({ name: t.name, type: t.type })));
    }
  }, [tasks]);

  const loadData = useCallback(async () => {
    try {
      const loadedTasks = await StorageService.getTasks();
      logger.log('Habits screen - All loaded tasks:', loadedTasks.length);
      logger.log('Habits screen - All tasks details:', JSON.stringify(loadedTasks, null, 2));
      
      const streakData = await StorageService.getStreakData();
      
      // Filter for habits only (type === 'habit' or type is undefined for backward compatibility)
      const habitTasks = loadedTasks.filter(task => {
        const isHabit = !task.type || task.type === 'habit';
        logger.log(`Task ${task.name}: type=${task.type}, isHabit=${isHabit}`);
        return isHabit;
      });
      logger.log('Habits screen - Habit tasks:', habitTasks.length);
      logger.log('Habits screen - Habit tasks details:', JSON.stringify(habitTasks, null, 2));
      
      // Store all habits
      habitTasks.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
      setAllHabits(habitTasks);
      
      // Filter habits based on selected date's day of week
      const selectedDayOfWeek = selectedDate.getDay();
      const filteredHabits = habitTasks.filter(task => 
        !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(selectedDayOfWeek)
      );
      
      logger.log('Habits screen - Setting tasks state with', filteredHabits.length, 'habits for selected date');
      setTasks(filteredHabits);
      setCurrentStreak(streakData.currentStreak);
      setBestStreak(streakData.bestStreak);
      
      // Check and update streak (only for habits)
      await checkAndUpdateStreak();
      const updatedStreakData = await StorageService.getStreakData();
      setCurrentStreak(updatedStreakData.currentStreak);
      setBestStreak(updatedStreakData.bestStreak);
      
      // Ensure notifications are scheduled (use all habit tasks)
      await requestNotificationPermissions();
      await rescheduleAllNotifications(habitTasks);
    } catch (error) {
      logger.error('Error loading habits data:', error);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reload data when screen comes into focus (e.g., returning from add-task screen)
  useFocusEffect(
    useCallback(() => {
      // Force reload when screen comes into focus
      logger.log('Habits screen focused - reloading data');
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
    
    // Check if all habit tasks are completed today
    const updatedTasks = await StorageService.getTasks();
    const habitTasks = updatedTasks.filter(task => !task.type || task.type === 'habit');
    const allCompleted = habitTasks.length > 0 && habitTasks.every(task =>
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
      'Delete Habit',
      'Are you sure you want to delete this habit?',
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

  // Get selected date's day of week for progress bar calculation
  const selectedDayOfWeek = selectedDate.getDay();
  
  // Count habits scheduled for selected date's day of week (for progress bar)
  // But show completion status for TODAY (not selected date) - users mark habits complete for today
  const filteredTasks = allHabits.filter(task => 
    !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(selectedDayOfWeek)
  );
  
  // Count completions for TODAY (not selected date)
  const today = getTodayDate();
  const completedCount = filteredTasks.filter(task => 
    task.completedDates.includes(today)
  ).length;
  const totalCount = filteredTasks.length;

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
          <Text style={[styles.title, { color: colors.text }]}>
            {selectedDate.toDateString() === new Date().toDateString() 
              ? 'Today' 
              : selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
          </Text>
        </View>

        <WeeklyCalendar 
          selectedDate={selectedDate}
          onDateSelect={setSelectedDate}
        />

        <StreakDisplay currentStreak={currentStreak} bestStreak={bestStreak} />

        {totalCount > 0 && (
          <ProgressBar completed={completedCount} total={totalCount} />
        )}

        <View style={styles.tasksContainer}>
          {tasks.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="flame-outline" size={64} color={colors.icon} />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                No habits yet
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.icon }]}>
                Add your first habit to start building streaks!
              </Text>
            </View>
          ) : (
            <>
              {tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onToggle={handleToggleTask}
                  onDelete={handleDeleteTask}
                />
              ))}
            </>
          )}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/add-task?type=habit')}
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
    marginTop: 20,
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
    backgroundColor: '#FF8C42', // Orange color
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
});
