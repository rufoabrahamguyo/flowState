import { Task } from './storage';
import { CalendarEvent } from './googleCalendar';
import { formatDateToISO } from './date';
import { isTaskCompletedToday } from './streak';

export interface PlanBlock {
  id: string;
  taskId: string;
  taskName: string;
  startTime: string;
  endTime: string;
  estimateMinutes: number;
  priority: 'low' | 'medium' | 'high';
  energy: 'low' | 'medium' | 'high';
  type: 'habit' | 'todo' | 'focus' | 'break';
  reason: string;
}

export interface DayPlan {
  summary: string;
  blocks: PlanBlock[];
  focusBlockCount: number;
  habitsRemaining: number;
  urgentCount: number;
  totalMinutes: number;
}

const priorityRank = { high: 0, medium: 1, low: 2 };
const energyRank = { high: 0, medium: 1, low: 2 };

function parseTime(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addMinutes(time: string, minutes: number): string {
  return formatMinutes(parseTime(time) + minutes);
}

function isBusyAt(minutes: number, events: CalendarEvent[]): boolean {
  return events.some(e => minutes >= e.startMinutes && minutes < e.endMinutes);
}

function nextFreeSlot(fromMinutes: number, duration: number, events: CalendarEvent[]): number {
  let slot = fromMinutes;
  const dayEnd = 22 * 60;
  while (slot + duration <= dayEnd) {
    const overlaps = events.some(
      e => slot < e.endMinutes && slot + duration > e.startMinutes
    );
    if (!overlaps) return slot;
    const blocking = events
      .filter(e => slot < e.endMinutes && slot + duration > e.startMinutes)
      .sort((a, b) => a.endMinutes - b.endMinutes)[0];
    slot = blocking ? blocking.endMinutes + 5 : slot + 15;
  }
  return fromMinutes;
}

export function buildDayPlan(
  tasks: Task[],
  calendarEvents: CalendarEvent[] = [],
  now = new Date()
): DayPlan {
  const today = formatDateToISO(now);
  const todayDow = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const habits = tasks.filter(
    t =>
      (!t.type || t.type === 'habit') &&
      (!t.repeatDays?.length || t.repeatDays.includes(todayDow)) &&
      !isTaskCompletedToday(t)
  );

  const todos = tasks.filter(
    t =>
      t.type === 'todo' &&
      t.dueDate &&
      t.dueDate <= today &&
      !t.completedDates.includes(today)
  );

  const items = [...habits, ...todos].sort((a, b) => {
    const aUrgent = a.type === 'todo' && a.dueDate === today ? -1 : 0;
    const bUrgent = b.type === 'todo' && b.dueDate === today ? -1 : 0;
    if (aUrgent !== bUrgent) return aUrgent - bUrgent;
    const pDiff =
      priorityRank[a.priority ?? 'medium'] - priorityRank[b.priority ?? 'medium'];
    if (pDiff !== 0) return pDiff;
    const eDiff = energyRank[b.energy ?? 'medium'] - energyRank[a.energy ?? 'medium'];
    if (eDiff !== 0) return eDiff;
    return parseTime(a.scheduledTime) - parseTime(b.scheduledTime);
  });

  const blocks: PlanBlock[] = [];
  let cursor = Math.max(currentMinutes, 8 * 60);
  let focusBlockCount = 0;

  for (const task of items) {
    const estimate = task.estimateMinutes ?? 25;
    const anchor = parseTime(task.scheduledTime);
    let start = anchor >= currentMinutes ? anchor : nextFreeSlot(cursor, estimate, calendarEvents);
    if (isBusyAt(start, calendarEvents)) {
      start = nextFreeSlot(start, estimate, calendarEvents);
    }
    const end = addMinutes(formatMinutes(start), estimate);

    const isFocus = (task.energy ?? 'medium') === 'high' || (task.priority ?? 'medium') === 'high';
    if (isFocus) focusBlockCount++;

    let reason = 'Scheduled slot';
    if (task.type === 'todo' && task.dueDate === today) reason = 'Due today';
    else if ((task.priority ?? 'medium') === 'high') reason = 'High priority';
    else if ((task.energy ?? 'medium') === 'high') reason = 'Deep focus window';

    blocks.push({
      id: `block-${task.id}`,
      taskId: task.id,
      taskName: task.name,
      startTime: formatMinutes(start),
      endTime: end,
      estimateMinutes: estimate,
      priority: task.priority ?? 'medium',
      energy: task.energy ?? 'medium',
      type: task.type === 'todo' ? 'todo' : isFocus ? 'focus' : 'habit',
      reason,
    });

    cursor = parseTime(end) + 10;
  }

  const habitsRemaining = habits.length;
  const urgentCount = todos.filter(t => t.dueDate === today).length;
  const totalMinutes = blocks.reduce((s, b) => s + b.estimateMinutes, 0);

  let summary: string;
  if (blocks.length === 0) {
    summary = "You're all caught up today — great work!";
  } else {
    const parts: string[] = [];
    if (focusBlockCount > 0) parts.push(`${focusBlockCount} focus block${focusBlockCount > 1 ? 's' : ''}`);
    if (habitsRemaining > 0) parts.push(`${habitsRemaining} habit${habitsRemaining > 1 ? 's' : ''} left`);
    if (urgentCount > 0) parts.push(`${urgentCount} deadline${urgentCount > 1 ? 's' : ''} today`);
    summary = `You've got ${parts.join(', ')} — here's the order (~${totalMinutes}m).`;
  }

  return { summary, blocks, focusBlockCount, habitsRemaining, urgentCount, totalMinutes };
}
