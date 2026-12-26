import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Brand, Colors } from '@/constants/theme';
import { AccountabilityPair } from '@/utils/accountability';
import { UserAvatar } from './UserAvatar';

interface AccountabilitySectionProps {
  pairs: AccountabilityPair[];
  pendingInvites: AccountabilityPair[];
  colors: (typeof Colors)['light'];
  onAccept: (pairId: string) => void;
  onDecline: (pairId: string) => void;
  onRemove: (pairId: string) => void;
  onUpgrade: () => void;
  isPro: boolean;
}

export function AccountabilitySection({
  pairs,
  pendingInvites,
  colors,
  onAccept,
  onDecline,
  onRemove,
  onUpgrade,
  isPro,
}: AccountabilitySectionProps) {
  if (!isPro && pairs.length === 0 && pendingInvites.length === 0) {
    return (
      <View style={[styles.container, { borderColor: colors.icon + '20' }]}>
        <View style={styles.header}>
          <Ionicons name="people" size={20} color={Brand.purple} />
          <Text style={[styles.title, { color: colors.text }]}>Accountability Partner</Text>
        </View>
        <Text style={[styles.desc, { color: colors.icon }]}>
          Share a habit with a friend and see each other&apos;s daily status.
        </Text>
        <TouchableOpacity style={styles.upgradeBtn} onPress={onUpgrade}>
          <Text style={styles.upgradeText}>Unlock with Pro</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { borderColor: colors.icon + '20' }]}>
      <View style={styles.header}>
        <Ionicons name="people" size={20} color={Brand.purple} />
        <Text style={[styles.title, { color: colors.text }]}>Accountability</Text>
      </View>

      {pendingInvites.map(invite => (
        <View key={invite.id} style={[styles.card, { backgroundColor: Brand.purple + '10' }]}>
          <Text style={[styles.inviteText, { color: colors.text }]}>
            {invite.partnerUsername} invited you to track &quot;{invite.taskName}&quot;
          </Text>
          <View style={styles.inviteActions}>
            <TouchableOpacity
              style={[styles.acceptBtn, { backgroundColor: Brand.primary }]}
              onPress={() => onAccept(invite.id)}
            >
              <Text style={styles.acceptText}>Accept</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.declineBtn} onPress={() => onDecline(invite.id)}>
              <Text style={[styles.declineText, { color: colors.icon }]}>Decline</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {pairs.map(pair => {
        const partnerDone = pair.isOwner ? pair.partnerCompletedToday : pair.ownerCompletedToday;
        const youDone = pair.isOwner ? pair.ownerCompletedToday : pair.partnerCompletedToday;

        return (
          <View key={pair.id} style={[styles.card, { borderColor: colors.icon + '15' }]}>
            <View style={styles.pairRow}>
              <UserAvatar
                uri={pair.partnerPhotoUrl}
                name={pair.partnerUsername}
                size={40}
                borderColor={Brand.purple}
                textColor={Brand.purple}
              />
              <View style={styles.pairCopy}>
                <Text style={[styles.habitName, { color: colors.text }]}>{pair.taskName}</Text>
                <Text style={[styles.partnerName, { color: colors.icon }]}>
                  with {pair.partnerUsername}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() =>
                  Alert.alert('Remove partner?', 'This will stop sharing this habit.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => onRemove(pair.id) },
                  ])
                }
              >
                <Ionicons name="close-circle-outline" size={22} color={colors.icon} />
              </TouchableOpacity>
            </View>
            <View style={styles.statusRow}>
              <StatusPill label="You" done={youDone} colors={colors} />
              <StatusPill label={pair.partnerUsername} done={partnerDone} colors={colors} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function StatusPill({
  label,
  done,
  colors,
}: {
  label: string;
  done: boolean;
  colors: (typeof Colors)['light'];
}) {
  return (
    <View
      style={[
        styles.statusPill,
        { backgroundColor: done ? Brand.cyan + '20' : colors.icon + '10' },
      ]}
    >
      <Ionicons
        name={done ? 'checkmark-circle' : 'ellipse-outline'}
        size={16}
        color={done ? Brand.cyan : colors.icon}
      />
      <Text style={[styles.statusLabel, { color: done ? Brand.cyan : colors.icon }]}>
        {label}: {done ? 'Done' : 'Pending'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: { fontSize: 18, fontWeight: '700' },
  desc: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  upgradeBtn: {
    backgroundColor: Brand.purple,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  upgradeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  card: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  inviteText: { fontSize: 14, marginBottom: 10 },
  inviteActions: { flexDirection: 'row', gap: 12 },
  acceptBtn: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  acceptText: { color: '#FFFFFF', fontWeight: '700' },
  declineBtn: { paddingVertical: 8 },
  declineText: { fontWeight: '600' },
  pairRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pairCopy: { flex: 1 },
  habitName: { fontSize: 15, fontWeight: '700' },
  partnerName: { fontSize: 13, marginTop: 2 },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statusPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 10,
  },
  statusLabel: { fontSize: 12, fontWeight: '600' },
});
