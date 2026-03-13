import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';

interface WeeklyCalendarProps {
  selectedDate?: Date;
  onDateSelect?: (date: Date) => void;
}

export const WeeklyCalendar = ({ selectedDate, onDateSelect }: WeeklyCalendarProps) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  // Get current date
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  // Get the start of the week (Monday)
  const getStartOfWeek = (date: Date): Date => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
    return new Date(d.setDate(diff));
  };

  const startOfWeek = getStartOfWeek(today);
  const weekDays: Date[] = [];
  
  // Generate dates for the week (Monday to Sunday)
  for (let i = 0; i < 7; i++) {
    const date = new Date(startOfWeek);
    date.setDate(startOfWeek.getDate() + i);
    weekDays.push(date);
  }

  // Day abbreviations
  const dayAbbreviations = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Days of week row */}
      <View style={styles.daysRow}>
        {dayAbbreviations.map((day, index) => (
          <View key={index} style={styles.dayColumn}>
            <Text style={[styles.dayLabel, { color: colors.icon }]}>{day}</Text>
          </View>
        ))}
      </View>

      {/* Dates row */}
      <View style={styles.datesRow}>
        {weekDays.map((date, index) => {
          const dateNum = date.getDate();
          const isToday = 
            dateNum === currentDay && 
            date.getMonth() === currentMonth && 
            date.getFullYear() === currentYear;
          
          const isSelected = selectedDate
            ? dateNum === selectedDate.getDate() &&
              date.getMonth() === selectedDate.getMonth() &&
              date.getFullYear() === selectedDate.getFullYear()
            : isToday;

          return (
            <TouchableOpacity
              key={index}
              style={[
                styles.dateColumn,
                isSelected && styles.selectedDateColumn,
              ]}
              onPress={() => onDateSelect?.(date)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.dateText,
                  { color: colors.text },
                  (isToday || isSelected) && styles.todayDateText,
                ]}
              >
                {dateNum}
              </Text>
              {(isToday || isSelected) && <View style={styles.todayIndicator} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 20,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  dayColumn: {
    flex: 1,
    alignItems: 'center',
  },
  dayLabel: {
    fontSize: 13,
    fontWeight: '500',
    opacity: 0.7,
  },
  datesRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  dateColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    minHeight: 50,
    paddingVertical: 8,
    borderRadius: 8,
  },
  selectedDateColumn: {
    backgroundColor: 'rgba(255, 140, 66, 0.15)',
  },
  dateText: {
    fontSize: 17,
    fontWeight: '400',
  },
  todayDateText: {
    fontSize: 20,
    fontWeight: '700',
  },
  todayIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4CAF50',
    marginTop: 6,
  },
});
