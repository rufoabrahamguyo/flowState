import { Tabs } from 'expo-router';
import React from 'react';
import { Ionicons } from '@expo/vector-icons';

import { HapticTab } from '@/components/haptic-tab';
import { Brand, Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isDark = colorScheme === 'dark';

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          position: 'absolute',
          bottom: 20,
          left: 16,
          right: 16,
          backgroundColor: isDark ? Brand.darkElevated : '#FFFFFF',
          borderRadius: 28,
          height: 64,
          borderTopWidth: 0,
          paddingBottom: 0,
          elevation: 24,
          shadowColor: Brand.primary,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: isDark ? 0.35 : 0.18,
          shadowRadius: 20,
        },
        tabBarItemStyle: {
          paddingVertical: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: -2,
        },
      }}>
      <Tabs.Screen
        name="squads"
        options={{
          title: 'Squads',
          tabBarAccessibilityLabel: 'Squads tab',
          tabBarIcon: ({ color, size }) => <Ionicons name="lock-closed" size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="habits"
        options={{
          title: 'Habits',
          tabBarAccessibilityLabel: 'Habits tab',
          tabBarIcon: ({ color, size }) => <Ionicons name="flame" size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="todos"
        options={{
          title: 'To-Do',
          tabBarAccessibilityLabel: 'To-Do tab',
          tabBarIcon: ({ color, size }) => <Ionicons name="checkmark-circle" size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="podium"
        options={{
          href: null, // Squads replaces the leaderboard as the social hub
          title: 'Leaderboard',
          tabBarAccessibilityLabel: 'Leaderboard tab',
          tabBarIcon: ({ color, size }) => <Ionicons name="trophy" size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: 'Friends',
          tabBarAccessibilityLabel: 'Friends tab',
          tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarAccessibilityLabel: 'Stats tab',
          tabBarIcon: ({ color, size }) => <Ionicons name="bar-chart" size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          href: null, // Redirects to Squads
        }}
      />
      <Tabs.Screen
        name="home"
        options={{
          href: null, // Old home dashboard, kept but hidden
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          href: null, // Hide settings tab - accessed via navigation from Stats screen
        }}
      />
    </Tabs>
  );
}
