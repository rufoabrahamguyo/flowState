import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Brand, Colors } from '@/constants/theme';
import { DayPlan, PlanBlock } from '@/utils/aiPlanner';
import { CalendarEvent } from '@/utils/googleCalendar';

interface DayPlannerProps {
  plan: DayPlan;
  calendarEvents: CalendarEvent[];
  colors: (typeof Colors)['light'];
  onBlockPress?: (block: PlanBlock) => void;
}

const blockIcon: Record<PlanBlock['type'], keyof typeof Ionicons.glyphMap> = {
  focus: 'flash',
  habit: 'flame',
  todo: 'checkbox',
  break: 'cafe',
};

const blockColor: Record<PlanBlock['type'], string> = {
  focus: Brand.purple,
  habit: Brand.primary,
  todo: Brand.cyan,
  break: '#94A3B8',
};

export function DayPlanner({ plan, calendarEvents, colors, onBlockPress }: DayPlannerProps) {
  return (
    <View style={[styles.container, { borderColor: colors.icon + '20' }]}>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: Brand.primary + '18' }]}>
          <Ionicons name="sparkles" size={16} color={Brand.primary} />
          <Text style={[styles.badgeText, { color: Brand.primary }]}>AI Daily Plan</Text>
        </View>
      </View>

      <Text style={[styles.summary, { color: colors.text }]}>{plan.summary}</Text>

      {calendarEvents.length > 0 && (
        <View style={styles.calendarRow}>
          <Ionicons name="calendar" size={14} color={colors.icon} />
          <Text style={[styles.calendarHint, { color: colors.icon }]}>
            {calendarEvents.length} calendar event{calendarEvents.length > 1 ? 's' : ''} factored in
          </Text>
        </View>
      )}

      {plan.blocks.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="checkmark-done-circle" size={40} color={Brand.cyan} />
          <Text style={[styles.emptyText, { color: colors.icon }]}>Nothing left to schedule</Text>
        </View>
      ) : (
        <View style={styles.timeline}>
          {plan.blocks.map((block, index) => (
            <TouchableOpacity
              key={block.id}
              style={[styles.block, { backgroundColor: colors.background }]}
              onPress={() => onBlockPress?.(block)}
              activeOpacity={0.85}
            >
              <View style={styles.timeCol}>
                <Text style={[styles.timeText, { color: colors.text }]}>{block.startTime}</Text>
                <Text style={[styles.timeEnd, { color: colors.icon }]}>{block.endTime}</Text>
              </View>
              <View style={[styles.rail, { backgroundColor: blockColor[block.type] }]} />
              <View style={styles.blockBody}>
                <View style={styles.blockTop}>
                  <Ionicons name={blockIcon[block.type]} size={14} color={blockColor[block.type]} />
                  <Text style={[styles.blockTitle, { color: colors.text }]} numberOfLines={1}>
                    {block.taskName}
                  </Text>
                  <Text style={[styles.blockMeta, { color: colors.icon }]}>
                    {block.estimateMinutes}m
                  </Text>
                </View>
                <Text style={[styles.blockReason, { color: colors.icon }]}>{block.reason}</Text>
              </View>
              {index < plan.blocks.length - 1 && (
                <View style={[styles.connector, { backgroundColor: colors.icon + '20' }]} />
              )}
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginVertical: 12,
  },
  header: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  summary: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    marginBottom: 8,
  },
  calendarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  calendarHint: {
    fontSize: 12,
    fontWeight: '500',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
  },
  timeline: {
    gap: 0,
  },
  block: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    position: 'relative',
  },
  timeCol: {
    width: 48,
    alignItems: 'flex-end',
    marginRight: 10,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  timeEnd: {
    fontSize: 11,
    marginTop: 2,
  },
  rail: {
    width: 3,
    borderRadius: 2,
    alignSelf: 'stretch',
    minHeight: 40,
    marginRight: 12,
  },
  blockBody: {
    flex: 1,
  },
  blockTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  blockTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  blockMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  blockReason: {
    fontSize: 12,
    marginTop: 3,
    marginLeft: 20,
  },
  connector: {
    position: 'absolute',
    left: 58,
    bottom: 0,
    width: 3,
    height: 10,
  },
});
