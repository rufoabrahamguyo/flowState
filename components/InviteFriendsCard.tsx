import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Brand, Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface InviteFriendsCardProps {
  onShare: () => void;
}

export function InviteFriendsCard({ onShare }: InviteFriendsCardProps) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colorScheme === 'dark' ? Brand.primary + '18' : '#F0F4FF' },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: colors.surface }]}>
        <Ionicons name="people" size={28} color={Brand.primary} />
      </View>

      <Text style={[styles.title, { color: colors.text }]}>Climb Higher Together</Text>
      <Text style={[styles.body, { color: colors.icon }]}>
        Users who invite friends are 40% more likely to maintain their 30-day streak.
      </Text>

      <TouchableOpacity
        style={[styles.button, { backgroundColor: Brand.primary }]}
        onPress={onShare}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Share invite link"
      >
        <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
        <Text style={styles.buttonText}>Share Invite Link</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    marginTop: 8,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    borderRadius: 999,
    paddingVertical: 16,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
