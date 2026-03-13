import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { StorageService, Task } from '@/utils/storage';
import { scheduleTaskNotification, requestNotificationPermissions } from '@/utils/notifications';
import { logger } from '@/utils/logger';
import { Validation } from '@/utils/validation';

const ITEM_HEIGHT = 50;
const VISIBLE_ITEMS = 3;

export default function AddTaskScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const taskType = (params.type as 'habit' | 'todo') || 'habit'; // Default to 'habit'
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [scheduledTime, setScheduledTime] = useState('00:00');
  const [selectedHour, setSelectedHour] = useState(0);
  const [selectedMinute, setSelectedMinute] = useState(0);
  const [repeatDays, setRepeatDays] = useState<number[]>([]); // Default: no days selected
  const [dueDate, setDueDate] = useState<string>(''); // For todos: YYYY-MM-DD format
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const hourScrollRef = useRef<ScrollView>(null);
  const minuteScrollRef = useRef<ScrollView>(null);

  // Update scheduledTime when hour or minute changes
  useEffect(() => {
    const timeStr = `${selectedHour.toString().padStart(2, '0')}:${selectedMinute.toString().padStart(2, '0')}`;
    setScheduledTime(timeStr);
  }, [selectedHour, selectedMinute]);

  // Set initial scroll positions
  useEffect(() => {
    setTimeout(() => {
      hourScrollRef.current?.scrollTo({ y: selectedHour * ITEM_HEIGHT, animated: false });
      minuteScrollRef.current?.scrollTo({ y: selectedMinute * ITEM_HEIGHT, animated: false });
    }, 100);
  }, []);

  const daysOfWeek = [
    { label: 'S', value: 0, fullName: 'Sun' },
    { label: 'M', value: 1, fullName: 'Mon' },
    { label: 'T', value: 2, fullName: 'Tue' },
    { label: 'W', value: 3, fullName: 'Wed' },
    { label: 'T', value: 4, fullName: 'Thu' },
    { label: 'F', value: 5, fullName: 'Fri' },
    { label: 'S', value: 6, fullName: 'Sat' },
  ];

  const toggleDay = (day: number) => {
    setRepeatDays(prev => 
      prev.includes(day) 
        ? prev.filter(d => d !== day)
        : [...prev, day].sort()
    );
  };

  useEffect(() => {
    // Request notification permissions when screen loads
    requestNotificationPermissions();
  }, []);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 60 }, (_, i) => i);

  // Format date to YYYY-MM-DD
  const formatDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Get calendar days for current month
  const getCalendarDays = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();
    
    const days: (Date | null)[] = [];
    
    // Add empty cells for days before the first day of the month
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    
    // Add all days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(new Date(year, month, day));
    }
    
    return days;
  };

  const handleDateSelect = (date: Date) => {
    setDueDate(formatDate(date));
    setShowCalendar(false);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Please enter a task name');
      return;
    }

    if (!scheduledTime) {
      Alert.alert('Error', 'Please select a scheduled time');
      return;
    }

    // Validate task name
    if (!Validation.isValidTaskName(name)) {
      Alert.alert('Error', 'Task name must be between 1 and 100 characters');
      return;
    }

    if (taskType === 'todo') {
      if (!dueDate) {
        Alert.alert('Error', 'Please select a due date');
        return;
      }
      // Validate due date format
      if (!Validation.isValidDate(dueDate)) {
        Alert.alert('Error', 'Invalid due date format');
        return;
      }
    } else {
      if (repeatDays.length === 0) {
        Alert.alert('Error', 'Please select at least one day');
        return;
      }
    }

    // Validate scheduled time format
    if (!Validation.isValidTime(scheduledTime)) {
      Alert.alert('Error', 'Invalid scheduled time format');
      return;
    }

    const newTask: Task = {
      id: Date.now().toString(),
      name: Validation.sanitizeString(name.trim(), 100),
      description: '',
      scheduledTime,
      repeatDays: taskType === 'todo' ? [] : repeatDays,
      createdAt: new Date().toISOString(),
      completedDates: [],
      type: taskType,
      dueDate: taskType === 'todo' ? dueDate : undefined,
    };

    try {
      logger.log('Saving task:', newTask);
      await StorageService.addTask(newTask);
      logger.log('Task saved successfully');
      
      // Verify the task was saved
      const savedTasks = await StorageService.getTasks();
      logger.log('Total tasks after save:', savedTasks.length);
      logger.log('Saved tasks:', savedTasks);
      
      // Schedule notification (don't fail if this errors)
      try {
        await scheduleTaskNotification(newTask);
      } catch (notificationError) {
        logger.warn('Failed to schedule notification, but task was saved:', notificationError);
      }
      
      // Ensure AsyncStorage write completes before navigation
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Navigate back - this will trigger useFocusEffect on the previous screen
      router.back();
    } catch (error) {
      Alert.alert('Error', 'Failed to save task');
      logger.error('Error saving task:', error);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Add {taskType === 'habit' ? 'Habit' : 'To-Do'}
        </Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.contentContainer}>
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Task Name</Text>
          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.text, borderColor: colors.icon + '40' }]}
            placeholder="Enter task name"
            placeholderTextColor={colors.icon}
            value={name}
            onChangeText={setName}
            autoFocus
          />
        </View>

        {taskType === 'habit' ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text }]}>Repeat Days </Text>
            <View style={styles.daysContainer}>
              {daysOfWeek.map((day) => {
                const isSelected = repeatDays.includes(day.value);
                return (
                  <TouchableOpacity
                    key={day.value}
                    style={[
                      styles.dayButton,
                      {
                        backgroundColor: isSelected ? '#FF8C42' : 'transparent',
                        borderColor: isSelected ? '#FF8C42' : colors.icon + '40',
                      },
                    ]}
                    onPress={() => toggleDay(day.value)}
                  >
                    <Text
                      style={[
                        styles.dayButtonText,
                        {
                          color: isSelected ? '#FFFFFF' : colors.text,
                          fontWeight: isSelected ? '600' : '400',
                        },
                      ]}
                    >
                      {day.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={[styles.daysHint, { color: colors.icon }]}>
              Selected: {repeatDays.map(d => daysOfWeek[d].fullName).join(', ')}
            </Text>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text }]}>Due Date</Text>
            <TouchableOpacity
              style={[styles.dateButton, { borderColor: colors.icon + '40', backgroundColor: colors.background }]}
              onPress={() => setShowCalendar(true)}
            >
              <Ionicons name="calendar-outline" size={20} color={colors.text} />
              <Text style={[styles.dateButtonText, { color: dueDate ? colors.text : colors.icon }]}>
                {dueDate ? new Date(dueDate + 'T00:00:00').toLocaleDateString('en-US', { 
                  weekday: 'short', 
                  year: 'numeric', 
                  month: 'short', 
                  day: 'numeric' 
                }) : 'Select a date'}
              </Text>
              <Ionicons name="chevron-forward" size={20} color={colors.icon} />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Scheduled Time</Text>
          <View style={[styles.timePickerContainer, { backgroundColor: colors.background, borderColor: colors.icon + '40' }]}>
            {/* Hour Picker */}
            <View style={styles.pickerColumn}>
              <ScrollView
                ref={hourScrollRef}
                showsVerticalScrollIndicator={false}
                snapToInterval={ITEM_HEIGHT}
                decelerationRate="fast"
                onMomentumScrollEnd={(event) => {
                  const index = Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT);
                  setSelectedHour(Math.max(0, Math.min(23, index)));
                }}
                contentContainerStyle={styles.pickerContent}
              >
                {hours.map((hour) => (
                  <View key={hour} style={[styles.pickerItem, { height: ITEM_HEIGHT }]}>
                    <Text
                      style={[
                        styles.pickerItemText,
                        {
                          color: selectedHour === hour ? colors.text : colors.icon,
                          fontSize: selectedHour === hour ? 24 : 18,
                          fontWeight: selectedHour === hour ? '600' : '400',
                        },
                      ]}
                    >
                      {hour.toString().padStart(2, '0')}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>

            {/* Separator */}
            <Text style={[styles.timeSeparator, { color: colors.text }]}>:</Text>

            {/* Minute Picker */}
            <View style={styles.pickerColumn}>
              <ScrollView
                ref={minuteScrollRef}
                showsVerticalScrollIndicator={false}
                snapToInterval={ITEM_HEIGHT}
                decelerationRate="fast"
                onMomentumScrollEnd={(event) => {
                  const index = Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT);
                  setSelectedMinute(Math.max(0, Math.min(59, index)));
                }}
                contentContainerStyle={styles.pickerContent}
              >
                {minutes.map((minute) => (
                  <View key={minute} style={[styles.pickerItem, { height: ITEM_HEIGHT }]}>
                    <Text
                      style={[
                        styles.pickerItemText,
                        {
                          color: selectedMinute === minute ? colors.text : colors.icon,
                          fontSize: selectedMinute === minute ? 24 : 18,
                          fontWeight: selectedMinute === minute ? '600' : '400',
                        },
                      ]}
                    >
                      {minute.toString().padStart(2, '0')}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>

            {/* Selection Indicator Overlay */}
            <View style={[styles.selectionIndicator, { borderColor: colors.icon + '30' }]} pointerEvents="none" />
          </View>
        </View>
      </ScrollView>

      {/* Calendar Modal */}
      <Modal
        visible={showCalendar}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowCalendar(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.calendarContainer, { backgroundColor: colors.background }]}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                onPress={() => {
                  const prevMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
                  setCalendarMonth(prevMonth);
                }}
              >
                <Ionicons name="chevron-back" size={24} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.calendarMonthText, { color: colors.text }]}>
                {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  const nextMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
                  setCalendarMonth(nextMonth);
                }}
              >
                <Ionicons name="chevron-forward" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.calendarWeekDays}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <Text key={day} style={[styles.weekDayText, { color: colors.icon }]}>
                  {day}
                </Text>
              ))}
            </View>
            
            <View style={styles.calendarGrid}>
              {getCalendarDays().map((date, index) => {
                if (!date) {
                  return <View key={`empty-${index}`} style={styles.calendarDay} />;
                }
                
                const dateStr = formatDate(date);
                const isSelected = dueDate === dateStr;
                const isToday = formatDate(new Date()) === dateStr;
                const isPast = date < new Date() && !isToday;
                
                return (
                  <TouchableOpacity
                    key={dateStr}
                    style={[
                      styles.calendarDay,
                      isSelected && { backgroundColor: '#FF8C42', borderRadius: 8 },
                      isToday && !isSelected && { borderWidth: 2, borderColor: '#FF8C42', borderRadius: 8 },
                    ]}
                    onPress={() => handleDateSelect(date)}
                    disabled={isPast}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        {
                          color: isPast ? colors.icon + '60' : isSelected ? '#FFFFFF' : colors.text,
                          fontWeight: isToday ? '600' : '400',
                        },
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            
            <TouchableOpacity
              style={[styles.calendarCloseButton, { backgroundColor: '#FF8C42' }]}
              onPress={() => setShowCalendar(false)}
            >
              <Text style={styles.calendarCloseButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View style={[styles.footer, { borderTopColor: colors.icon + '20' }]}>
        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSave}
          activeOpacity={0.8}
        >
          <Text style={styles.saveButtonText}>Save Task</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    paddingBottom: 16,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  placeholder: {
    width: 32,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  daysContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  dayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  daysHint: {
    fontSize: 12,
    marginTop: 8,
  },
  timePickerContainer: {
    height: ITEM_HEIGHT * VISIBLE_ITEMS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  pickerColumn: {
    flex: 1,
    height: '100%',
  },
  pickerContent: {
    paddingVertical: ITEM_HEIGHT,
  },
  pickerItem: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerItemText: {
    textAlign: 'center',
  },
  timeSeparator: {
    fontSize: 24,
    fontWeight: '600',
    marginHorizontal: 8,
  },
  selectionIndicator: {
    position: 'absolute',
    top: ITEM_HEIGHT,
    left: 0,
    right: 0,
    height: ITEM_HEIGHT,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    backgroundColor: 'transparent',
  },
  footer: {
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  saveButton: {
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    backgroundColor: '#FF8C42', // Orange color
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  dateButtonText: {
    flex: 1,
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  calendarContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  calendarMonthText: {
    fontSize: 18,
    fontWeight: '600',
  },
  calendarWeekDays: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 10,
  },
  weekDayText: {
    fontSize: 12,
    fontWeight: '600',
    width: 40,
    textAlign: 'center',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    marginBottom: 20,
  },
  calendarDay: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  calendarDayText: {
    fontSize: 14,
  },
  calendarCloseButton: {
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  calendarCloseButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
