import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from './logger';

const USER_KEY = '@flowstate:user';
const FRIENDS_KEY = '@flowstate:friends';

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
}

export const AuthService = {
  async getCurrentUser(): Promise<User | null> {
    try {
      const data = await AsyncStorage.getItem(USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error('Error getting current user:', error);
      return null;
    }
  },

  async setCurrentUser(user: User): Promise<void> {
    try {
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (error) {
      logger.error('Error setting current user:', error);
      throw error;
    }
  },

  async signUp(email: string, username: string, password: string): Promise<User> {
    // In a real app, this would call your backend API
    // For now, we'll create a mock user
    const user: User = {
      id: Date.now().toString(),
      email,
      username,
      currentStreak: 0,
      bestStreak: 0,
      createdAt: new Date().toISOString(),
    };

    // Save user to AsyncStorage - this persists the authentication state
    await this.setCurrentUser(user);
    
    // Verify the user was saved correctly
    const savedUser = await this.getCurrentUser();
    if (!savedUser || savedUser.email !== email) {
      throw new Error('Failed to save user account');
    }
    
    return user;
  },

  async signIn(email: string, password: string): Promise<User | null> {
    // In a real app, this would call your backend API
    // For now, we'll check if user exists locally
    const user = await this.getCurrentUser();
    logger.log('Sign in - checking user:', user);
    if (user && user.email === email) {
      // User exists and email matches, return the user
      logger.log('Sign in - user found and matched');
      return user;
    }
    logger.log('Sign in - no matching user found');
    return null;
  },

  async signOut(): Promise<void> {
    try {
      await AsyncStorage.removeItem(USER_KEY);
    } catch (error) {
      logger.error('Error signing out:', error);
      throw error;
    }
  },

  async signInWithGoogle(email: string, name: string): Promise<User> {
    // In a real app, this would call your backend API
    // For now, we'll create or retrieve a mock user based on Google credentials
    const existingUser = await this.getCurrentUser();
    
    if (existingUser && existingUser.email === email) {
      // User already exists, return existing user
      return existingUser;
    }
    
    // Create new user from Google credentials
    // Extract username from name or email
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
  async getFriends(): Promise<Friend[]> {
    try {
      const data = await AsyncStorage.getItem(FRIENDS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      logger.error('Error getting friends:', error);
      return [];
    }
  },

  async addFriend(friend: Friend): Promise<void> {
    try {
      const friends = await this.getFriends();
      // Check if friend already exists
      if (!friends.find(f => f.id === friend.id)) {
        friends.push(friend);
        await AsyncStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
      }
    } catch (error) {
      logger.error('Error adding friend:', error);
      throw error;
    }
  },

  async removeFriend(friendId: string): Promise<void> {
    try {
      const friends = await this.getFriends();
      const filtered = friends.filter(f => f.id !== friendId);
      await AsyncStorage.setItem(FRIENDS_KEY, JSON.stringify(filtered));
    } catch (error) {
      logger.error('Error removing friend:', error);
      throw error;
    }
  },

  async searchUsers(query: string): Promise<Friend[]> {
    // In a real app, this would call your backend API
    // For now, return mock users
    const mockUsers: Friend[] = [
      { id: '1', username: 'alice_flow', email: 'alice@example.com', currentStreak: 15, bestStreak: 30 },
      { id: '2', username: 'bob_habits', email: 'bob@example.com', currentStreak: 8, bestStreak: 25 },
      { id: '3', username: 'charlie_focus', email: 'charlie@example.com', currentStreak: 22, bestStreak: 45 },
      { id: '4', username: 'diana_streak', email: 'diana@example.com', currentStreak: 5, bestStreak: 12 },
      { id: '5', username: 'eve_master', email: 'eve@example.com', currentStreak: 30, bestStreak: 60 },
    ];

    return mockUsers.filter(user => 
      user.username.toLowerCase().includes(query.toLowerCase()) ||
      user.email.toLowerCase().includes(query.toLowerCase())
    );
  },
};
