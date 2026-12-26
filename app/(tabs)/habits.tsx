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
import { WeeklyCalendar } from '@/components/WeeklyCalendar';
import { DayPlanner } from '@/components/DayPlanner';
import { PaywallModal } from '@/components/PaywallModal';
import { logger } from '@/utils/logger';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { buildDayPlan } from '@/utils/aiPlanner';
import { GoogleCalendarService } from '@/utils/googleCalendar';
import { SubscriptionService } from '@/utils/subscription';
import { ProFeature } from '@/constants/subscription';
import { CalendarEvent } from '@/utils/googleCalendar';
import { DayPlan } from '@/utils/aiPlanner';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DayCompleteModal } from '@/components/DayCompleteModal';
import { ConfettiCelebration } from '@/components/ConfettiCelebration';

const priorityRank = {
  high: 0,
  medium: 1,
  low: 2,
};

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export default function HabitsScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const colors = Colors[colorScheme ?? 'light'];
  const [allHabits, setAllHabits] = useState<Task[]>([]); // Store all habits
  const [tasks, setTasks] = useState<Task[]>([]); // Filtered habits for selected date
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [dayPlan, setDayPlan] = useState<DayPlan | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallFeature, setPaywallFeature] = useState<ProFeature>('ai_planner');
  const [dayCompleteVisible, setDayCompleteVisible] = useState(false);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const celebrationShownRef = React.useRef(false);
  const { isPro } = useSubscription();

  const loadData = useCallback(async () => {
    try {
      const loadedTasks = await StorageService.getTasks();
      const streakData = await StorageService.getStreakData();
      
      const habitTasks = loadedTasks.filter(task => !task.type || task.type === 'habit');
      // Store all habits
      habitTasks.sort((a, b) => {
        const priorityDiff = priorityRank[a.priority ?? 'medium'] - priorityRank[b.priority ?? 'medium'];
        if (priorityDiff !== 0) return priorityDiff;
        return a.scheduledTime.localeCompare(b.scheduledTime);
      });
      setAllHabits(habitTasks);
      
      const selectedDayOfWeek = selectedDate.getDay();
      const filteredHabits = habitTasks.filter(task => 
        !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(selectedDayOfWeek)
      );
      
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

      const events = isPro ? await GoogleCalendarService.getTodayEvents() : [];
      setCalendarEvents(events);
      setDayPlan(buildDayPlan(loadedTasks, events));
    } catch (error) {
      logger.error('Error loading habits data:', error);
    }
  }, [selectedDate, isPro]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reload data when screen comes into focus (e.g., returning from add-task screen)
  useFocusEffect(
    useCallback(() => {
      celebrationShownRef.current = false;
      const timer = setTimeout(() => {
        loadData();
      }, 100);
      return () => clearTimeout(timer);
    }, [loadData])
  );

  const MILESTONES = [7, 14, 30, 60, 100];

  const checkMilestone = async (streak: number) => {
    if (!MILESTONES.includes(streak)) return;
    const key = `milestone_shown_${streak}`;
    const already = await AsyncStorage.getItem(key);
    if (already) return;
    await AsyncStorage.setItem(key, '1');
    Alert.alert(
      `🔥 ${streak}-Day Streak!`,
      streak >= 30
        ? `${streak} days straight. You're in elite territory.`
        : `${streak} days in a row. You're building something real.`,
      [{ text: 'Keep going 💪' }]
    );
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    await markTaskComplete(taskId, completed);
    if (completed) setConfettiTrigger(prev => prev + 1);
    await loadData();

    // Check if all habit tasks are completed today
    const updatedTasks = await StorageService.getTasks();
    const habitTasks = updatedTasks.filter(task => !task.type || task.type === 'habit');
    const allCompleted = habitTasks.length > 0 && habitTasks.every(task =>
      isTaskCompletedToday(task)
    );

    if (allCompleted) {
      await checkAndUpdateStreak();
      const updatedStreakData = await StorageService.getStreakData();
      setCurrentStreak(updatedStreakData.currentStreak);
      setBestStreak(updatedStreakData.bestStreak);

      // Show celebration once per session
      if (!celebrationShownRef.current) {
        celebrationShownRef.current = true;
        setDayCompleteVisible(true);
      }

      await checkMilestone(updatedStreakData.currentStreak);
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
  const openCount = Math.max(totalCount - completedCount, 0);
  const plannedMinutes = filteredTasks
    .filter(task => !task.completedDates.includes(today))
    .reduce((sum, task) => sum + (task.estimateMinutes ?? 25), 0);

  const showPaywall = (feature: ProFeature) => {
    setPaywallFeature(feature);
    setPaywallVisible(true);
  };

  const handleAddHabit = async () => {
    const allTasks = await StorageService.getTasks();
    const canAdd = await SubscriptionService.canAddHabit(allTasks);
    if (!canAdd) {
      showPaywall('unlimited_habits');
      return;
    }
    router.push('/add-task?type=habit');
  };

  const isToday =
    selectedDate.toDateString() === new Date().toDateString();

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
          <View style={styles.headerLeft}>
            <Text style={[styles.greeting, { color: colors.icon }]}>{getGreeting()}</Text>
            <Text style={[styles.title, { color: colors.text }]}>
              {selectedDate.toDateString() === new Date().toDateString()
                ? 'Today'
                : selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </Text>
          </View>
          {!isPro && (
            <View style={[styles.limitBadge, { backgroundColor: colors.icon + '15' }]}>
              <Text style={[styles.limitHint, { color: colors.icon }]}>
                {allHabits.length}/7 free
              </Text>
            </View>
          )}
        </View>

        <WeeklyCalendar 
          selectedDate={selectedDate}
          onDateSelect={setSelectedDate}
        />

        <StreakDisplay currentStreak={currentStreak} bestStreak={bestStreak} />

        {totalCount > 0 && (
          <ProgressBar completed={completedCount} total={totalCount} />
        )}

        {totalCount > 0 && (
          <View style={styles.summaryRow}>
            <View style={[styles.summaryPill, { backgroundColor: colors.icon + '10', borderColor: 'transparent' }]}>
              <Ionicons name="checkmark-circle-outline" size={15} color={colors.tint} />
              <Text style={[styles.summaryText, { color: colors.text }]}>{openCount} remaining</Text>
            </View>
            <View style={[styles.summaryPill, { backgroundColor: colors.icon + '10', borderColor: 'transparent' }]}>
              <Ionicons name="timer-outline" size={15} color={colors.tint} />
              <Text style={[styles.summaryText, { color: colors.text }]}>{plannedMinutes}m left</Text>
            </View>
          </View>
        )}

        {isToday && (
          isPro && dayPlan ? (
            <DayPlanner
              plan={dayPlan}
              calendarEvents={calendarEvents}
              colors={colors}
              onBlockPress={block => handleToggleTask(block.taskId, true)}
            />
          ) : (
            <TouchableOpacity
              style={[styles.plannerTeaser, { borderColor: Brand.primary + '40', backgroundColor: Brand.primary + '08' }]}
              onPress={() => showPaywall('ai_planner')}
              activeOpacity={0.85}
            >
              <Ionicons name="sparkles" size={22} color={Brand.primary} />
              <View style={styles.plannerTeaserCopy}>
                <Text style={[styles.plannerTeaserTitle, { color: colors.text }]}>AI Daily Planner</Text>
                <Text style={[styles.plannerTeaserDesc, { color: colors.icon }]}>
                  Get a personalized day plan — upgrade to Pro
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.icon} />
            </TouchableOpacity>
          )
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
        onPress={handleAddHabit}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Add habit"
      >
        <Ionicons name="add" size={32} color="#FFFFFF" />
      </TouchableOpacity>

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        feature={paywallFeature}
        colors={colors}
      />

      <DayCompleteModal
        visible={dayCompleteVisible}
        currentStreak={currentStreak}
        onClose={() => setDayCompleteVisible(false)}
      />

      <ConfettiCelebration trigger={confettiTrigger} />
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerLeft: {},
  greeting: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  limitBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 6,
  },
  limitHint: {
    fontSize: 12,
    fontWeight: '700',
  },
  tasksContainer: {
    marginTop: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 6,
  },
  summaryPill: {
    borderWidth: 1,
    borderRadius: 18,
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  plannerTeaser: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginVertical: 8,
    gap: 12,
  },
  plannerTeaserCopy: {
    flex: 1,
  },
  plannerTeaserTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  plannerTeaserDesc: {
    fontSize: 13,
    marginTop: 2,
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
});
