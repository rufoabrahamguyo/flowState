import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { dayNumberFor, fetchMySquads, SquadSummary } from '@/utils/squads';
import { formatRelative } from '@/utils/time';

export default function SquadsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const isDark = scheme === 'dark';

  const [squads, setSquads] = useState<SquadSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setSquads(await fetchMySquads());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const pendingToday = squads.filter(s => !s.iCheckedInToday && dayNumberFor(s.startsOn) >= 1);
  const card = isDark ? Brand.darkElevated : '#FFFFFF';
  const muted = colors.icon;

  const openCamera = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({ pathname: '/checkin', params: pendingToday[0] ? { squadId: pendingToday[0].id } : {} });
  };

  const renderSquad = ({ item }: { item: SquadSummary }) => {
    const day = dayNumberFor(item.startsOn);
    const started = day >= 1;
    const progress = item.memberCount ? item.checkedInTodayCount / item.memberCount : 0;
    const preview =
      item.lastPostKind === 'checkin'
        ? `📸 ${item.lastPostUsername} checked in`
        : item.lastPostBody
          ? `${item.lastPostUsername}: ${item.lastPostBody}`
          : item.goal || 'Say hi to your squad 👋';

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => router.push({ pathname: '/squad/[id]', params: { id: item.id } })}
        style={[styles.card, { backgroundColor: card }]}
        accessibilityLabel={`Open ${item.name}`}
      >
        <View style={[styles.emojiWrap, { borderColor: item.iCheckedInToday ? Brand.cyan : Brand.purple }]}>
          <Text style={styles.emoji}>{item.emoji}</Text>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.lastPostAt && (
              <Text style={[styles.time, { color: muted }]}>{formatRelative(item.lastPostAt)}</Text>
            )}
          </View>
          <Text style={[styles.preview, { color: muted }]} numberOfLines={1}>
            {preview}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.pill, { backgroundColor: Brand.primary + '1A' }]}>
              <Text style={[styles.pillText, { color: Brand.primary }]}>
                {started ? `Day ${day}` : `Starts in ${1 - day}d`}
              </Text>
            </View>
            {item.myStreak > 0 && (
              <View style={[styles.pill, { backgroundColor: '#FF6B3520' }]}>
                <Text style={[styles.pillText, { color: '#FF6B35' }]}>🔥 {item.myStreak}</Text>
              </View>
            )}
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
            <Text style={[styles.progressText, { color: muted }]}>
              {item.checkedInTodayCount}/{item.memberCount}
            </Text>
            {item.unreadCount > 0 && (
              <View style={styles.unread}>
                <Text style={styles.unreadText}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Squads</Text>
          <Text style={[styles.subtitle, { color: muted }]}>Lock in together. Post proof daily.</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/squad/join')}
          style={[styles.iconBtn, { backgroundColor: card, marginLeft: 'auto' }]}
          accessibilityLabel="Join a squad with a code"
        >
          <Ionicons name="enter-outline" size={22} color={colors.tint} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => router.push('/squad/new')}
          style={[styles.iconBtn, { backgroundColor: Brand.primary }]}
          accessibilityLabel="Create a squad"
        >
          <Ionicons name="add" size={26} color="#fff" />
        </TouchableOpacity>
      </View>

      {squads.length > 0 && (
        <TouchableOpacity activeOpacity={0.9} onPress={openCamera}>
          <LinearGradient colors={Brand.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cta}>
            <Ionicons name="camera" size={28} color="#fff" />
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaTitle}>
                {pendingToday.length ? "Post today's proof" : 'All checked in today ✅'}
              </Text>
              <Text style={styles.ctaSub}>
                {pendingToday.length
                  ? `${pendingToday.length} squad${pendingToday.length > 1 ? 's' : ''} waiting on you`
                  : 'Snap another moment anyway'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#fff" />
          </LinearGradient>
        </TouchableOpacity>
      )}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 60 }} color={colors.tint} />
      ) : (
        <FlatList
          data={squads}
          keyExtractor={s => s.id}
          renderItem={renderSquad}
          contentContainerStyle={{ paddingBottom: 130, gap: 12 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.tint}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>🔒</Text>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {error ? "Couldn't load squads" : 'Lock in for 2027'}
              </Text>
              <Text style={[styles.emptyText, { color: muted }]}>
                {error ??
                  'Start a squad with your partner, your friends, or just yourself. Everyone posts a photo as proof every day.'}
              </Text>
              {!error && (
                <>
                  <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/squad/new')}>
                    <Text style={styles.primaryBtnText}>Create a squad</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => router.push('/squad/join')}>
                    <Text style={[styles.link, { color: colors.tint }]}>I have an invite code</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  title: { fontSize: 30, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 22,
    marginBottom: 16,
  },
  ctaTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  ctaSub: { color: '#ffffffd0', fontSize: 13, marginTop: 2 },
  card: { flexDirection: 'row', padding: 14, borderRadius: 20, gap: 12, alignItems: 'center' },
  emojiWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 26 },
  cardBody: { flex: 1, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  time: { fontSize: 12 },
  preview: { fontSize: 13 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  pillText: { fontSize: 11, fontWeight: '700' },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#94A3B833', overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: Brand.cyan, borderRadius: 3 },
  progressText: { fontSize: 11, fontWeight: '600' },
  unread: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  empty: { alignItems: 'center', marginTop: 50, paddingHorizontal: 24 },
  emptyEmoji: { fontSize: 56, marginBottom: 12 },
  emptyTitle: { fontSize: 22, fontWeight: '800', marginBottom: 8 },
  emptyText: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  primaryBtn: {
    backgroundColor: Brand.primary,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 16,
    marginBottom: 14,
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  link: { fontWeight: '700', fontSize: 14 },
});
