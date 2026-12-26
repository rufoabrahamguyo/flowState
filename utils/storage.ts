import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from './logger';
import {
  fetchCloudTasks,
  fetchCloudStreak,
  syncAllCloudTasks,
  upsertCloudStreak,
  upsertCloudTask,
  deleteCloudTask,
  normalizeTasksForCloud,
} from './cloudSync';

const TASKS_KEY = '@flowstate:tasks';
const STREAK_KEY = '@flowstate:streak';
const BEST_STREAK_KEY = '@flowstate:bestStreak';
const LAST_CHECK_DATE_KEY = '@flowstate:lastCheckDate';

export interface Task {
  id: string;
  name: string;
  description: string;
  scheduledTime: string; // HH:mm format
  repeatDays: number[]; // Array of day numbers (0=Sunday, 1=Monday, ..., 6=Saturday)
  createdAt: string;
  completedDates: string[]; // Array of dates (YYYY-MM-DD) when task was completed
  type?: 'habit' | 'todo'; // Type of task - defaults to 'habit' for backward compatibility
  dueDate?: string; // Due date for todos (YYYY-MM-DD format)
  priority?: 'low' | 'medium' | 'high';
  energy?: 'low' | 'medium' | 'high';
  estimateMinutes?: number;
}

export interface StreakData {
  currentStreak: number;
  bestStreak: number;
  lastCheckDate: string; // YYYY-MM-DD
}

async function cacheTasksLocally(tasks: Task[]): Promise<void> {
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

async function cacheStreakLocally(data: StreakData): Promise<void> {
  await AsyncStorage.setItem(STREAK_KEY, data.currentStreak.toString());
  await AsyncStorage.setItem(BEST_STREAK_KEY, data.bestStreak.toString());
  await AsyncStorage.setItem(LAST_CHECK_DATE_KEY, data.lastCheckDate);
}

async function readTasksFromCache(): Promise<Task[]> {
  const data = await AsyncStorage.getItem(TASKS_KEY);
  return data ? JSON.parse(data) : [];
}

async function readStreakFromCache(): Promise<StreakData> {
  const currentStreak = await AsyncStorage.getItem(STREAK_KEY);
  const bestStreak = await AsyncStorage.getItem(BEST_STREAK_KEY);
  const lastCheckDate = await AsyncStorage.getItem(LAST_CHECK_DATE_KEY);

  return {
    currentStreak: currentStreak ? parseInt(currentStreak, 10) : 0,
    bestStreak: bestStreak ? parseInt(bestStreak, 10) : 0,
    lastCheckDate: lastCheckDate || '',
  };
}

async function readAndNormalizeLocalTasks(): Promise<Task[]> {
  const raw = await readTasksFromCache();
  const { tasks, reminted } = normalizeTasksForCloud(raw);
  if (reminted) {
    logger.log('Reminted legacy task IDs to UUIDs for cloud sync');
    await cacheTasksLocally(tasks);
  }
  return tasks;
}

export const StorageService = {
  async getTasks(): Promise<Task[]> {
    try {
      const localTasks = await readAndNormalizeLocalTasks();
      const cloudTasks = await fetchCloudTasks();

      if (cloudTasks !== null) {
        if (cloudTasks.length === 0 && localTasks.length > 0) {
          await syncAllCloudTasks(localTasks);
          const refreshed = await readAndNormalizeLocalTasks();
          return refreshed;
        }
        await cacheTasksLocally(cloudTasks);
        return cloudTasks;
      }
      return localTasks;
    } catch (error) {
      logger.error('Error getting tasks:', error);
      return readTasksFromCache();
    }
  },

  async saveTasks(tasks: Task[]): Promise<void> {
    try {
      const { tasks: normalized } = normalizeTasksForCloud(tasks);
      await cacheTasksLocally(normalized);
      await syncAllCloudTasks(normalized);
    } catch (error) {
      logger.error('Error saving tasks:', error);
      throw error;
    }
  },

  async addTask(task: Task): Promise<void> {
    try {
      const { tasks: [normalizedTask] } = normalizeTasksForCloud([task]);
      const tasks = await readTasksFromCache();
      tasks.push(normalizedTask);
      await cacheTasksLocally(tasks);
      await upsertCloudTask(normalizedTask);
    } catch (error) {
      logger.error('Error in addTask:', error);
      throw error;
    }
  },

  async updateTask(taskId: string, updates: Partial<Task>): Promise<void> {
    const tasks = await readTasksFromCache();
    const index = tasks.findIndex(t => t.id === taskId);
    if (index !== -1) {
      const updated = { ...tasks[index], ...updates };
      const { tasks: [normalized] } = normalizeTasksForCloud([updated]);
      tasks[index] = normalized;
      await cacheTasksLocally(tasks);
      await upsertCloudTask(normalized);
    }
  },

  async deleteTask(taskId: string): Promise<void> {
    const tasks = await readTasksFromCache();
    const filtered = tasks.filter(t => t.id !== taskId);
    await cacheTasksLocally(filtered);
    await deleteCloudTask(taskId);
  },

  async getStreakData(): Promise<StreakData> {
    try {
      const localStreak = await readStreakFromCache();
      const cloudStreak = await fetchCloudStreak();

      if (cloudStreak !== null) {
        const cloudIsEmpty =
          cloudStreak.currentStreak === 0 &&
          cloudStreak.bestStreak === 0 &&
          !cloudStreak.lastCheckDate;
        const localHasData =
          localStreak.currentStreak > 0 ||
          localStreak.bestStreak > 0 ||
          Boolean(localStreak.lastCheckDate);

        if (cloudIsEmpty && localHasData) {
          await upsertCloudStreak(localStreak);
          return localStreak;
        }
        await cacheStreakLocally(cloudStreak);
        return cloudStreak;
      }
      return localStreak;
    } catch (error) {
      logger.error('Error getting streak data:', error);
      return readStreakFromCache();
    }
  },

  async updateStreak(currentStreak: number, bestStreak: number, lastCheckDate: string): Promise<void> {
    try {
      const data: StreakData = { currentStreak, bestStreak, lastCheckDate };
      await cacheStreakLocally(data);
      await upsertCloudStreak(data);
    } catch (error) {
      logger.error('Error updating streak:', error);
    }
  },
};
