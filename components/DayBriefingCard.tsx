import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Brand, Colors } from '@/constants/theme';
import { Task } from '@/utils/storage';
import { isTaskCompletedToday } from '@/utils/streak';
import { formatDateToISO } from '@/utils/date';
import { generateDayBriefing } from '@/utils/aiSecretary';

interface DayBriefingCardProps {
  tasks: Task[];
  colors: (typeof Colors)['light'];
  onAskSecretary: () => void;
}

const PRIORITY_COLOR: Record<string, string> = {
  high: '#EF4444',
  medium: '#F59E0B',
  low: '#10B981',
};

export function DayBriefingCard({ tasks, colors, onAskSecretary }: DayBriefingCardProps) {
  const now = new Date();
  const today = formatDateToISO(now);
  const hour = now.getHours();

  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const openTodos = tasks.filter(t => !isTaskCompletedToday(t));
  if (openTodos.length === 0) return null;

  const sorted = [...openTodos].sort((a, b) => {
    const aOverdue = a.dueDate && a.dueDate < today ? -2 : 0;
    const bOverdue = b.dueDate && b.dueDate < today ? -2 : 0;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;
    const aToday = a.dueDate === today ? -1 : 0;
    const bToday = b.dueDate === today ? -1 : 0;
    if (aToday !== bToday) return aToday - bToday;
    const pRank: Record<string, number> = { high: 0, medium: 1, low: 2 };
    return pRank[a.priority ?? 'medium'] - pRank[b.priority ?? 'medium'];
  });

  const topTask = sorted[0];
  const briefing = generateDayBriefing(tasks, now);

  const priorityColor = PRIORITY_COLOR[topTask.priority ?? 'medium'];

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: Brand.primary + '22' }]}>
      <View style={styles.topRow}>
        <Text style={[styles.greeting, { color: colors.text }]}>{greeting}</Text>
        <View style={[styles.aiBadge, { backgroundColor: Brand.purple + '18' }]}>
          <Ionicons name="sparkles" size={11} color={Brand.purple} />
          <Text style={[styles.aiBadgeText, { color: Brand.purple }]}>AI Brief</Text>
        </View>
      </View>

      <Text style={[styles.briefing, { color: colors.icon }]}>{briefing}</Text>

      <View style={[styles.focusRow, { backgroundColor: colors.background, borderColor: colors.icon + '18' }]}>
        <View style={[styles.priorityDot, { backgroundColor: priorityColor }]} />
        <View style={styles.focusText}>
          <Text style={[styles.focusLabel, { color: colors.icon }]}>FOCUS FIRST</Text>
          <Text style={[styles.focusTask, { color: colors.text }]} numberOfLines={1}>
            {topTask.name}
          </Text>
        </View>
        {topTask.estimateMinutes ? (
          <Text style={[styles.focusEst, { color: colors.icon }]}>
            ~{topTask.estimateMinutes}m
          </Text>
        ) : null}
      </View>

      <TouchableOpacity
        style={[styles.askRow, { borderColor: Brand.primary + '35' }]}
        onPress={onAskSecretary}
        activeOpacity={0.7}
      >
        <Ionicons name="chatbubble-ellipses-outline" size={14} color={Brand.primary} />
        <Text style={[styles.askText, { color: Brand.primary }]}>Ask your AI secretary</Text>
        <Ionicons name="chevron-forward" size={13} color={Brand.primary + '80'} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  aiBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  briefing: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  focusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  priorityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  focusText: {
    flex: 1,
  },
  focusLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 1,
  },
  focusTask: {
    fontSize: 14,
    fontWeight: '700',
  },
  focusEst: {
    fontSize: 12,
    fontWeight: '600',
  },
  askRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  askText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
});
