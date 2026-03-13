import { StorageService, Task } from './storage';
import { AuthService } from './auth';
import { logger } from './logger';

export const getTodayDate = (): string => {
  const today = new Date();
  return today.toISOString().split('T')[0]; // YYYY-MM-DD
};

export const isTaskCompletedToday = (task: Task): boolean => {
  const today = getTodayDate();
  return task.completedDates.includes(today);
};

export const markTaskComplete = async (taskId: string, completed: boolean): Promise<void> => {
  const tasks = await StorageService.getTasks();
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;

  const today = getTodayDate();
  let completedDates = [...task.completedDates];

  if (completed) {
    if (!completedDates.includes(today)) {
      completedDates.push(today);
    }
  } else {
    completedDates = completedDates.filter(date => date !== today);
  }

  await StorageService.updateTask(taskId, { completedDates });
};

export const checkAndUpdateStreak = async (): Promise<void> => {
  const tasks = await StorageService.getTasks();
  const streakData = await StorageService.getStreakData();
  const today = getTodayDate();

  // If we already checked today, don't update again
  if (streakData.lastCheckDate === today) {
    return;
  }

  // If last check was yesterday, check if all tasks were completed yesterday
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  let newCurrentStreak = streakData.currentStreak;
  let newBestStreak = streakData.bestStreak;

  if (streakData.lastCheckDate === yesterdayStr) {
    // Check if all tasks scheduled for yesterday were completed
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayDayOfWeek = yesterday.getDay();
    
    // Filter tasks that were scheduled for yesterday
    const yesterdayTasks = tasks.filter(task => 
      !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(yesterdayDayOfWeek)
    );
    
    const allCompletedYesterday = yesterdayTasks.length > 0 && yesterdayTasks.every(task => 
      task.completedDates.includes(yesterdayStr)
    );

    if (allCompletedYesterday) {
      newCurrentStreak = streakData.currentStreak + 1;
      newBestStreak = Math.max(newBestStreak, newCurrentStreak);
    } else {
      newCurrentStreak = 0; // Reset streak
    }
  } else if (streakData.lastCheckDate && streakData.lastCheckDate !== today) {
    // More than one day has passed, reset streak
    newCurrentStreak = 0;
  }

  await StorageService.updateStreak(newCurrentStreak, newBestStreak, today);
  
  // Sync streak with user account
  try {
    await AuthService.updateUserStreak(newCurrentStreak, newBestStreak);
  } catch (error) {
    logger.warn('Failed to sync streak with user account:', error);
  }
};

export const getAllTasksCompletedToday = async (): Promise<boolean> => {
  const tasks = await StorageService.getTasks();
  if (tasks.length === 0) return false;
  
  // Filter tasks scheduled for today
  const today = new Date();
  const todayDayOfWeek = today.getDay();
  const todayTasks = tasks.filter(task => 
    !task.repeatDays || task.repeatDays.length === 0 || task.repeatDays.includes(todayDayOfWeek)
  );
  
  if (todayTasks.length === 0) return false;
  
  const todayDate = getTodayDate();
  return todayTasks.every(task => task.completedDates.includes(todayDate));
};
