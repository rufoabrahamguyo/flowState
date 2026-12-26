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
  isTaskCompletedToday,
} from '@/utils/streak';
import { rescheduleAllNotifications, requestNotificationPermissions } from '@/utils/notifications';
import { TaskCard } from '@/components/TaskCard';
import { ProgressBar } from '@/components/ProgressBar';
import { CalendarModal } from '@/components/CalendarModal';
import { DayBriefingCard } from '@/components/DayBriefingCard';
import { SecretaryChat } from '@/components/SecretaryChat';
import { ConfettiCelebration } from '@/components/ConfettiCelebration';
import { formatDateToISO } from '@/utils/date';
import { logger } from '@/utils/logger';

type TodoFilter = 'all' | 'open' | 'priority' | 'done';

const priorityRank = {
  high: 0,
  medium: 1,
  low: 2,
};

export default function TodosScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<TodoFilter>('open');
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateToISO(new Date()));
  const [showCalendar, setShowCalendar] = useState(false);
  const [secretaryVisible, setSecretaryVisible] = useState(false);
  const [confettiTrigger, setConfettiTrigger] = useState(0);

  const loadData = useCallback(async () => {
    const loadedTasks = await StorageService.getTasks();
    
    // Filter for todos only (type === 'todo')
    const todoTasks = loadedTasks.filter(task => task.type === 'todo');
    
    // Filter tasks by selected date (dueDate matches selectedDate)
    const filteredTasks = todoTasks.filter(task => {
      if (task.dueDate) {
        return task.dueDate === selectedDate;
      }
      // For backward compatibility, if no dueDate, check if it's scheduled for today
      const today = new Date();
      const todayDayOfWeek = today.getDay();
      return !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(todayDayOfWeek);
    });
    
    filteredTasks.sort((a, b) => {
      const priorityDiff = priorityRank[a.priority ?? 'medium'] - priorityRank[b.priority ?? 'medium'];
      if (priorityDiff !== 0) return priorityDiff;
      return a.scheduledTime.localeCompare(b.scheduledTime);
    });
    
    setTasks(filteredTasks);
    
    // Ensure notifications are scheduled (use all todo tasks)
    await requestNotificationPermissions();
    await rescheduleAllNotifications(todoTasks);
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Reload data when screen comes into focus (e.g., returning from add-task screen)
  useFocusEffect(
    useCallback(() => {
      // Force reload when screen comes into focus
      logger.log('Todos screen focused - reloading data');
      // Use setTimeout to ensure navigation has completed
      const timer = setTimeout(() => {
        loadData();
      }, 100);
      return () => clearTimeout(timer);
    }, [loadData])
  );

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    await markTaskComplete(taskId, completed);
    if (completed) setConfettiTrigger(prev => prev + 1);
    await loadData();
  };

  const handleDeleteTask = async (taskId: string) => {
    Alert.alert(
      'Delete To-Do',
      'Are you sure you want to delete this to-do?',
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

  const visibleTasks = tasks.filter((task) => {
    const isDone = isTaskCompletedToday(task);
    if (activeFilter === 'open') return !isDone;
    if (activeFilter === 'priority') return !isDone && (task.priority ?? 'medium') === 'high';
    if (activeFilter === 'done') return isDone;
    return true;
  });
  const completedCount = tasks.filter(task => isTaskCompletedToday(task)).length;
  const totalCount = tasks.length;
  const openCount = tasks.filter(task => !isTaskCompletedToday(task)).length;
  const highCount = tasks.filter(task => !isTaskCompletedToday(task) && (task.priority ?? 'medium') === 'high').length;
  const doneCount = completedCount;
  const filterOptions = [
    { value: 'open' as const, label: `Open ${openCount}` },
    { value: 'priority' as const, label: `High ${highCount}` },
    { value: 'all' as const, label: `All ${totalCount}` },
    { value: 'done' as const, label: `Done ${doneCount}` },
  ];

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
          <View style={styles.headerTop}>
            <Text style={[styles.title, { color: colors.text }]}>To-Do</Text>
            <TouchableOpacity
              onPress={() => setShowCalendar(true)}
              style={[styles.dateButton, { backgroundColor: colors.icon + '12' }]}
              accessibilityRole="button"
              accessibilityLabel="Select date"
            >
              <Ionicons name="calendar-outline" size={16} color={colors.tint} />
              <Text style={[styles.dateButtonText, { color: colors.text }]}>
                {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </Text>
              <Ionicons name="chevron-down" size={14} color={colors.icon} />
            </TouchableOpacity>
          </View>
        </View>

        <DayBriefingCard
          tasks={tasks}
          colors={colors}
          onAskSecretary={() => setSecretaryVisible(true)}
        />

        {totalCount > 0 && (
          <ProgressBar completed={completedCount} total={totalCount} />
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {filterOptions.map((option) => {
            const isSelected = activeFilter === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isSelected ? Brand.primary : 'transparent',
                    borderColor: isSelected ? Brand.primary : colors.icon + '40',
                  },
                ]}
                onPress={() => setActiveFilter(option.value)}
              >
                <Text style={[styles.filterChipText, { color: isSelected ? '#FFFFFF' : colors.text }]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.tasksContainer}>
          {visibleTasks.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="checkmark-circle-outline" size={64} color={colors.icon} />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                {tasks.length === 0 ? 'No to-dos today' : 'Nothing in this view'}
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.icon }]}>
                {tasks.length === 0 ? 'Add your first to-do to get started!' : 'Try another filter or add a new to-do.'}
              </Text>
            </View>
          ) : (
            visibleTasks.map((task) => (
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
        style={styles.secretaryBtn}
        onPress={() => setSecretaryVisible(true)}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Open AI secretary"
      >
        <Ionicons name="sparkles" size={15} color="#FFFFFF" />
        <Text style={styles.secretaryBtnText}>Ask Alex</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/add-task?type=todo')}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Add to-do"
      >
        <Ionicons name="add" size={32} color="#FFFFFF" />
      </TouchableOpacity>

      <SecretaryChat
        visible={secretaryVisible}
        onClose={() => setSecretaryVisible(false)}
        tasks={tasks}
        colors={colors}
        isDark={colorScheme === 'dark'}
        onTaskCreated={loadData}
      />

      <CalendarModal
        visible={showCalendar}
        onClose={() => setShowCalendar(false)}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        colors={colors}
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
    marginBottom: 12,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dateButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tasksContainer: {
    marginTop: 8,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 10,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '700',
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
  secretaryBtn: {
    position: 'absolute',
    right: 20,
    bottom: 168,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Brand.purple,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    elevation: 8,
    shadowColor: Brand.purple,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  secretaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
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
