import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';

interface StreakDisplayProps {
  currentStreak: number;
  bestStreak: number;
}

export const StreakDisplay: React.FC<StreakDisplayProps> = ({ currentStreak, bestStreak }) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={colorScheme === 'dark' 
          ? ['#FF6B35', '#F7931E'] 
          : ['#FF8C42', '#FFB347']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        <View style={styles.content}>
          <View style={styles.streakRow}>
            <Text style={styles.currentStreak}>{currentStreak}</Text>
            <Ionicons name="flame" size={32} color="#FFFFFF" style={styles.flameIcon} />
          </View>
          <Text style={styles.label}>Day Streak</Text>
        </View>
        <View style={styles.bestStreakContainer}>
          <Text style={styles.bestStreakLabel}>Best: {bestStreak}</Text>
        </View>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 20,
    overflow: 'hidden',
    marginVertical: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  gradient: {
    padding: 20,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flameIcon: {
    marginLeft: 8,
  },
  currentStreak: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  label: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.9,
    marginTop: 4,
  },
  bestStreakContainer: {
    marginTop: 12,
    alignItems: 'center',
  },
  bestStreakLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.8,
  },
});
