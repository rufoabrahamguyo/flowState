import AsyncStorage from '@react-native-async-storage/async-storage';
import { FREE_LIMITS, ProFeature } from '@/constants/subscription';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { logger } from './logger';
import { Task } from './storage';

const PRO_KEY = '@flowstate:isPro';
const PRO_EXPIRES_KEY = '@flowstate:proExpiresAt';

export interface SubscriptionState {
  isPro: boolean;
  proExpiresAt: string | null;
}

async function getAuthUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export const SubscriptionService = {
  async getState(): Promise<SubscriptionState> {
    try {
      const localPro = await AsyncStorage.getItem(PRO_KEY);
      const localExpires = await AsyncStorage.getItem(PRO_EXPIRES_KEY);

      if (isSupabaseConfigured && supabase) {
        const userId = await getAuthUserId();
        if (userId) {
          const { data, error } = await supabase
            .from('profiles')
            .select('is_pro, pro_expires_at')
            .eq('id', userId)
            .maybeSingle();

          if (!error && data) {
            const expiresAt = data.pro_expires_at;
            const isExpired = expiresAt ? new Date(expiresAt) < new Date() : false;
            const isPro = Boolean(data.is_pro) && !isExpired;
            await AsyncStorage.setItem(PRO_KEY, isPro ? 'true' : 'false');
            if (expiresAt) {
              await AsyncStorage.setItem(PRO_EXPIRES_KEY, expiresAt);
            }
            return { isPro, proExpiresAt: expiresAt };
          }
        }
      }

      const isPro = localPro === 'true';
      const proExpiresAt = localExpires;
      if (proExpiresAt && new Date(proExpiresAt) < new Date()) {
        return { isPro: false, proExpiresAt };
      }
      return { isPro, proExpiresAt };
    } catch (error) {
      logger.error('Error getting subscription state:', error);
      return { isPro: false, proExpiresAt: null };
    }
  },

  async isPro(): Promise<boolean> {
    const state = await this.getState();
    return state.isPro;
  },

  async activatePro(months = 1): Promise<void> {
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + months);
    const expiresIso = expiresAt.toISOString();

    await AsyncStorage.setItem(PRO_KEY, 'true');
    await AsyncStorage.setItem(PRO_EXPIRES_KEY, expiresIso);

    if (isSupabaseConfigured && supabase) {
      const userId = await getAuthUserId();
      if (userId) {
        await supabase
          .from('profiles')
          .update({ is_pro: true, pro_expires_at: expiresIso })
          .eq('id', userId);
      }
    }
  },

  async deactivatePro(): Promise<void> {
    await AsyncStorage.setItem(PRO_KEY, 'false');
    await AsyncStorage.removeItem(PRO_EXPIRES_KEY);

    if (isSupabaseConfigured && supabase) {
      const userId = await getAuthUserId();
      if (userId) {
        await supabase
          .from('profiles')
          .update({ is_pro: false, pro_expires_at: null })
          .eq('id', userId);
      }
    }
  },

  countActiveHabits(tasks: Task[]): number {
    return tasks.filter(t => !t.type || t.type === 'habit').length;
  },

  async canAddHabit(tasks: Task[]): Promise<boolean> {
    if (await this.isPro()) return true;
    return this.countActiveHabits(tasks) < FREE_LIMITS.maxActiveHabits;
  },

  getHistoryDays(isPro: boolean): number {
    return isPro ? 365 : FREE_LIMITS.historyDays;
  },

  async canUseFeature(feature: ProFeature): Promise<boolean> {
    const isPro = await this.isPro();
    if (isPro) return true;
    return false;
  },

  getLimitMessage(feature: ProFeature): string {
    const messages: Record<ProFeature, string> = {
      unlimited_habits: `Free plan includes up to ${FREE_LIMITS.maxActiveHabits} active habits. Upgrade to Pro for unlimited habits.`,
      full_history: `Free plan includes ${FREE_LIMITS.historyDays}-day history. Upgrade to Pro for full year insights.`,
      ai_planner: 'AI Daily Planner is a Pro feature. Upgrade to get a personalized day plan.',
      calendar_sync: 'Google Calendar sync is a Pro feature. Upgrade to plan around your real schedule.',
      accountability: 'Accountability pairs are a Pro feature. Upgrade to share habits with a partner.',
      advanced_recurrence: 'Custom recurrence patterns are a Pro feature. Free includes weekly scheduling.',
    };
    return messages[feature];
  },
};
