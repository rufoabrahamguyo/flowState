import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { DailyTriggerInput, DateTriggerInput, WeeklyTriggerInput } from 'expo-notifications';
import { Task } from './storage';
import { logger } from './logger';
import { buildTodoNotificationDate, jsDayToExpoWeekday } from './time';

// Safely import notifications - may fail in Expo Go
let Notifications: typeof import('expo-notifications') | null = null;
let notificationsAvailable = false;

// Check environment BEFORE requiring the module to avoid error logs in Expo Go on Android
const isExpoGo = Constants.executionEnvironment === 'storeClient';
const isAndroidExpoGo = isExpoGo && Platform.OS === 'android';

if (!isAndroidExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications') as typeof import('expo-notifications');
    notificationsAvailable = true;

    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {
      notificationsAvailable = false;
    }
  } catch {
    notificationsAvailable = false;
  }
} else {
  notificationsAvailable = false;
}

const isNotificationsAvailable = () => notificationsAvailable && Notifications !== null;

const parseScheduledTime = (scheduledTime: string): { hour: number; minute: number } | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(scheduledTime);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  return { hour, minute };
};

export const requestNotificationPermissions = async (): Promise<boolean> => {
  if (!isNotificationsAvailable() || !Notifications) {
    return false;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#3A86FF',
      });
    }

    return finalStatus === 'granted';
  } catch {
    return false;
  }
};

export const scheduleTaskNotification = async (task: Task): Promise<string | null> => {
  if (!isNotificationsAvailable() || !Notifications) {
    return null;
  }

  const parsed = parseScheduledTime(task.scheduledTime);
  if (!parsed) {
    logger.warn('Invalid scheduled time for task:', task.id, task.scheduledTime);
    return null;
  }

  const { hour, minute } = parsed;
  const content = {
    title: task.name,
    body: task.description || 'Time to complete your task!',
    sound: true,
    priority: Notifications.AndroidNotificationPriority.HIGH,
  };

  try {
    if (task.type === 'todo' && task.dueDate) {
      const triggerDate = buildTodoNotificationDate(task.dueDate, task.scheduledTime);
      if (!triggerDate || triggerDate <= new Date()) {
        return null;
      }

      const trigger: DateTriggerInput = {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      };

      return await Notifications.scheduleNotificationAsync({ content, trigger });
    }

    const repeatDays =
      task.repeatDays && task.repeatDays.length > 0
        ? task.repeatDays
        : [0, 1, 2, 3, 4, 5, 6];

    let firstId: string | null = null;

    if (repeatDays.length === 7) {
      const trigger: DailyTriggerInput = {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      };
      firstId = await Notifications.scheduleNotificationAsync({ content, trigger });
    } else {
      for (const day of repeatDays) {
        const trigger: WeeklyTriggerInput = {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: jsDayToExpoWeekday(day),
          hour,
          minute,
        };
        const notificationId = await Notifications.scheduleNotificationAsync({ content, trigger });
        if (!firstId) firstId = notificationId;
      }
    }

    return firstId;
  } catch (error) {
    logger.warn('Failed to schedule notification for task:', task.id, error);
    return null;
  }
};

export const cancelTaskNotification = async (notificationId: string): Promise<void> => {
  if (!isNotificationsAvailable() || !Notifications) {
    return;
  }

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error) {
    logger.warn('Error canceling notification:', error);
  }
};

export const cancelAllNotifications = async (): Promise<void> => {
  if (!isNotificationsAvailable() || !Notifications) {
    return;
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    logger.warn('Error canceling all notifications:', error);
  }
};

export const rescheduleAllNotifications = async (tasks: Task[]): Promise<void> => {
  await cancelAllNotifications();
  const granted = await requestNotificationPermissions();
  if (!granted) return;

  for (const task of tasks) {
    await scheduleTaskNotification(task);
  }
};
