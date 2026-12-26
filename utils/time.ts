export const formatTimeDisplay = (time: string): string => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return time;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;

  return `${hour12}:${minutes.toString().padStart(2, '0')} ${period}`;
};

export const getDefaultScheduledTime = (): { hour: number; minute: number; value: string } => {
  const now = new Date();
  const hour = now.getHours();
  const minute = Math.ceil(now.getMinutes() / 15) * 15;
  const normalizedHour = minute >= 60 ? (hour + 1) % 24 : hour;
  const normalizedMinute = minute >= 60 ? 0 : minute;

  return {
    hour: normalizedHour,
    minute: normalizedMinute,
    value: `${normalizedHour.toString().padStart(2, '0')}:${normalizedMinute.toString().padStart(2, '0')}`,
  };
};

export const jsDayToExpoWeekday = (day: number): number => day + 1;

export const buildTodoNotificationDate = (dueDate: string, scheduledTime: string): Date | null => {
  const date = new Date(`${dueDate}T${scheduledTime}:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "now", "5m", "3h", "Mon", "Dec 3" — chat-list style timestamps. */
export const formatRelative = (iso: string): string => {
  const date = new Date(iso);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 7 * 86400) return date.toLocaleDateString(undefined, { weekday: 'short' });
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const formatClock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
