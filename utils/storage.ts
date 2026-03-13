import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from './logger';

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
}

export interface StreakData {
  currentStreak: number;
  bestStreak: number;
  lastCheckDate: string; // YYYY-MM-DD
}

export const StorageService = {
  // Tasks
  async getTasks(): Promise<Task[]> {
    try {
      const data = await AsyncStorage.getItem(TASKS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      logger.error('Error getting tasks:', error);
      return [];
    }
  },

  async saveTasks(tasks: Task[]): Promise<void> {
    try {
      const jsonString = JSON.stringify(tasks);
      logger.log('Saving tasks to AsyncStorage:', tasks.length, 'tasks');
      await AsyncStorage.setItem(TASKS_KEY, jsonString);
      logger.log('Tasks saved successfully to AsyncStorage');
    } catch (error) {
      logger.error('Error saving tasks:', error);
      throw error; // Re-throw to allow caller to handle
    }
  },

  async addTask(task: Task): Promise<void> {
    try {
      const tasks = await this.getTasks();
      logger.log('Current tasks before add:', tasks.length);
      tasks.push(task);
      logger.log('Tasks after push:', tasks.length);
      await this.saveTasks(tasks);
      
      // Verify save
      const verifyTasks = await this.getTasks();
      logger.log('Tasks after save verification:', verifyTasks.length);
      if (verifyTasks.length !== tasks.length) {
        throw new Error('Task count mismatch after save');
      }
    } catch (error) {
      logger.error('Error in addTask:', error);
      throw error;
    }
  },

  async updateTask(taskId: string, updates: Partial<Task>): Promise<void> {
    const tasks = await this.getTasks();
    const index = tasks.findIndex(t => t.id === taskId);
    if (index !== -1) {
      tasks[index] = { ...tasks[index], ...updates };
      await this.saveTasks(tasks);
    }
  },

  async deleteTask(taskId: string): Promise<void> {
    const tasks = await this.getTasks();
    const filtered = tasks.filter(t => t.id !== taskId);
    await this.saveTasks(filtered);
  },

  // Streak
  async getStreakData(): Promise<StreakData> {
    try {
      const currentStreak = await AsyncStorage.getItem(STREAK_KEY);
      const bestStreak = await AsyncStorage.getItem(BEST_STREAK_KEY);
      const lastCheckDate = await AsyncStorage.getItem(LAST_CHECK_DATE_KEY);
      
      return {
        currentStreak: currentStreak ? parseInt(currentStreak, 10) : 0,
        bestStreak: bestStreak ? parseInt(bestStreak, 10) : 0,
        lastCheckDate: lastCheckDate || '',
      };
    } catch (error) {
      logger.error('Error getting streak data:', error);
      return { currentStreak: 0, bestStreak: 0, lastCheckDate: '' };
    }
  },

  async updateStreak(currentStreak: number, bestStreak: number, lastCheckDate: string): Promise<void> {
    try {
      await AsyncStorage.setItem(STREAK_KEY, currentStreak.toString());
      await AsyncStorage.setItem(BEST_STREAK_KEY, bestStreak.toString());
      await AsyncStorage.setItem(LAST_CHECK_DATE_KEY, lastCheckDate);
    } catch (error) {
      logger.error('Error updating streak:', error);
    }
  },
};
