import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { Brand, Colors } from '@/constants/theme';
import { createSquad, LAUNCH_DATE, SquadKind, todayISO } from '@/utils/squads';

const EMOJIS = ['🔥', '💪', '🏃', '📚', '🧘', '💧', '🥗', '💰', '🎯', '✍️', '🎸', '❤️', '🌅', '🚭', '🧠', '🏋️'];

const KINDS: { kind: SquadKind; label: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: 'solo', label: 'Solo', desc: 'Just me, my proof diary', icon: 'person' },
  { kind: 'duo', label: 'Duo', desc: 'Me + my partner or bestie', icon: 'heart' },
  { kind: 'group', label: 'Squad', desc: 'You + 3 friends free', icon: 'people' },
];

export default function NewSquadScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const card = scheme === 'dark' ? Brand.darkElevated : '#FFFFFF';

  const today = todayISO();
  const launchInFuture = LAUNCH_DATE > today;

  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [emoji, setEmoji] = useState('🔥');
  const [kind, setKind] = useState<SquadKind>('group');
  const [startsOn, setStartsOn] = useState(launchInFuture ? LAUNCH_DATE : today);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      Alert.alert('Name your squad', 'Something like "Gym Rats 2027" or "Us vs. 2027".');
      return;
    }
    setSaving(true);
    try {
      const id = await createSquad({ name: name.trim(), goal: goal.trim(), emoji, kind, startsOn });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace({ pathname: '/squad/[id]', params: { id, justCreated: kind === 'solo' ? '' : '1' } });
    } catch (e: any) {
      Alert.alert('Could not create squad', e.message);
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [styles.input, { backgroundColor: card, color: colors.text }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingBottom: keyboardHeight }}>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Close">
          <Ionicons name="close" size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: colors.text }]}>New squad</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: colors.icon }]}>WHO&apos;S LOCKING IN?</Text>
        <View style={styles.kindRow}>
          {KINDS.map(k => {
            const active = k.kind === kind;
            return (
              <TouchableOpacity
                key={k.kind}
                onPress={() => setKind(k.kind)}
                style={[
                  styles.kindCard,
                  { backgroundColor: card, borderColor: active ? Brand.primary : 'transparent' },
                ]}
              >
                <Ionicons name={k.icon} size={22} color={active ? Brand.primary : colors.icon} />
                <Text style={[styles.kindLabel, { color: colors.text }]}>{k.label}</Text>
                <Text style={[styles.kindDesc, { color: colors.icon }]}>{k.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.icon }]}>NAME</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Gym Rats 2027"
          placeholderTextColor={colors.icon}
          style={inputStyle}
          maxLength={40}
        />

        <Text style={[styles.label, { color: colors.icon }]}>THE GOAL</Text>
        <TextInput
          value={goal}
          onChangeText={setGoal}
          placeholder="Hit the gym every day in 2027"
          placeholderTextColor={colors.icon}
          style={[inputStyle, { minHeight: 70 }]}
          multiline
          maxLength={140}
        />

        <Text style={[styles.label, { color: colors.icon }]}>VIBE</Text>
        <View style={styles.emojiGrid}>
          {EMOJIS.map(e => (
            <TouchableOpacity
              key={e}
              onPress={() => setEmoji(e)}
              style={[
                styles.emojiCell,
                { backgroundColor: card, borderColor: e === emoji ? Brand.primary : 'transparent' },
              ]}
            >
              <Text style={{ fontSize: 24 }}>{e}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.icon }]}>DAY 1</Text>
        <View style={styles.kindRow}>
          {launchInFuture && (
            <TouchableOpacity
              onPress={() => setStartsOn(LAUNCH_DATE)}
              style={[
                styles.dateCard,
                { backgroundColor: card, borderColor: startsOn === LAUNCH_DATE ? Brand.primary : 'transparent' },
              ]}
            >
              <Text style={[styles.kindLabel, { color: colors.text }]}>🎆 Jan 1, 2027</Text>
              <Text style={[styles.kindDesc, { color: colors.icon }]}>New year, new me</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setStartsOn(today)}
            style={[
              styles.dateCard,
              { backgroundColor: card, borderColor: startsOn === today ? Brand.primary : 'transparent' },
            ]}
          >
            <Text style={[styles.kindLabel, { color: colors.text }]}>⚡ Today</Text>
            <Text style={[styles.kindDesc, { color: colors.icon }]}>Why wait?</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: keyboardHeight ? 12 : insets.bottom + 16 }]}>
        <TouchableOpacity style={styles.primaryBtn} onPress={submit} disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {kind === 'solo' ? 'Start locking in' : 'Create & invite'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  topTitle: { fontSize: 18, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, marginTop: 20, marginBottom: 8 },
  kindRow: { flexDirection: 'row', gap: 10 },
  kindCard: { flex: 1, padding: 12, borderRadius: 16, borderWidth: 2, gap: 4 },
  dateCard: { flex: 1, padding: 14, borderRadius: 16, borderWidth: 2, gap: 4 },
  kindLabel: { fontSize: 15, fontWeight: '800' },
  kindDesc: { fontSize: 11 },
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emojiCell: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 16, paddingTop: 8 },
  primaryBtn: {
    backgroundColor: Brand.primary,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 17 },
});
