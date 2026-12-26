import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { Task } from '@/utils/storage';
import { isTaskCompletedToday } from '@/utils/streak';
import { formatTimeDisplay } from '@/utils/time';

const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getDaysLabel = (repeatDays: number[]): string => {
  if (repeatDays.length === 7) return 'Daily';
  if (repeatDays.length === 0) return '';
  const sorted = [...repeatDays].sort();
  if (sorted.length <= 3) return sorted.map(d => daysOfWeek[d]).join(', ');
  return `${sorted.length} days/wk`;
};

const priorityConfig = {
  high: { label: 'High', color: '#EF4444', icon: 'alert-circle' as const },
  medium: { label: 'Med', color: Brand.primary, icon: 'flag' as const },
  low: { label: 'Low', color: Brand.cyan, icon: 'flag-outline' as const },
};

const energyConfig = {
  high: { label: 'Deep', icon: 'flame-outline' as const },
  medium: { label: 'Steady', icon: 'flash-outline' as const },
  low: { label: 'Light', icon: 'battery-half-outline' as const },
};

interface TaskCardProps {
  task: Task;
  onToggle: (taskId: string, completed: boolean) => void;
  onDelete?: (taskId: string) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({ task, onToggle, onDelete }) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isDark = colorScheme === 'dark';
  const isCompleted = isTaskCompletedToday(task);
  const priority = priorityConfig[task.priority ?? 'medium'];
  const energy = energyConfig[task.energy ?? 'medium'];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDark ? Brand.darkElevated : '#FFFFFF',
          shadowColor: priority.color,
        },
        isCompleted && styles.cardCompleted,
      ]}
    >
      <View style={[styles.priorityRail, { backgroundColor: priority.color }]} />
      <TouchableOpacity
        style={styles.content}
        onPress={() => onToggle(task.id, !isCompleted)}
        activeOpacity={0.7}
        accessibilityRole="checkbox"
        accessibilityLabel={`${task.name}, ${isCompleted ? 'completed' : 'not completed'}`}
        accessibilityState={{ checked: isCompleted }}
      >
        <View style={styles.checkboxContainer}>
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: isCompleted ? colors.tint : 'transparent',
                borderColor: isCompleted ? colors.tint : colors.icon + '60',
              },
            ]}
          >
            {isCompleted && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
          </View>
        </View>

        <View style={[styles.taskInfo, isCompleted && styles.completedContent]}>
          <Text
            style={[
              styles.taskName,
              { color: colors.text },
              isCompleted && styles.completedText,
            ]}
          >
            {task.name}
          </Text>
          {task.description ? (
            <Text
              style={[
                styles.taskDescription,
                { color: colors.icon },
                isCompleted && styles.completedText,
              ]}
            >
              {task.description}
            </Text>
          ) : null}
          <View style={styles.metaRow}>
            <View style={[styles.badge, { backgroundColor: priority.color + '18' }]}>
              <Ionicons name={priority.icon} size={11} color={priority.color} />
              <Text style={[styles.badgeText, { color: priority.color }]}>{priority.label}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.icon + '12' }]}>
              <Ionicons name={energy.icon} size={11} color={colors.icon} />
              <Text style={[styles.badgeText, { color: colors.icon }]}>{energy.label}</Text>
            </View>
            {!!task.estimateMinutes && (
              <View style={[styles.badge, { backgroundColor: colors.icon + '12' }]}>
                <Ionicons name="timer-outline" size={11} color={colors.icon} />
                <Text style={[styles.badgeText, { color: colors.icon }]}>{task.estimateMinutes}m</Text>
              </View>
            )}
            <View style={styles.timeChip}>
              <Ionicons name="time-outline" size={11} color={colors.icon} />
              <Text style={[styles.badgeText, { color: colors.icon }]}>
                {formatTimeDisplay(task.scheduledTime)}
              </Text>
              {task.repeatDays && task.repeatDays.length > 0 && (
                <>
                  <Text style={[styles.dot, { color: colors.icon }]}>·</Text>
                  <Text style={[styles.badgeText, { color: colors.icon }]}>
                    {getDaysLabel(task.repeatDays)}
                  </Text>
                </>
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {onDelete && (
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => onDelete(task.id)}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${task.name}`}
        >
          <Ionicons name="trash-outline" size={18} color={colors.icon + '80'} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingRight: 12,
    paddingLeft: 16,
    marginVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    overflow: 'hidden',
  },
  cardCompleted: {
    opacity: 0.6,
  },
  priorityRail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
  },
  checkboxContainer: {
    marginRight: 14,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskInfo: {
    flex: 1,
  },
  completedContent: {},
  taskName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 3,
    letterSpacing: -0.1,
  },
  taskDescription: {
    fontSize: 13,
    marginBottom: 8,
    lineHeight: 18,
  },
  completedText: {
    textDecorationLine: 'line-through',
    opacity: 0.7,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    alignItems: 'center',
    marginTop: 2,
  },
  badge: {
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 7,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  dot: {
    fontSize: 10,
    marginHorizontal: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deleteButton: {
    padding: 8,
    marginLeft: 4,
  },
});
