import { Task } from './storage';
import { buildDayPlan } from './aiPlanner';
import { isTaskCompletedToday } from './streak';
import { formatDateToISO } from './date';

export interface ParsedTask {
  name: string;
  dueDate: string;
  scheduledTime: string;
  priority: 'low' | 'medium' | 'high';
  estimateMinutes: number;
}

export interface SecretaryResponse {
  text: string;
  action: 'create_task' | 'show_plan' | 'show_next' | 'none';
  parsedTask?: ParsedTask;
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function getNextDayOfWeek(dayName: string, now: Date): Date {
  const targetDow = DAY_NAMES.indexOf(dayName.toLowerCase());
  if (targetDow < 0) return now;
  const result = new Date(now);
  const currentDow = now.getDay();
  let daysAhead = targetDow - currentDow;
  if (daysAhead <= 0) daysAhead += 7;
  result.setDate(now.getDate() + daysAhead);
  return result;
}

function extractDate(input: string, now: Date): { date: string; cleaned: string } {
  let cleaned = input;
  let date = formatDateToISO(now);

  const byDayMatch = cleaned.match(
    /\b(?:by|on)\s+(next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i
  );
  if (byDayMatch) {
    const dayDate = getNextDayOfWeek(byDayMatch[2], now);
    if (byDayMatch[1]) dayDate.setDate(dayDate.getDate() + 7);
    date = formatDateToISO(dayDate);
    cleaned = cleaned.replace(byDayMatch[0], '').trim();
    return { date, cleaned };
  }

  if (/\btomorrow\b/i.test(cleaned)) {
    const tom = new Date(now);
    tom.setDate(now.getDate() + 1);
    date = formatDateToISO(tom);
    cleaned = cleaned.replace(/\btomorrow\b/i, '').trim();
    return { date, cleaned };
  }

  if (/\b(today|tonight)\b/i.test(cleaned)) {
    date = formatDateToISO(now);
    cleaned = cleaned.replace(/\b(today|tonight)\b/i, '').trim();
    return { date, cleaned };
  }

  if (/\bnext week\b/i.test(cleaned)) {
    const nextMon = new Date(now);
    const daysUntilMon = (8 - now.getDay()) % 7 || 7;
    nextMon.setDate(now.getDate() + daysUntilMon);
    date = formatDateToISO(nextMon);
    cleaned = cleaned.replace(/\bnext week\b/i, '').trim();
    return { date, cleaned };
  }

  const dayOnlyMatch = cleaned.match(
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i
  );
  if (dayOnlyMatch) {
    const dayDate = getNextDayOfWeek(dayOnlyMatch[1], now);
    date = formatDateToISO(dayDate);
    cleaned = cleaned.replace(dayOnlyMatch[0], '').trim();
  }

  return { date, cleaned };
}

function extractTime(input: string): { time: string; cleaned: string } {
  let cleaned = input;

  const fullMatch = cleaned.match(/\bat\s+(\d{1,2}):(\d{2})\s*(am|pm)?\b/i);
  if (fullMatch) {
    let h = parseInt(fullMatch[1], 10);
    const m = parseInt(fullMatch[2], 10);
    const ampm = fullMatch[3]?.toLowerCase();
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    const time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    return { time, cleaned: cleaned.replace(fullMatch[0], '').trim() };
  }

  const shortMatch = cleaned.match(/\b(?:at\s+)?(\d{1,2})\s*(am|pm)\b/i);
  if (shortMatch) {
    let h = parseInt(shortMatch[1], 10);
    const ampm = shortMatch[2].toLowerCase();
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    const time = `${String(h).padStart(2, '0')}:00`;
    return { time, cleaned: cleaned.replace(shortMatch[0], '').trim() };
  }

  if (/\b(?:at\s+)?noon\b/i.test(cleaned)) {
    return { time: '12:00', cleaned: cleaned.replace(/\b(?:at\s+)?noon\b/i, '').trim() };
  }
  if (/\bmorning\b/i.test(cleaned)) {
    return { time: '09:00', cleaned: cleaned.replace(/\bmorning\b/i, '').trim() };
  }
  if (/\bafternoon\b/i.test(cleaned)) {
    return { time: '14:00', cleaned: cleaned.replace(/\bafternoon\b/i, '').trim() };
  }
  if (/\bevening\b/i.test(cleaned)) {
    return { time: '18:00', cleaned: cleaned.replace(/\bevening\b/i, '').trim() };
  }

  return { time: '09:00', cleaned };
}

function extractPriority(input: string): { priority: 'low' | 'medium' | 'high'; cleaned: string } {
  if (/\b(urgent|asap|critical|immediately|important|high priority)\b/i.test(input)) {
    return {
      priority: 'high',
      cleaned: input.replace(/\b(urgent|asap|critical|immediately|important|high priority)\b/i, '').trim(),
    };
  }
  if (/\b(whenever|no rush|low priority|when you can|eventually)\b/i.test(input)) {
    return {
      priority: 'low',
      cleaned: input.replace(/\b(whenever|no rush|low priority|when you can|eventually)\b/i, '').trim(),
    };
  }
  return { priority: 'medium', cleaned: input };
}

function extractEstimate(input: string): { estimateMinutes: number; cleaned: string } {
  const hourMatch = input.match(/\b(\d+)\s*h(?:our)?s?\b/i);
  if (hourMatch) {
    return {
      estimateMinutes: parseInt(hourMatch[1], 10) * 60,
      cleaned: input.replace(hourMatch[0], '').trim(),
    };
  }
  const minMatch = input.match(/\b(\d+)\s*(?:min(?:ute)?s?|m)\b/i);
  if (minMatch) {
    return {
      estimateMinutes: parseInt(minMatch[1], 10),
      cleaned: input.replace(minMatch[0], '').trim(),
    };
  }
  return { estimateMinutes: 25, cleaned: input };
}

function cleanTaskName(text: string): string {
  const name = text
    .replace(/^(?:remind me to|add|create|schedule|don'?t forget to|i need to|we need to|make sure to|remember to|set a reminder to)\s*/i, '')
    .replace(/\s*[-–]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name.length > 0 ? name[0].toUpperCase() + name.slice(1) : name;
}

export function parseTaskFromText(input: string, now: Date = new Date()): ParsedTask {
  const { date, cleaned: d1 } = extractDate(input.trim(), now);
  const { time, cleaned: d2 } = extractTime(d1);
  const { priority, cleaned: d3 } = extractPriority(d2);
  const { estimateMinutes, cleaned: d4 } = extractEstimate(d3);
  const name = cleanTaskName(d4) || cleanTaskName(input);
  return { name, dueDate: date, scheduledTime: time, priority, estimateMinutes };
}

function isPlanIntent(input: string): boolean {
  return /\b(plan|schedule|organize|lay out)\s*(my\s*)?(day|week|morning|afternoon|schedule)\b/i.test(input)
    || /\bwhat.*(on my plate|i have today|should i do today|do i have)\b/i.test(input);
}

function isNextIntent(input: string): boolean {
  return /\b(what.*(?:next|should i do|do i work on|focus on|tackle|priorit)|next task|most urgent|highest priority|top priority)\b/i.test(input);
}

function isTaskCreationIntent(input: string): boolean {
  if (/^(what|how|when|why|show|list|plan|tell|help)\b/i.test(input.trim())) return false;
  if (/\?$/.test(input.trim())) return false;
  return /\b(remind|add|create|schedule|don'?t forget|need to|have to|meeting|call|email|send|review|prepare|submit|follow.?up|draft|complete|finish|update|book|arrange)\b/i.test(input);
}

export function generateDayBriefing(tasks: Task[], now: Date = new Date()): string {
  const today = formatDateToISO(now);
  const openTodos = tasks.filter(t => t.type === 'todo' && !isTaskCompletedToday(t));
  const overdue = openTodos.filter(t => t.dueDate && t.dueDate < today);
  const dueToday = openTodos.filter(t => t.dueDate === today);
  const totalMinutes = openTodos.reduce((s, t) => s + (t.estimateMinutes ?? 25), 0);

  if (openTodos.length === 0) return "All clear — nothing on the list.";

  const parts: string[] = [];
  if (overdue.length > 0) parts.push(`${overdue.length} overdue`);
  if (dueToday.length > 0) parts.push(`${dueToday.length} due today`);

  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const timeStr = h > 0 ? `${h}h${m > 0 ? ` ${m}m` : ''}` : `${m}m`;

  const base = `${openTodos.length} task${openTodos.length > 1 ? 's' : ''} · ~${timeStr}`;
  return parts.length > 0 ? `${base} · ${parts.join(' · ')}` : base;
}

export function processSecretaryQuery(
  input: string,
  tasks: Task[],
  now: Date = new Date()
): SecretaryResponse {
  const trimmed = input.trim();

  if (isPlanIntent(trimmed)) {
    const plan = buildDayPlan(tasks, [], now);
    if (plan.blocks.length === 0) {
      return {
        text: "You're all caught up — nothing left to schedule today!",
        action: 'show_plan',
      };
    }
    const first = plan.blocks[0];
    const h = Math.floor(plan.totalMinutes / 60);
    const m = plan.totalMinutes % 60;
    const timeStr = h > 0 ? `${h}h ${m > 0 ? `${m}m` : ''}`.trim() : `${m}m`;
    return {
      text: `Your day at a glance (~${timeStr}): Start with **${first.taskName}** at ${first.startTime}. ${plan.summary}`,
      action: 'show_plan',
    };
  }

  if (isNextIntent(trimmed)) {
    const today = formatDateToISO(now);
    const openTodos = tasks.filter(t => t.type === 'todo' && !isTaskCompletedToday(t));
    const overdue = openTodos.filter(t => t.dueDate && t.dueDate < today && t.priority === 'high');
    const dueTodayHigh = openTodos.filter(t => t.dueDate === today && t.priority === 'high');
    const dueToday = openTodos.filter(t => t.dueDate === today);
    const highPri = openTodos.filter(t => t.priority === 'high');
    const next = overdue[0] ?? dueTodayHigh[0] ?? dueToday[0] ?? highPri[0] ?? openTodos[0];

    if (!next) return { text: "Nothing pending — you're clear!", action: 'show_next' };

    const tags: string[] = [];
    if (next.dueDate && next.dueDate < today) tags.push('overdue');
    else if (next.dueDate === today) tags.push('due today');
    if (next.priority === 'high') tags.push('high priority');
    const tag = tags.length ? ` (${tags.join(', ')})` : '';
    const est = next.estimateMinutes ? ` · ~${next.estimateMinutes}m` : '';

    return {
      text: `Focus on **${next.name}**${tag}${est}`,
      action: 'show_next',
    };
  }

  if (isTaskCreationIntent(trimmed)) {
    const parsed = parseTaskFromText(trimmed, now);
    if (parsed.name.length > 2) {
      const today = formatDateToISO(now);
      const dateLabel = parsed.dueDate === today ? 'today' : parsed.dueDate;
      return {
        text: `Added **${parsed.name}** — due ${dateLabel} at ${parsed.scheduledTime}.`,
        action: 'create_task',
        parsedTask: parsed,
      };
    }
  }

  // Try treating any message as a task if it has enough words
  if (trimmed.split(' ').length >= 3) {
    const parsed = parseTaskFromText(trimmed, now);
    if (parsed.name.length > 2) {
      const today = formatDateToISO(now);
      const dateLabel = parsed.dueDate === today ? 'today' : parsed.dueDate;
      return {
        text: `Adding **${parsed.name}** to your list — due ${dateLabel}.`,
        action: 'create_task',
        parsedTask: parsed,
      };
    }
  }

  return {
    text: "I can help plan your day, find your next task, or add to-dos. Try: 'Plan my day', 'What's most urgent?' or 'Send report to Sarah by Friday at 3pm'.",
    action: 'none',
  };
}
