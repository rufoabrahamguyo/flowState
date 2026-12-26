import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { makeRedirectUri } from 'expo-auth-session';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import * as WebBrowser from 'expo-web-browser';
import { logger } from './logger';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  addCloudFriend,
  CloudFriendProfile,
  fetchCloudFriends,
  removeCloudFriend,
} from './cloudSync';
import { persistProfilePhoto } from './profilePhoto';

const USER_KEY = '@flowstate:user';
const FRIENDS_KEY = '@flowstate:friends';

const isLocalAuthFallbackEnabled = __DEV__ && !isSupabaseConfigured;

export interface User {
  id: string;
  email: string;
  username: string;
  currentStreak: number;
  bestStreak: number;
  createdAt: string;
  photoUri?: string; // Optional profile photo URI
}

export interface Friend {
  id: string;
  username: string;
  email: string;
  currentStreak: number;
  bestStreak: number;
  photoUri?: string;
}

export interface SignUpResult {
  user: User;
  needsEmailConfirmation: boolean;
}

export const getAuthErrorMessage = (error: unknown): string => {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code: string }).code);
    if (code === 'PGRST205') {
      return 'Database not set up yet. Open Supabase → SQL Editor and run the script in supabase/schema.sql.';
    }
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const message = String((error as { message: string }).message);
    if (message.toLowerCase().includes('email not confirmed')) {
      return 'Please confirm your email before signing in.';
    }
    if (message.toLowerCase().includes('invalid login credentials')) {
      return 'Invalid email or password.';
    }
    if (message.toLowerCase().includes('user already registered')) {
      return 'An account with this email already exists. Try signing in.';
    }
    if (message.toLowerCase().includes('email rate limit exceeded')) {
      return 'Too many emails sent. Wait a few minutes, or disable email confirmation in Supabase for development.';
    }
    if (message.toLowerCase().includes('schema cache')) {
      return 'Database tables missing. Run supabase/schema.sql in your Supabase SQL Editor.';
    }
    return message;
  }
  return 'Something went wrong. Please try again.';
};

const mergeLocalProfile = async (user: User): Promise<User> => {
  try {
    const localData = await AsyncStorage.getItem(USER_KEY);
    if (!localData) return user;

    const local: User = JSON.parse(localData);
    if (local.id !== user.id) return user;

    let photoUri = local.photoUri?.trim() || user.photoUri;
    if (photoUri) {
      const info = await FileSystem.getInfoAsync(photoUri);
      if (!info.exists) {
        photoUri = user.photoUri;
      }
    }

    return {
      ...user,
      username: local.username?.trim() || user.username,
      photoUri: photoUri || undefined,
    };
  } catch {
    return user;
  }
};

const mapSupabaseProfileToUser = (profile: {
  id: string;
  email: string | null;
  username: string | null;
  current_streak: number | null;
  best_streak: number | null;
  created_at: string | null;
  photo_url?: string | null;
}): User => ({
  id: profile.id,
  email: profile.email ?? '',
  username: profile.username ?? 'user',
  currentStreak: profile.current_streak ?? 0,
  bestStreak: profile.best_streak ?? 0,
  createdAt: profile.created_at ?? new Date().toISOString(),
  photoUri: profile.photo_url ?? undefined,
});

const getSupabaseCurrentUser = async (): Promise<User | null> => {
  if (!supabase) return null;

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session?.user) {
    return null;
  }

  const authUser = sessionData.session.user;
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id,email,username,current_streak,best_streak,created_at,photo_url')
    .eq('id', authUser.id)
    .single();

  if (error || !profile) {
    return mergeLocalProfile({
      id: authUser.id,
      email: authUser.email ?? '',
      username: authUser.user_metadata?.username ?? authUser.email?.split('@')[0] ?? 'user',
      currentStreak: 0,
      bestStreak: 0,
      createdAt: authUser.created_at ?? new Date().toISOString(),
    });
  }

  return mergeLocalProfile(mapSupabaseProfileToUser(profile));
};

export const AuthService = {
  async getCurrentUser(): Promise<User | null> {
    if (isSupabaseConfigured) {
      return getSupabaseCurrentUser();
    }

    try {
      const data = await AsyncStorage.getItem(USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error('Error getting current user:', error);
      return null;
    }
  },

  async setCurrentUser(user: User): Promise<{ cloudSynced: boolean }> {
    let profile = user;
    if (user.photoUri) {
      const persistedPhoto = await persistProfilePhoto(user.photoUri, user.id);
      profile = { ...user, photoUri: persistedPhoto };
    }

    try {
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(profile));
    } catch (error) {
      logger.error('Error setting current user:', error);
      throw error;
    }

    if (!isSupabaseConfigured || !supabase) {
      return { cloudSynced: true };
    }

    const { error } = await supabase.from('profiles').upsert(
      {
        id: profile.id,
        email: profile.email,
        username: profile.username,
        photo_url: profile.photoUri ?? null,
        current_streak: profile.currentStreak,
        best_streak: profile.bestStreak,
      },
      { onConflict: 'id' }
    );

    if (error) {
      if (error.code === 'PGRST205') {
        logger.warn('profiles table not found — saved locally only');
        return { cloudSynced: false };
      }
      throw error;
    }

    return { cloudSynced: true };
  },

  async signUp(email: string, username: string, password: string): Promise<SignUpResult> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username },
        },
      });

      if (error) throw error;
      if (!data.user) throw new Error('Failed to create account');

      const user: User = {
        id: data.user.id,
        email: data.user.email ?? email,
        username,
        currentStreak: 0,
        bestStreak: 0,
        createdAt: data.user.created_at ?? new Date().toISOString(),
      };

      const needsEmailConfirmation = !data.session;

      if (data.session) {
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
      }

      return { user, needsEmailConfirmation };
    }

    if (!isLocalAuthFallbackEnabled) {
      throw new Error('Authentication is not configured');
    }

    const user: User = {
      id: Date.now().toString(),
      email,
      username,
      currentStreak: 0,
      bestStreak: 0,
      createdAt: new Date().toISOString(),
    };

    await this.setCurrentUser(user);

    const savedUser = await this.getCurrentUser();
    if (!savedUser || savedUser.email !== email) {
      throw new Error('Failed to save user account');
    }

    return { user: savedUser, needsEmailConfirmation: false };
  },

  async signIn(email: string, password: string): Promise<User | null> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const user = await getSupabaseCurrentUser();
      if (user) {
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
      }
      return user;
    }

    if (!isLocalAuthFallbackEnabled) {
      throw new Error('Authentication is not configured');
    }

    const user = await this.getCurrentUser();
    if (user && user.email === email) {
      return user;
    }
    return null;
  },

  async signOut(): Promise<void> {
    try {
      if (isSupabaseConfigured && supabase) {
        await supabase.auth.signOut();
      }
      await AsyncStorage.removeItem(USER_KEY);
    } catch (error) {
      logger.error('Error signing out:', error);
      throw error;
    }
  },

  async signInWithGoogle(email: string, name: string): Promise<User> {
    if (!isLocalAuthFallbackEnabled) {
      throw new Error('Google sign-in is not configured');
    }

    const existingUser = await this.getCurrentUser();
    
    if (existingUser && existingUser.email === email) {
      return existingUser;
    }
    
    const username = name.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '') || email.split('@')[0];
    
    const user: User = {
      id: Date.now().toString(),
      email,
      username,
      currentStreak: 0,
      bestStreak: 0,
      createdAt: new Date().toISOString(),
    };

    await this.setCurrentUser(user);
    return user;
  },

  async signInWithGoogleOAuth(): Promise<User> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Google sign-in requires Supabase configuration');
    }

    const redirectTo = makeRedirectUri();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error) throw error;
    if (!data.url) throw new Error('Failed to start Google sign-in');

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') {
      throw new Error('Google sign-in was cancelled');
    }

    const { params, errorCode } = QueryParams.getQueryParams(result.url);
    if (errorCode) throw new Error(errorCode);

    const accessToken = params.access_token;
    const refreshToken = params.refresh_token;
    if (!accessToken || !refreshToken) {
      throw new Error('Failed to complete Google sign-in');
    }

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (sessionError) throw sessionError;

    const user = await getSupabaseCurrentUser();
    if (!user) throw new Error('Failed to load user profile after Google sign-in');

    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  },

  async updateUserStreak(currentStreak: number, bestStreak: number): Promise<void> {
    const user = await this.getCurrentUser();
    if (user) {
      user.currentStreak = currentStreak;
      user.bestStreak = Math.max(user.bestStreak, bestStreak);
      await this.setCurrentUser(user);
    }
  },
};

export const FriendsService = {
  async getLocalFriends(): Promise<Friend[]> {
    try {
      const data = await AsyncStorage.getItem(FRIENDS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      logger.error('Error getting friends:', error);
      return [];
    }
  },

  mapCloudFriend(profile: CloudFriendProfile): Friend {
    return {
      id: profile.id,
      username: profile.username ?? 'user',
      email: '',
      currentStreak: profile.current_streak ?? 0,
      bestStreak: profile.best_streak ?? 0,
      photoUri: profile.photo_url ?? undefined,
    };
  },

  async cacheFriends(friends: Friend[]): Promise<void> {
    await AsyncStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
  },

  async getFriends(): Promise<Friend[]> {
    const localFriends = await this.getLocalFriends();

    if (!isSupabaseConfigured || !supabase) {
      return localFriends;
    }

    const cloudProfiles = await fetchCloudFriends();
    if (cloudProfiles === null) {
      return localFriends;
    }

    const cloudIds = new Set(cloudProfiles.map(profile => profile.id));
    const toMigrate = localFriends.filter(friend => !cloudIds.has(friend.id));
    for (const friend of toMigrate) {
      await addCloudFriend(friend.id);
    }

    const profiles =
      toMigrate.length > 0 ? ((await fetchCloudFriends()) ?? cloudProfiles) : cloudProfiles;
    const friends = profiles.map(profile => this.mapCloudFriend(profile));
    await this.cacheFriends(friends);
    return friends;
  },

  async addFriend(friend: Friend): Promise<void> {
    try {
      const added = await addCloudFriend(friend.id);
      if (!added) {
        throw new Error('Failed to sync friend to cloud');
      }

      const friends = await this.getLocalFriends();
      if (!friends.find(f => f.id === friend.id)) {
        friends.push(friend);
        await this.cacheFriends(friends);
      }
    } catch (error) {
      logger.error('Error adding friend:', error);
      throw error;
    }
  },

  async removeFriend(friendId: string): Promise<void> {
    try {
      const removed = await removeCloudFriend(friendId);
      if (!removed) {
        throw new Error('Failed to remove friend from cloud');
      }

      const friends = await this.getLocalFriends();
      await this.cacheFriends(friends.filter(f => f.id !== friendId));
    } catch (error) {
      logger.error('Error removing friend:', error);
      throw error;
    }
  },

  async searchUsers(query: string): Promise<Friend[]> {
    if (!isSupabaseConfigured || !supabase || query.trim().length < 3) {
      return [];
    }

    const { data, error } = await supabase.rpc('search_profiles', {
      search_query: query.trim(),
    });

    if (error || !data) {
      logger.warn('Error searching users:', error?.message);
      return [];
    }

    return data.map((profile: CloudFriendProfile) => this.mapCloudFriend(profile));
  },
};
