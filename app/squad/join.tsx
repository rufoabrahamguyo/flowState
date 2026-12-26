import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { isSquadFreeLimitError, joinSquad } from '@/utils/squads';

export default function JoinSquadScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ code?: string }>();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const card = scheme === 'dark' ? Brand.darkElevated : '#FFFFFF';

  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const [joining, setJoining] = useState(false);

  const join = async (value = code) => {
    const clean = value.trim().toUpperCase();
    if (clean.length < 6) return;
    setJoining(true);
    try {
      const id = await joinSquad(clean);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace({ pathname: '/squad/[id]', params: { id } });
    } catch (e: any) {
      Alert.alert(isSquadFreeLimitError(e) ? 'Squad is full' : 'Could not join', e.message);
    } finally {
      setJoining(false);
    }
  };

  // Opened from an invite link: join straight away.
  useEffect(() => {
    if (params.code && params.code.length >= 6) join(params.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top + 8 }]}>
      <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Close" style={styles.close}>
        <Ionicons name="close" size={28} color={colors.text} />
      </TouchableOpacity>

      <Text style={styles.emoji}>🔑</Text>
      <Text style={[styles.title, { color: colors.text }]}>Join a squad</Text>
      <Text style={[styles.subtitle, { color: colors.icon }]}>
        Enter the 6-character code your friend shared.
      </Text>

      <TextInput
        value={code}
        onChangeText={t => setCode(t.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
        placeholder="A1B2C3"
        placeholderTextColor={colors.icon}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        autoFocus={!params.code}
        onSubmitEditing={() => join()}
        style={[styles.input, { backgroundColor: card, color: colors.text }]}
      />

      <TouchableOpacity
        style={[styles.primaryBtn, { opacity: code.length === 6 ? 1 : 0.5 }]}
        onPress={() => join()}
        disabled={joining || code.length !== 6}
      >
        {joining ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Join</Text>}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24 },
  close: { alignSelf: 'flex-start', marginBottom: 40 },
  emoji: { fontSize: 56, textAlign: 'center' },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center', marginTop: 12 },
  subtitle: { fontSize: 14, textAlign: 'center', marginTop: 6, marginBottom: 28 },
  input: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 10,
    textAlign: 'center',
    borderRadius: 18,
    paddingVertical: 18,
    marginBottom: 20,
  },
  primaryBtn: { backgroundColor: Brand.primary, borderRadius: 18, paddingVertical: 16, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 17 },
});
