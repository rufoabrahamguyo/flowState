export const PRO_PRICE_MONTHLY = 6.99;

export const FREE_LIMITS = {
  maxActiveHabits: 7,
  historyDays: 30,
  maxAccountabilityPartners: 0,
  /** Friends per squad (owner not counted). */
  maxSquadFriends: 3,
} as const;

export const PRO_FEATURES = {
  unlimitedHabits: true,
  fullHistory: true,
  aiDailyPlanner: true,
  calendarSync: true,
  maxAccountabilityPartners: 1,
  advancedRecurrence: true,
} as const;

export type ProFeature =
  | 'unlimited_habits'
  | 'full_history'
  | 'ai_planner'
  | 'calendar_sync'
  | 'accountability'
  | 'advanced_recurrence';
