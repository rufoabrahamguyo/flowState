import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { logger } from './logger';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatDateToISO } from './date';

WebBrowser.maybeCompleteAuthSession();

const CALENDAR_TOKEN_KEY = '@flowstate:googleCalendarToken';
const CALENDAR_ENABLED_KEY = '@flowstate:calendarSyncEnabled';

export interface CalendarEvent {
  id: string;
  title: string;
  startMinutes: number;
  endMinutes: number;
  startTime: string;
  endTime: string;
}

function parseEventTime(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

function formatEventTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const GoogleCalendarService = {
  async isEnabled(): Promise<boolean> {
    const enabled = await AsyncStorage.getItem(CALENDAR_ENABLED_KEY);
    return enabled === 'true';
  },

  async setEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(CALENDAR_ENABLED_KEY, enabled ? 'true' : 'false');

    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (userId) {
        await supabase
          .from('profiles')
          .update({ calendar_sync_enabled: enabled })
          .eq('id', userId);
      }
    }
  },

  async getStoredToken(): Promise<string | null> {
    return AsyncStorage.getItem(CALENDAR_TOKEN_KEY);
  },

  async storeToken(token: string): Promise<void> {
    await AsyncStorage.setItem(CALENDAR_TOKEN_KEY, token);
  },

  async clearToken(): Promise<void> {
    await AsyncStorage.removeItem(CALENDAR_TOKEN_KEY);
    await AsyncStorage.setItem(CALENDAR_ENABLED_KEY, 'false');
  },

  getAuthConfig() {
    return {
      clientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
      androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
      scopes: [
        'https://www.googleapis.com/auth/calendar.readonly',
        'openid',
        'profile',
        'email',
      ],
      redirectUri: makeRedirectUri(),
    };
  },

  async fetchTodayEvents(accessToken: string): Promise<CalendarEvent[]> {
    const today = formatDateToISO(new Date());
    const timeMin = `${today}T00:00:00Z`;
    const timeMax = `${today}T23:59:59Z`;

    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    url.searchParams.set('timeMin', timeMin);
    url.searchParams.set('timeMax', timeMax);
    url.searchParams.set('singleEvents', 'true');
    url.searchParams.set('orderBy', 'startTime');

    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      logger.warn('Google Calendar fetch failed:', response.status);
      return [];
    }

    const data = await response.json();
    const items = data.items ?? [];

    return items
      .filter((item: { start?: { dateTime?: string }; end?: { dateTime?: string } }) =>
        item.start?.dateTime && item.end?.dateTime
      )
      .map((item: { id: string; summary?: string; start: { dateTime: string }; end: { dateTime: string } }) => ({
        id: item.id,
        title: item.summary ?? 'Busy',
        startMinutes: parseEventTime(item.start.dateTime),
        endMinutes: parseEventTime(item.end.dateTime),
        startTime: formatEventTime(item.start.dateTime),
        endTime: formatEventTime(item.end.dateTime),
      }));
  },

  async getTodayEvents(): Promise<CalendarEvent[]> {
    const enabled = await this.isEnabled();
    if (!enabled) return [];

    const token = await this.getStoredToken();
    if (!token) return [];

    try {
      return await this.fetchTodayEvents(token);
    } catch (error) {
      logger.error('Error fetching calendar events:', error);
      return [];
    }
  },
};

export { Google };
