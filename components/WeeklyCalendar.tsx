import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';

interface WeeklyCalendarProps {
  selectedDate?: Date;
  onDateSelect?: (date: Date) => void;
}

export const WeeklyCalendar = ({ selectedDate, onDateSelect }: WeeklyCalendarProps) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isDark = colorScheme === 'dark';

  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();

  const getStartOfWeek = (date: Date): Date => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  };

  const startOfWeek = getStartOfWeek(today);
  const weekDays: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(startOfWeek);
    date.setDate(startOfWeek.getDate() + i);
    weekDays.push(date);
  }

  const dayAbbreviations = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <View style={styles.container}>
      <View style={styles.row}>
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

          const showHighlight = isSelected;

          return (
            <TouchableOpacity
              key={index}
              style={styles.daySlot}
              onPress={() => onDateSelect?.(date)}
              activeOpacity={0.7}
            >
              <Text style={[styles.dayLabel, { color: colors.icon }]}>
                {dayAbbreviations[index]}
              </Text>
              {showHighlight ? (
                <LinearGradient
                  colors={[...Brand.gradientShort]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.dateCircleGradient}
                >
                  <Text style={styles.dateTextSelected}>{dateNum}</Text>
                </LinearGradient>
              ) : (
                <View
                  style={[
                    styles.dateCircle,
                    isToday && { borderColor: Brand.primary + '60', borderWidth: 1.5 },
                    { backgroundColor: isDark ? Brand.darkElevated : colors.icon + '0A' },
                  ]}
                >
                  <Text style={[styles.dateText, { color: colors.text }]}>{dateNum}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const CIRCLE = 40;

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  daySlot: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  dayLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  dateCircle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCircleGradient: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: {
    fontSize: 15,
    fontWeight: '600',
  },
  dateTextSelected: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
