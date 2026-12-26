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
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { StorageService, Task } from '@/utils/storage';
import { generateTaskId } from '@/utils/cloudSync';
import { scheduleTaskNotification, requestNotificationPermissions } from '@/utils/notifications';
import { logger } from '@/utils/logger';
import { Validation } from '@/utils/validation';
import { formatTimeDisplay, getDefaultScheduledTime } from '@/utils/time';
import { CalendarModal } from '@/components/CalendarModal';
import { PaywallModal } from '@/components/PaywallModal';
import { SubscriptionService } from '@/utils/subscription';
import { ProFeature } from '@/constants/subscription';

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
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [energy, setEnergy] = useState<'low' | 'medium' | 'high'>('medium');
  const [estimateMinutes, setEstimateMinutes] = useState(25);
  const defaultTime = getDefaultScheduledTime();
  const [scheduledTime, setScheduledTime] = useState(defaultTime.value);
  const [selectedHour, setSelectedHour] = useState(defaultTime.hour);
  const [selectedMinute, setSelectedMinute] = useState(defaultTime.minute);
  const [repeatDays, setRepeatDays] = useState<number[]>([]); // Default: no days selected
  const [dueDate, setDueDate] = useState<string>(''); // For todos: YYYY-MM-DD format
  const [showCalendar, setShowCalendar] = useState(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallFeature, setPaywallFeature] = useState<ProFeature>('unlimited_habits');
  const hourScrollRef = useRef<ScrollView>(null);
  const minuteScrollRef = useRef<ScrollView>(null);

  // Update scheduledTime when hour or minute changes
  useEffect(() => {
    const timeStr = `${selectedHour.toString().padStart(2, '0')}:${selectedMinute.toString().padStart(2, '0')}`;
    setScheduledTime(timeStr);
  }, [selectedHour, selectedMinute]);

  const scrollToTime = (hour: number, minute: number) => {
    hourScrollRef.current?.scrollTo({ y: hour * ITEM_HEIGHT, animated: false });
    minuteScrollRef.current?.scrollTo({ y: minute * ITEM_HEIGHT, animated: false });
  };

  const handleHourScroll = (offsetY: number) => {
    const index = Math.round(offsetY / ITEM_HEIGHT);
    setSelectedHour(Math.max(0, Math.min(23, index)));
  };

  const handleMinuteScroll = (offsetY: number) => {
    const index = Math.round(offsetY / ITEM_HEIGHT);
    setSelectedMinute(Math.max(0, Math.min(59, index)));
  };

  // Set initial scroll positions to the default time
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToTime(defaultTime.hour, defaultTime.minute);
    }, 100);
    return () => clearTimeout(timer);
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
  const priorityOptions = [
    { value: 'low' as const, label: 'Low', icon: 'flag-outline' as const },
    { value: 'medium' as const, label: 'Medium', icon: 'flag' as const },
    { value: 'high' as const, label: 'High', icon: 'alert-circle' as const },
  ];
  const energyOptions = [
    { value: 'low' as const, label: 'Light', icon: 'battery-half-outline' as const },
    { value: 'medium' as const, label: 'Steady', icon: 'flash-outline' as const },
    { value: 'high' as const, label: 'Deep', icon: 'flame-outline' as const },
  ];
  const estimateOptions = [5, 15, 25, 45, 60, 90];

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

    if (taskType === 'habit') {
      const existing = await StorageService.getTasks();
      const canAdd = await SubscriptionService.canAddHabit(existing);
      if (!canAdd) {
        setPaywallFeature('unlimited_habits');
        setPaywallVisible(true);
        return;
      }
      if (repeatDays.length === 0) {
        Alert.alert('Error', 'Please select at least one day');
        return;
      }
    } else {
      if (!dueDate) {
        Alert.alert('Error', 'Please select a due date');
        return;
      }
      if (!Validation.isValidDate(dueDate)) {
        Alert.alert('Error', 'Invalid due date format');
        return;
      }
    }

    // Validate scheduled time format
    if (!Validation.isValidTime(scheduledTime)) {
      Alert.alert('Error', 'Invalid scheduled time format');
      return;
    }

    const newTask: Task = {
      id: generateTaskId(),
      name: Validation.sanitizeString(name.trim(), 100),
      description: Validation.sanitizeString(description.trim(), 180),
      scheduledTime,
      repeatDays: taskType === 'todo' ? [] : repeatDays,
      createdAt: new Date().toISOString(),
      completedDates: [],
      type: taskType,
      dueDate: taskType === 'todo' ? dueDate : undefined,
      priority,
      energy,
      estimateMinutes,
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
            style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.icon + '20' }]}
            placeholder="Enter task name"
            placeholderTextColor={colors.icon}
            value={name}
            onChangeText={setName}
            autoFocus
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Notes</Text>
          <TextInput
            style={[styles.input, styles.textArea, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.icon + '20' }]}
            placeholder="Add context, link, or definition of done"
            placeholderTextColor={colors.icon}
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={180}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Priority</Text>
          <View style={styles.segmentRow}>
            {priorityOptions.map((option) => {
              const isSelected = priority === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.segmentButton,
                    {
                      backgroundColor: isSelected ? Brand.primary : 'transparent',
                      borderColor: isSelected ? Brand.primary : colors.icon + '40',
                    },
                  ]}
                  onPress={() => setPriority(option.value)}
                >
                  <Ionicons name={option.icon} size={16} color={isSelected ? '#FFFFFF' : colors.text} />
                  <Text style={[styles.segmentText, { color: isSelected ? '#FFFFFF' : colors.text }]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Energy</Text>
          <View style={styles.segmentRow}>
            {energyOptions.map((option) => {
              const isSelected = energy === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[
                    styles.segmentButton,
                    {
                      backgroundColor: isSelected ? Brand.cyan : 'transparent',
                      borderColor: isSelected ? Brand.cyan : colors.icon + '40',
                    },
                  ]}
                  onPress={() => setEnergy(option.value)}
                >
                  <Ionicons name={option.icon} size={16} color={isSelected ? '#FFFFFF' : colors.text} />
                  <Text style={[styles.segmentText, { color: isSelected ? '#FFFFFF' : colors.text }]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.text }]}>Focus Block</Text>
          <View style={styles.estimateGrid}>
            {estimateOptions.map((minutesValue) => {
              const isSelected = estimateMinutes === minutesValue;
              return (
                <TouchableOpacity
                  key={minutesValue}
                  style={[
                    styles.estimateButton,
                    {
                      backgroundColor: isSelected ? '#11181C' : 'transparent',
                      borderColor: isSelected ? '#11181C' : colors.icon + '40',
                    },
                  ]}
                  onPress={() => setEstimateMinutes(minutesValue)}
                >
                  <Text style={[styles.estimateText, { color: isSelected ? '#FFFFFF' : colors.text }]}>
                    {minutesValue}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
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
                        backgroundColor: isSelected ? Brand.primary : 'transparent',
                        borderColor: isSelected ? Brand.primary : colors.icon + '40',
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
          <Text style={[styles.selectedTimePreview, { color: Brand.primary }]}>
            {formatTimeDisplay(scheduledTime)}
          </Text>
          <View style={[styles.timePickerContainer, { backgroundColor: colors.background, borderColor: colors.icon + '40' }]}>
            {/* Hour Picker */}
            <View style={styles.pickerColumn}>
              <ScrollView
                ref={hourScrollRef}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
                snapToInterval={ITEM_HEIGHT}
                decelerationRate="fast"
                onScrollEndDrag={(event) => handleHourScroll(event.nativeEvent.contentOffset.y)}
                onMomentumScrollEnd={(event) => handleHourScroll(event.nativeEvent.contentOffset.y)}
                contentContainerStyle={styles.pickerContent}
              >
                {hours.map((hour) => (
                  <TouchableOpacity
                    key={hour}
                    style={[styles.pickerItem, { height: ITEM_HEIGHT }]}
                    onPress={() => {
                      setSelectedHour(hour);
                      hourScrollRef.current?.scrollTo({ y: hour * ITEM_HEIGHT, animated: true });
                    }}
                    activeOpacity={0.7}
                  >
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
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Separator */}
            <Text style={[styles.timeSeparator, { color: colors.text }]}>:</Text>

            {/* Minute Picker */}
            <View style={styles.pickerColumn}>
              <ScrollView
                ref={minuteScrollRef}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
                snapToInterval={ITEM_HEIGHT}
                decelerationRate="fast"
                onScrollEndDrag={(event) => handleMinuteScroll(event.nativeEvent.contentOffset.y)}
                onMomentumScrollEnd={(event) => handleMinuteScroll(event.nativeEvent.contentOffset.y)}
                contentContainerStyle={styles.pickerContent}
              >
                {minutes.map((minute) => (
                  <TouchableOpacity
                    key={minute}
                    style={[styles.pickerItem, { height: ITEM_HEIGHT }]}
                    onPress={() => {
                      setSelectedMinute(minute);
                      minuteScrollRef.current?.scrollTo({ y: minute * ITEM_HEIGHT, animated: true });
                    }}
                    activeOpacity={0.7}
                  >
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
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Selection Indicator Overlay */}
            <View style={[styles.selectionIndicator, { borderColor: colors.icon + '30' }]} pointerEvents="none" />
          </View>
        </View>
      </ScrollView>

      {/* Calendar Modal */}
      <CalendarModal
        visible={showCalendar}
        onClose={() => setShowCalendar(false)}
        selectedDate={dueDate}
        onSelectDate={setDueDate}
        colors={colors}
        disablePastDates
      />

      <View style={[styles.footer, { borderTopColor: colors.icon + '20' }]}>
        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSave}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Save task"
        >
          <Text style={styles.saveButtonText}>Save Task</Text>
        </TouchableOpacity>
      </View>
      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        feature={paywallFeature}
        colors={colors}
      />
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
    borderRadius: 14,
    padding: 16,
    fontSize: 16,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  estimateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  estimateButton: {
    width: '30.8%',
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  estimateText: {
    fontSize: 14,
    fontWeight: '700',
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
  selectedTimePreview: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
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
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    backgroundColor: Brand.primary,
    elevation: 8,
    shadowColor: Brand.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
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
});
