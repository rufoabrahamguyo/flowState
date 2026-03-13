import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { Task } from '@/utils/storage';
import { isTaskCompletedToday } from '@/utils/streak';

const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getDaysLabel = (repeatDays: number[]): string => {
  if (repeatDays.length === 7) return 'Daily';
  if (repeatDays.length === 0) return '';
  
  const sorted = [...repeatDays].sort();
  if (sorted.length <= 3) {
    return sorted.map(d => daysOfWeek[d]).join(', ');
  }
  return `${sorted.length} days/week`;
};

interface TaskCardProps {
  task: Task;
  onToggle: (taskId: string, completed: boolean) => void;
  onDelete?: (taskId: string) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({ task, onToggle, onDelete }) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isCompleted = isTaskCompletedToday(task);

  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <TouchableOpacity
        style={styles.content}
        onPress={() => onToggle(task.id, !isCompleted)}
        activeOpacity={0.7}
      >
        <View style={styles.checkboxContainer}>
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: isCompleted ? colors.tint : 'transparent',
                borderColor: colors.tint,
              },
            ]}
          >
            {isCompleted && (
              <Ionicons name="checkmark" size={20} color="#FFFFFF" />
            )}
          </View>
        </View>
        <View style={styles.taskInfo}>
          <Text
            style={[
              styles.taskName,
              { color: colors.text },
              isCompleted && styles.completedText,
            ]}
          >
            {task.name}
          </Text>
          {task.description && (
            <Text
              style={[
                styles.taskDescription,
                { color: colors.icon },
                isCompleted && styles.completedText,
              ]}
            >
              {task.description}
            </Text>
          )}
          <View style={styles.timeContainer}>
            <Ionicons name="time-outline" size={14} color={colors.icon} />
            <Text style={[styles.timeText, { color: colors.icon }]}>
              {task.scheduledTime}
            </Text>
            {task.repeatDays && task.repeatDays.length > 0 && (
              <>
                <Ionicons name="calendar-outline" size={14} color={colors.icon} style={styles.calendarIcon} />
                <Text style={[styles.daysText, { color: colors.icon }]}>
                  {getDaysLabel(task.repeatDays)}
                </Text>
              </>
            )}
          </View>
        </View>
      </TouchableOpacity>
      {onDelete && (
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => onDelete(task.id)}
        >
          <Ionicons name="trash-outline" size={20} color={colors.icon} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkboxContainer: {
    marginRight: 16,
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskInfo: {
    flex: 1,
  },
  taskName: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  taskDescription: {
    fontSize: 14,
    marginBottom: 8,
  },
  completedText: {
    opacity: 0.6,
    textDecorationLine: 'line-through',
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  timeText: {
    fontSize: 12,
    marginLeft: 4,
  },
  calendarIcon: {
    marginLeft: 12,
  },
  daysText: {
    fontSize: 12,
    marginLeft: 4,
  },
  deleteButton: {
    padding: 8,
    marginLeft: 8,
  },
});
