import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { logger } from './logger';
import { formatDateToISO } from './date';
import { Task } from './storage';

const PAIRS_CACHE_KEY = '@flowstate:accountabilityPairs';

export interface AccountabilityPair {
  id: string;
  taskId: string;
  taskName: string;
  ownerId: string;
  partnerId: string;
  status: 'pending' | 'active' | 'declined';
  partnerUsername: string;
  partnerPhotoUrl?: string;
  partnerCompletedToday: boolean;
  ownerCompletedToday: boolean;
  isOwner: boolean;
}

async function getAuthUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

function mapRow(row: {
  id: string;
  task_id: string;
  task_name: string;
  owner_id: string;
  partner_id: string;
  status: string;
  partner_username: string;
  partner_photo_url: string | null;
  partner_completed_today: boolean;
  owner_completed_today: boolean;
  is_owner: boolean;
}): AccountabilityPair {
  return {
    id: row.id,
    taskId: row.task_id,
    taskName: row.task_name,
    ownerId: row.owner_id,
    partnerId: row.partner_id,
    status: row.status as AccountabilityPair['status'],
    partnerUsername: row.partner_username,
    partnerPhotoUrl: row.partner_photo_url ?? undefined,
    partnerCompletedToday: row.partner_completed_today,
    ownerCompletedToday: row.owner_completed_today,
    isOwner: row.is_owner,
  };
}

async function computeLocalPairs(
  userId: string,
  tasks: Task[]
): Promise<AccountabilityPair[]> {
  const cached = await AsyncStorage.getItem(PAIRS_CACHE_KEY);
  if (!cached) return [];
  const pairs: AccountabilityPair[] = JSON.parse(cached);
  const today = formatDateToISO(new Date());

  return pairs.map(pair => {
    const ownerTask = tasks.find(t => t.id === pair.taskId);
    const ownerDone = ownerTask?.completedDates.includes(today) ?? false;
    return {
      ...pair,
      ownerCompletedToday: ownerDone,
      partnerCompletedToday: pair.partnerCompletedToday,
    };
  });
}

async function fetchAccountabilityPairsDirect(
  userId: string,
  tasks: Task[]
): Promise<AccountabilityPair[]> {
  if (!supabase) return [];

  const { data: rows, error } = await supabase
    .from('accountability_pairs')
    .select('id, task_id, owner_id, partner_id, status')
    .or(`owner_id.eq.${userId},partner_id.eq.${userId}`);

  if (error || !rows?.length) return [];

  const today = formatDateToISO(new Date());
  const taskIds = [...new Set(rows.map(r => r.task_id))];
  const { data: taskRows } = await supabase
    .from('tasks')
    .select('id, name, completed_dates, user_id')
    .in('id', taskIds);

  const taskById = new Map((taskRows ?? []).map(t => [t.id, t]));
  const partnerIds = [
    ...new Set(rows.map(r => (r.owner_id === userId ? r.partner_id : r.owner_id))),
  ];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, username, photo_url')
    .in('id', partnerIds);

  const profileById = new Map((profiles ?? []).map(p => [p.id, p]));

  return rows.map(row => {
    const isOwner = row.owner_id === userId;
    const partnerId = isOwner ? row.partner_id : row.owner_id;
    const partner = profileById.get(partnerId);
    const ownerTask = taskById.get(row.task_id);
    const ownerDone = ownerTask?.completed_dates?.includes(today) ?? false;

    return {
      id: row.id,
      taskId: row.task_id,
      taskName: ownerTask?.name ?? tasks.find(t => t.id === row.task_id)?.name ?? 'Habit',
      ownerId: row.owner_id,
      partnerId: row.partner_id,
      status: row.status as AccountabilityPair['status'],
      partnerUsername: partner?.username ?? 'Partner',
      partnerPhotoUrl: partner?.photo_url ?? undefined,
      ownerCompletedToday: ownerDone,
      partnerCompletedToday: false,
      isOwner,
    };
  });
}

export const AccountabilityService = {
  async getPairs(tasks: Task[] = []): Promise<AccountabilityPair[]> {
    if (!isSupabaseConfigured || !supabase) {
      const cached = await AsyncStorage.getItem('@flowstate:user');
      const userId = cached ? (JSON.parse(cached) as { id: string }).id : '';
      return computeLocalPairs(userId, tasks);
    }

    const userId = await getAuthUserId();
    if (!userId) return [];

    const { data, error } = await supabase.rpc('get_accountability_pairs');

    if (error) {
      if (error.message.includes('schema cache') || error.code === 'PGRST202') {
        const pairs = await fetchAccountabilityPairsDirect(userId, tasks);
        await AsyncStorage.setItem(PAIRS_CACHE_KEY, JSON.stringify(pairs));
        return pairs;
      }
      logger.warn('Failed to fetch accountability pairs:', error.message);
      return computeLocalPairs(userId, tasks);
    }

    const pairs = (data ?? []).map(mapRow);
    await AsyncStorage.setItem(PAIRS_CACHE_KEY, JSON.stringify(pairs));
    return pairs;
  },

  async invitePartner(taskId: string, taskName: string, partnerId: string): Promise<boolean> {
    const userId = await getAuthUserId();
    if (!userId || !supabase) {
      const local: AccountabilityPair = {
        id: `local-${Date.now()}`,
        taskId,
        taskName,
        ownerId: userId ?? 'local',
        partnerId,
        status: 'pending',
        partnerUsername: 'Partner',
        partnerCompletedToday: false,
        ownerCompletedToday: false,
        isOwner: true,
      };
      const existing = await this.getPairs();
      await AsyncStorage.setItem(PAIRS_CACHE_KEY, JSON.stringify([...existing, local]));
      return true;
    }

    const { error } = await supabase.from('accountability_pairs').insert({
      task_id: taskId,
      owner_id: userId,
      partner_id: partnerId,
      status: 'pending',
    });

    if (error) {
      logger.warn('Failed to invite accountability partner:', error.message);
      return false;
    }
    return true;
  },

  async respondToInvite(pairId: string, accept: boolean): Promise<boolean> {
    if (!supabase) {
      const pairs = await this.getPairs();
      const updated = pairs.map(p =>
        p.id === pairId ? { ...p, status: accept ? 'active' as const : 'declined' as const } : p
      );
      await AsyncStorage.setItem(PAIRS_CACHE_KEY, JSON.stringify(updated));
      return true;
    }

    const { error } = await supabase
      .from('accountability_pairs')
      .update({ status: accept ? 'active' : 'declined' })
      .eq('id', pairId);

    if (error) {
      logger.warn('Failed to respond to invite:', error.message);
      return false;
    }
    return true;
  },

  async removePair(pairId: string): Promise<boolean> {
    if (!supabase) {
      const pairs = await this.getPairs();
      await AsyncStorage.setItem(
        PAIRS_CACHE_KEY,
        JSON.stringify(pairs.filter(p => p.id !== pairId))
      );
      return true;
    }

    const { error } = await supabase.from('accountability_pairs').delete().eq('id', pairId);
    if (error) {
      logger.warn('Failed to remove pair:', error.message);
      return false;
    }
    return true;
  },

  getActivePairs(pairs: AccountabilityPair[]): AccountabilityPair[] {
    return pairs.filter(p => p.status === 'active');
  },

  getPendingInvites(pairs: AccountabilityPair[]): AccountabilityPair[] {
    return pairs.filter(p => p.status === 'pending' && !p.isOwner);
  },
};
