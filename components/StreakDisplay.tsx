import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Brand } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';

interface StreakDisplayProps {
  currentStreak: number;
  bestStreak: number;
}

export const StreakDisplay: React.FC<StreakDisplayProps> = ({ currentStreak, bestStreak }) => {
  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[...Brand.gradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.gradient}
      >
        <View style={styles.leftSection}>
          <View style={styles.streakRow}>
            <Text style={styles.currentStreak}>{currentStreak}</Text>
            <Ionicons name="flame" size={26} color="#FFFFFF" style={styles.flameIcon} />
          </View>
          <Text style={styles.label}>Day Streak</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.rightSection}>
          <Text style={styles.bestValue}>{bestStreak}</Text>
          <Text style={styles.bestLabel}>Best Ever</Text>
        </View>
      </LinearGradient>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 20,
    overflow: 'hidden',
    marginVertical: 12,
    elevation: 8,
    shadowColor: Brand.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
  },
  gradient: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  leftSection: {
    flex: 1,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flameIcon: {
    marginLeft: 6,
  },
  currentStreak: {
    fontSize: 42,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 46,
  },
  label: {
    fontSize: 13,
    color: '#FFFFFF',
    opacity: 0.85,
    marginTop: 2,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  divider: {
    width: 1,
    height: 48,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginHorizontal: 20,
  },
  rightSection: {
    alignItems: 'center',
    minWidth: 64,
  },
  bestValue: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bestLabel: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.8,
    marginTop: 2,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
