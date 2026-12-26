import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { FREE_LIMITS } from '@/constants/subscription';
import { SubscriptionService, SubscriptionState } from '@/utils/subscription';

interface SubscriptionContextValue extends SubscriptionState {
  loading: boolean;
  refresh: () => Promise<void>;
  activatePro: (months?: number) => Promise<void>;
  deactivatePro: () => Promise<void>;
  historyDays: number;
  maxHabits: number;
}

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SubscriptionState>({ isPro: false, proExpiresAt: null });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const next = await SubscriptionService.getState();
    setState(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activatePro = useCallback(async (months = 1) => {
    await SubscriptionService.activatePro(months);
    await refresh();
  }, [refresh]);

  const deactivatePro = useCallback(async () => {
    await SubscriptionService.deactivatePro();
    await refresh();
  }, [refresh]);

  const value: SubscriptionContextValue = {
    ...state,
    loading,
    refresh,
    activatePro,
    deactivatePro,
    historyDays: SubscriptionService.getHistoryDays(state.isPro),
    maxHabits: state.isPro ? Infinity : FREE_LIMITS.maxActiveHabits,
  };

  return (
    <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>
  );
}

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error('useSubscription must be used within SubscriptionProvider');
  }
  return ctx;
}
