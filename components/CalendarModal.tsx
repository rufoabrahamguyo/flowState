import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Brand } from '@/constants/theme';
import { Colors } from '@/constants/theme';
import {
  formatDateToISO,
  getCalendarDaysForMonth,
  isPastDate,
  isTodayISO,
} from '@/utils/date';

interface CalendarModalProps {
  visible: boolean;
  onClose: () => void;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  colors: (typeof Colors)['light'];
  disablePastDates?: boolean;
}

export function CalendarModal({
  visible,
  onClose,
  selectedDate,
  onSelectDate,
  colors,
  disablePastDates = false,
}: CalendarModalProps) {
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());

  const handleSelect = (date: Date) => {
    onSelectDate(formatDateToISO(date));
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.calendarContainer, { backgroundColor: colors.background }]}>
          <View style={styles.calendarHeader}>
            <TouchableOpacity
              onPress={() =>
                setCalendarMonth(
                  new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                )
              }
              accessibilityRole="button"
              accessibilityLabel="Previous month"
            >
              <Ionicons name="chevron-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.calendarMonthText, { color: colors.text }]}>
              {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </Text>
            <TouchableOpacity
              onPress={() =>
                setCalendarMonth(
                  new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                )
              }
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <Ionicons name="chevron-forward" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.calendarWeekDays}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <Text key={day} style={[styles.weekDayText, { color: colors.icon }]}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {getCalendarDaysForMonth(calendarMonth).map((date, index) => {
              if (!date) {
                return <View key={`empty-${index}`} style={styles.calendarDay} />;
              }

              const dateStr = formatDateToISO(date);
              const isSelected = selectedDate === dateStr;
              const isToday = isTodayISO(dateStr);
              const isPast = disablePastDates && isPastDate(date);

              return (
                <TouchableOpacity
                  key={dateStr}
                  style={[
                    styles.calendarDay,
                    isSelected && { backgroundColor: Brand.primary, borderRadius: 8 },
                    isToday &&
                      !isSelected && {
                        borderWidth: 2,
                        borderColor: Brand.primary,
                        borderRadius: 8,
                      },
                  ]}
                  onPress={() => handleSelect(date)}
                  disabled={isPast}
                  accessibilityRole="button"
                  accessibilityLabel={date.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                  accessibilityState={{ selected: isSelected, disabled: isPast }}
                >
                  <Text
                    style={[
                      styles.calendarDayText,
                      {
                        color: isPast
                          ? colors.icon + '60'
                          : isSelected
                            ? '#FFFFFF'
                            : colors.text,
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
            style={[styles.calendarCloseButton, { backgroundColor: Brand.primary }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close calendar"
          >
            <Text style={styles.calendarCloseButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
