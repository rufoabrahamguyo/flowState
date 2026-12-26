import * as Crypto from 'expo-crypto';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Database } from '@/lib/database.types';
import { Task, StreakData } from './storage';
import { logger } from './logger';

type TaskRow = Database['public']['Tables']['tasks']['Row'];
type TaskInsert = Database['public']['Tables']['tasks']['Insert'];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function generateTaskId(): string {
  return Crypto.randomUUID();
}

export function isValidTaskId(id: string): boolean {
  return UUID_RE.test(id);
}

/** Remint legacy local IDs (e.g. Date.now()) so Supabase uuid columns accept them. */
export function normalizeTasksForCloud(tasks: Task[]): {
  tasks: Task[];
  reminted: boolean;
} {
  let reminted = false;
  const normalized = tasks.map(task => {
    if (isValidTaskId(task.id)) return task;
    reminted = true;
    return { ...task, id: generateTaskId() };
  });
  return { tasks: normalized, reminted };
}

async function getAuthUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export function mapRowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    scheduledTime: row.scheduled_time,
    repeatDays: row.repeat_days ?? [],
    createdAt: row.created_at,
    completedDates: row.completed_dates ?? [],
    type: row.type,
    dueDate: row.due_date ?? undefined,
    priority: row.priority,
    energy: row.energy,
    estimateMinutes: row.estimate_minutes,
  };
}

export function mapTaskToRow(task: Task, userId: string): TaskInsert {
  return {
    id: task.id,
    user_id: userId,
    name: task.name,
    description: task.description,
    scheduled_time: task.scheduledTime,
    repeat_days: task.repeatDays,
    created_at: task.createdAt,
    completed_dates: task.completedDates,
    type: task.type ?? 'habit',
    due_date: task.dueDate ?? null,
    priority: task.priority ?? 'medium',
    energy: task.energy ?? 'medium',
    estimate_minutes: task.estimateMinutes ?? 25,
  };
}

export async function fetchCloudTasks(): Promise<Task[] | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const userId = await getAuthUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    logger.warn('Failed to fetch tasks from cloud:', error.message);
    return null;
  }

  return (data ?? []).map(mapRowToTask);
}

export async function upsertCloudTask(task: Task): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;

  const userId = await getAuthUserId();
  if (!userId) return false;

  const { tasks: [normalized] } = normalizeTasksForCloud([task]);
  const { error } = await supabase.from('tasks').upsert(mapTaskToRow(normalized, userId), {
    onConflict: 'id',
  });

  if (error) {
    logger.warn('Failed to upsert task to cloud:', error.message);
    return false;
  }
  return true;
}

export async function deleteCloudTask(taskId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;

  const userId = await getAuthUserId();
  if (!userId) return false;

  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId);

  if (error) {
    logger.warn('Failed to delete task from cloud:', error.message);
    return false;
  }
  return true;
}

export async function syncAllCloudTasks(tasks: Task[]): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;

  const userId = await getAuthUserId();
  if (!userId) return false;

  const { data: existing, error: fetchError } = await supabase
    .from('tasks')
    .select('id')
    .eq('user_id', userId);

  if (fetchError) {
    logger.warn('Failed to list cloud tasks:', fetchError.message);
    return false;
  }

  const localIds = new Set(tasks.map(t => t.id));
  const toDelete = (existing ?? []).filter(row => !localIds.has(row.id)).map(row => row.id);

  if (toDelete.length > 0) {
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .in('id', toDelete)
      .eq('user_id', userId);

    if (deleteError) {
      logger.warn('Failed to prune cloud tasks:', deleteError.message);
      return false;
    }
  }

  if (tasks.length === 0) return true;

  const { tasks: normalized } = normalizeTasksForCloud(tasks);
  const rows = normalized.map(task => mapTaskToRow(task, userId));
  const { error: upsertError } = await supabase.from('tasks').upsert(rows, { onConflict: 'id' });

  if (upsertError) {
    logger.warn('Failed to sync tasks to cloud:', upsertError.message);
    return false;
  }
  return true;
}

export async function fetchCloudStreak(): Promise<StreakData | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const userId = await getAuthUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from('streak_data')
    .select('current_streak,best_streak,last_check_date')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logger.warn('Failed to fetch streak from cloud:', error.message);
    return null;
  }

  if (!data) {
    return { currentStreak: 0, bestStreak: 0, lastCheckDate: '' };
  }

  return {
    currentStreak: data.current_streak ?? 0,
    bestStreak: data.best_streak ?? 0,
    lastCheckDate: data.last_check_date ?? '',
  };
}

export async function upsertCloudStreak(data: StreakData): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;

  const userId = await getAuthUserId();
  if (!userId) return false;

  const { error } = await supabase.from('streak_data').upsert(
    {
      user_id: userId,
      current_streak: data.currentStreak,
      best_streak: data.bestStreak,
      last_check_date: data.lastCheckDate,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    logger.warn('Failed to sync streak to cloud:', error.message);
    return false;
  }
  return true;
}

export type CloudFriendProfile = {
  id: string;
  username: string;
  photo_url: string | null;
  current_streak: number;
  best_streak: number;
};

async function fetchCloudFriendsDirect(userId: string): Promise<CloudFriendProfile[] | null> {
  if (!supabase) return null;

  const { data: rows, error } = await supabase
    .from('friends')
    .select('friend_id')
    .eq('user_id', userId);

  if (error) {
    logger.warn('Failed to fetch friends from cloud:', error.message);
    return null;
  }

  if (!rows?.length) return [];

  const ids = rows.map(row => row.friend_id);
  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('id, username, photo_url, current_streak, best_streak')
    .in('id', ids);

  if (profileError) {
    logger.warn('Failed to fetch friend profiles:', profileError.message);
    return null;
  }

  return (profiles ?? []).map(p => ({
    id: p.id,
    username: p.username,
    photo_url: p.photo_url,
    current_streak: p.current_streak,
    best_streak: p.best_streak,
  }));
}

export async function fetchCloudFriends(): Promise<CloudFriendProfile[] | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  const userId = await getAuthUserId();
  if (!userId) return null;

  const { data, error } = await supabase.rpc('get_friends');

  if (error) {
    if (error.message.includes('schema cache') || error.code === 'PGRST202') {
      return fetchCloudFriendsDirect(userId);
    }
    logger.warn('Failed to fetch friends from cloud:', error.message);
    return null;
  }

  return data ?? [];
}

export async function addCloudFriend(friendId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;

  const userId = await getAuthUserId();
  if (!userId) return false;

  const { error } = await supabase.from('friends').insert({
    user_id: userId,
    friend_id: friendId,
  });

  if (error) {
    if (error.code === '23505') return true;
    logger.warn('Failed to add friend to cloud:', error.message);
    return false;
  }
  return true;
}

export async function removeCloudFriend(friendId: string): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return true;

  const userId = await getAuthUserId();
  if (!userId) return false;

  const { error } = await supabase
    .from('friends')
    .delete()
    .eq('user_id', userId)
    .eq('friend_id', friendId);

  if (error) {
    logger.warn('Failed to remove friend from cloud:', error.message);
    return false;
  }
  return true;
}
