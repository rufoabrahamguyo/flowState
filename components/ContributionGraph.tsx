import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { Task } from '@/utils/storage';

interface ContributionGraphProps {
  tasks: Task[];
  daysToShow?: number; // Number of days to show (default: 365)
}

interface DayData {
  date: string;
  count: number;
  level: number; // 0-4 for color intensity
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
}

export const ContributionGraph: React.FC<ContributionGraphProps> = ({ 
  tasks, 
  daysToShow = 365 
}) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [selectedDay, setSelectedDay] = useState<DayData | null>(null);
  const [tooltipVisible, setTooltipVisible] = useState(false);

  // Calculate completion data for each day
  const dayData = useMemo(() => {
    const data: Map<string, number> = new Map();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Initialize all days with 0
    for (let i = 0; i < daysToShow; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      data.set(dateStr, 0);
    }

    // Count completions per day across all tasks
    tasks.forEach(task => {
      task.completedDates.forEach(date => {
        if (data.has(date)) {
          data.set(date, (data.get(date) || 0) + 1);
        }
      });
    });

    // Convert to array with day of week info
    const maxCount = Math.max(...Array.from(data.values()), 1);
    const dayArray: DayData[] = [];
    
    for (let i = daysToShow - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const count = data.get(dateStr) || 0;
      
      // Calculate level (0-4) based on count
      let level = 0;
      if (count > 0) {
        if (maxCount === 1) {
          level = 1;
        } else {
          const ratio = count / maxCount;
          if (ratio >= 0.8) level = 4;
          else if (ratio >= 0.6) level = 3;
          else if (ratio >= 0.4) level = 2;
          else level = 1;
        }
      }
      
      dayArray.push({
        date: dateStr,
        count,
        level,
        dayOfWeek: date.getDay(), // 0 = Sunday, 6 = Saturday
      });
    }

    return dayArray;
  }, [tasks, daysToShow]);

  // Group days into weeks - GitHub style (weeks as columns, days as rows)
  const weeks = useMemo(() => {
    const weekArray: (DayData | null)[][] = [];
    
    // Find the first Sunday before or on the first day
    const firstDay = new Date(dayData[0].date);
    const firstDayOfWeek = firstDay.getDay(); // 0 = Sunday
    
    // Create first week with nulls for days before our data starts
    const firstWeek: (DayData | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      firstWeek.push(null);
    }
    
    // Add days to weeks
    let currentWeek = [...firstWeek];
    dayData.forEach((day) => {
      currentWeek.push(day);
      
      // If we've filled a week (7 days), start a new one
      if (currentWeek.length === 7) {
        weekArray.push(currentWeek);
        currentWeek = [];
      }
    });
    
    // Add remaining days to last week (fill with nulls if needed)
    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      weekArray.push(currentWeek);
    }
    
    return weekArray;
  }, [dayData]);

  const getColorForLevel = (level: number): string => {
    // GitHub-style colors
    const colorsLight = [
      '#EBEDF0', // No activity
      '#9BE9A8', // Level 1 - light green
      '#40C463', // Level 2 - medium green
      '#30A14E', // Level 3 - dark green
      '#216E39', // Level 4 - darkest green
    ];
    
    const colorsDark = [
      '#161B22', // No activity
      '#0E4429', // Level 1
      '#006D32', // Level 2
      '#26A641', // Level 3
      '#39D353', // Level 4
    ];
    
    return colorScheme === 'dark' ? colorsDark[level] : colorsLight[level];
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { 
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Get month labels - positioned above the first week of each month
  const monthLabels = useMemo(() => {
    const labels: { weekIndex: number; label: string }[] = [];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    let lastMonth = -1;
    weeks.forEach((week, weekIndex) => {
      // Find first non-null day in week
      const firstDay = week.find(day => day !== null);
      if (firstDay) {
        const date = new Date(firstDay.date);
        const month = date.getMonth();
        if (month !== lastMonth) {
          labels.push({ weekIndex, label: months[month] });
          lastMonth = month;
        }
      }
    });
    
    return labels;
  }, [weeks]);

  const handleDayPress = (day: DayData | null) => {
    if (day && day.count > 0) {
      setSelectedDay(day);
      setTooltipVisible(true);
      // Auto-hide after 3 seconds
      setTimeout(() => setTooltipVisible(false), 3000);
    }
  };

  const dayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  return (
    <View style={styles.container}>
      {/* Month labels row */}
      <View style={styles.monthLabelsContainer}>
        <View style={styles.monthLabelsSpacer} />
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={styles.monthLabelsScroll}
        >
          <View style={styles.monthLabelsRow}>
            {monthLabels.map(({ weekIndex, label }) => {
              // Calculate position: each week is 14px wide (12px box + 2px margin)
              const position = weekIndex * 14;
              return (
                <Text 
                  key={`${weekIndex}-${label}`}
                  style={[
                    styles.monthLabel, 
                    { color: colors.icon, left: position }
                  ]}
                >
                  {label}
                </Text>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* Graph */}
      <View style={styles.graphContainer}>
        {/* Day labels column */}
        <View style={styles.dayLabelsColumn}>
          {dayLabels.map((day, index) => (
            <Text 
              key={index} 
              style={[
                styles.dayLabel, 
                { color: colors.icon }
              ]}
            >
              {day}
            </Text>
          ))}
        </View>

        {/* Weeks - scrollable */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={styles.graph}
        >
          <View style={styles.weeksContainer}>
            {weeks.map((week, weekIndex) => (
              <View key={weekIndex} style={styles.week}>
                {week.map((day, dayIndex) => {
                  if (day === null) {
                    return (
                      <View 
                        key={`${weekIndex}-${dayIndex}-empty`}
                        style={[styles.dayBox, { backgroundColor: 'transparent' }]} 
                      />
                    );
                  }
                  
                  return (
                    <TouchableOpacity
                      key={`${weekIndex}-${dayIndex}`}
                      style={[
                        styles.dayBox,
                        { backgroundColor: getColorForLevel(day.level) },
                        selectedDay?.date === day.date && styles.selectedBox,
                      ]}
                      onPress={() => handleDayPress(day)}
                      activeOpacity={0.7}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Tooltip */}
      {tooltipVisible && selectedDay && (
        <View style={styles.tooltipContainer}>
          <View style={[styles.tooltip, { backgroundColor: colors.background, borderColor: colors.icon + '40' }]}>
            <Text style={[styles.tooltipCount, { color: colors.text }]}>
              {selectedDay.count} {selectedDay.count === 1 ? 'contribution' : 'contributions'}
            </Text>
            <Text style={[styles.tooltipDate, { color: colors.icon }]}>
              {formatDate(selectedDay.date)}
            </Text>
          </View>
        </View>
      )}

      {/* Legend */}
      <View style={styles.legend}>
        <Text style={[styles.legendText, { color: colors.icon }]}>Less</Text>
        <View style={styles.legendBoxes}>
          {[0, 1, 2, 3, 4].map((level) => (
            <View
              key={level}
              style={[
                styles.legendBox,
                { backgroundColor: getColorForLevel(level) },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.legendText, { color: colors.icon }]}>More</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 16,
    paddingHorizontal: 4,
  },
  monthLabelsContainer: {
    flexDirection: 'row',
    marginBottom: 8,
    height: 16,
  },
  monthLabelsSpacer: {
    width: 20,
  },
  monthLabelsScroll: {
    flex: 1,
  },
  monthLabelsRow: {
    height: 16,
    position: 'relative',
    minWidth: '100%',
  },
  monthLabel: {
    fontSize: 10,
    position: 'absolute',
    top: 0,
  },
  graphContainer: {
    flexDirection: 'row',
  },
  dayLabelsColumn: {
    width: 20,
    marginRight: 4,
  },
  dayLabel: {
    fontSize: 10,
    height: 12,
    textAlign: 'center',
    marginBottom: 2,
    lineHeight: 12,
  },
  graph: {
    flex: 1,
  },
  weeksContainer: {
    flexDirection: 'row',
  },
  week: {
    flexDirection: 'column',
    marginRight: 2,
  },
  dayBox: {
    width: 12,
    height: 12,
    borderRadius: 2,
    marginBottom: 2,
  },
  selectedBox: {
    borderWidth: 2,
    borderColor: '#0969da',
  },
  tooltipContainer: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  tooltip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tooltipCount: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  tooltipDate: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 2,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 12,
    paddingRight: 4,
  },
  legendText: {
    fontSize: 10,
    marginHorizontal: 4,
  },
  legendBoxes: {
    flexDirection: 'row',
    gap: 2,
  },
  legendBox: {
    width: 12,
    height: 12,
    borderRadius: 2,
  },
});
