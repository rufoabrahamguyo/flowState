import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { Task } from './storage';
import { logger } from './logger';

// Safely import notifications - may fail in Expo Go
let Notifications: typeof import('expo-notifications') | null = null;
let notificationsAvailable = false;

// Check environment BEFORE requiring the module to avoid error logs in Expo Go on Android
const isExpoGo = Constants.executionEnvironment === 'storeClient';
const isAndroidExpoGo = isExpoGo && Platform.OS === 'android';

if (!isAndroidExpoGo) {
  // Only require notifications if NOT in Expo Go on Android (to avoid error logs)
  try {
    // Try to import notifications using require to catch errors at module load
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications') as typeof import('expo-notifications');
    notificationsAvailable = true;
    
    // Set notification handler only if available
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
    } catch (error) {
      // Silently handle - notifications may not be available
      notificationsAvailable = false;
    }
  } catch (error) {
    // Notifications module failed to load
    notificationsAvailable = false;
  }
} else {
  // Notifications not supported in Expo Go on Android SDK 53+
  // Don't require the module to avoid error logs
  notificationsAvailable = false;
}

// Check if notifications are available
const isNotificationsAvailable = () => {
  return notificationsAvailable && Notifications !== null;
};

export const requestNotificationPermissions = async (): Promise<boolean> => {
  if (!isNotificationsAvailable() || !Notifications) {
    // Silently return false - notifications not supported in Expo Go on Android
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
        lightColor: '#FF231F7C',
      });
    }

    return finalStatus === 'granted';
  } catch (error) {
    // Silently handle errors - notifications may not be available
    return false;
  }
};

export const scheduleTaskNotification = async (task: Task): Promise<string | null> => {
  if (!isNotificationsAvailable() || !Notifications) {
    // Silently return null - notifications not supported in Expo Go on Android
    return null;
  }

  try {
    const [hours, minutes] = task.scheduledTime.split(':').map(Number);
    
    const trigger = {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: hours,
      minute: minutes,
    } as Notifications.DailyTriggerInput;

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: task.name,
        body: task.description || 'Time to complete your task!',
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
      },
      trigger,
    });

    return notificationId;
  } catch (error) {
    // Silently handle errors - notifications may not be available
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
  await requestNotificationPermissions();
  
  for (const task of tasks) {
    await scheduleTaskNotification(task);
  }
};
