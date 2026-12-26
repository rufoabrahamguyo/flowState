import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Alert,
  Share,
  ActivityIndicator,
  Modal,
  Pressable,
  Dimensions,
  ScrollView,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { Brand, Colors } from '@/constants/theme';
import { UserAvatar } from '@/components/UserAvatar';
import { formatClock } from '@/utils/time';
import {
  dayNumberFor,
  deletePost,
  fetchMembers,
  fetchPost,
  fetchPosts,
  fetchReactions,
  fetchSquad,
  getMyUserId,
  inviteMessage,
  leaveSquad,
  markSquadRead,
  Reaction,
  REACTION_EMOJIS,
  sendText,
  SquadMember,
  SquadPost,
  SquadSummary,
  subscribeToSquad,
  toggleReaction,
  isAtFreeLimit,
} from '@/utils/squads';

const { width: SCREEN_W } = Dimensions.get('window');
const PHOTO_W = Math.min(SCREEN_W - 32, 420);

function dateLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function SquadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  const isDark = scheme === 'dark';
  const card = isDark ? Brand.darkElevated : '#FFFFFF';

  const [me, setMe] = useState<string | null>(null);
  const [squad, setSquad] = useState<SquadSummary | null>(null);
  const [members, setMembers] = useState<SquadMember[]>([]);
  const [posts, setPosts] = useState<SquadPost[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [viewer, setViewer] = useState<SquadPost | null>(null);
  const postsRef = useRef<SquadPost[]>([]);
  postsRef.current = posts;

  const memberMap = useMemo(() => new Map(members.map(m => [m.userId, m])), [members]);

  const loadReactions = useCallback(async (list: SquadPost[] = postsRef.current) => {
    const ids = list.filter(p => p.kind === 'checkin').map(p => p.id);
    setReactions(await fetchReactions(ids));
  }, []);

  const loadMeta = useCallback(async () => {
    const [s, m] = await Promise.all([fetchSquad(id), fetchMembers(id)]);
    setSquad(s);
    setMembers(m);
  }, [id]);

  const loadAll = useCallback(async () => {
    try {
      const [uid, list] = await Promise.all([getMyUserId(), fetchPosts(id), loadMeta()]);
      setMe(uid);
      setPosts(list);
      setHasMore(list.length >= 40);
      loadReactions(list);
    } catch (e: any) {
      Alert.alert('Could not load squad', e.message);
    } finally {
      setLoading(false);
    }
  }, [id, loadMeta, loadReactions]);

  // Refresh whenever the screen regains focus (e.g. returning from the camera).
  useFocusEffect(
    useCallback(() => {
      loadAll();
      markSquadRead(id);
    }, [loadAll, id])
  );

  useEffect(() => {
    const unsubscribe = subscribeToSquad(id, {
      onPostInsert: post => {
        setPosts(prev => (prev.some(p => p.id === post.id) ? prev : [post, ...prev]));
        if (post.kind === 'checkin') loadMeta();
        markSquadRead(id);
      },
      onPostDelete: postId => setPosts(prev => prev.filter(p => p.id !== postId)),
      onReactionChange: () => loadReactions(),
      onMembersChange: () => loadMeta(),
    });
    return unsubscribe;
  }, [id, loadMeta, loadReactions]);

  const loadOlder = async () => {
    if (loadingMore || !hasMore || !posts.length) return;
    setLoadingMore(true);
    try {
      const older = await fetchPosts(id, posts[posts.length - 1].createdAt);
      setHasMore(older.length >= 40);
      const merged = [...posts, ...older.filter(o => !posts.some(p => p.id === o.id))];
      setPosts(merged);
      loadReactions(merged);
    } finally {
      setLoadingMore(false);
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setText('');
    try {
      const post = await sendText(id, body);
      setPosts(prev => (prev.some(p => p.id === post.id) ? prev : [post, ...prev]));
    } catch (e: any) {
      setText(body);
      Alert.alert('Not sent', e.message);
    } finally {
      setSending(false);
    }
  };

  const react = async (post: SquadPost, emoji: string) => {
    if (!me) return;
    Haptics.selectionAsync();
    const mine = reactions.some(r => r.postId === post.id && r.userId === me && r.emoji === emoji);
    setReactions(prev =>
      mine
        ? prev.filter(r => !(r.postId === post.id && r.userId === me && r.emoji === emoji))
        : [...prev, { postId: post.id, userId: me, emoji }]
    );
    try {
      await toggleReaction(post.id, emoji, mine);
    } catch {
      loadReactions();
    }
  };

  const onLongPress = (post: SquadPost) => {
    if (post.userId !== me) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(post.kind === 'checkin' ? 'Delete this check-in?' : 'Delete message?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePost(post);
            setPosts(prev => prev.filter(p => p.id !== post.id));
            if (post.kind === 'checkin') loadMeta();
          } catch (e: any) {
            Alert.alert('Could not delete', e.message);
          }
        },
      },
    ]);
  };

  const atFreeLimit = squad ? isAtFreeLimit(squad) : false;

  const shareInvite = async () => {
    if (!squad) return;
    if (atFreeLimit) {
      if (squad.isOwner) {
        Alert.alert(
          'Your squad is full',
          'Free squads hold you + 3 friends. Go Pro to lock in with up to 49 friends.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Go Pro', onPress: () => router.push('/paywall') },
          ]
        );
      } else {
        Alert.alert('Squad is full', 'Free squads hold 3 friends. The squad owner can upgrade to Pro to add more.');
      }
      return;
    }
    await Share.share({ message: inviteMessage(squad) });
  };

  const openMenu = () => {
    if (!squad) return;
    Alert.alert(squad.name, `Invite code: ${squad.inviteCode}`, [
      { text: 'Share invite', onPress: shareInvite },
      {
        text: 'Copy code',
        onPress: () => Clipboard.setStringAsync(squad.inviteCode),
      },
      {
        text: 'Leave squad',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Leave squad?', 'Your past check-ins stay in the chat.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Leave',
              style: 'destructive',
              onPress: async () => {
                try {
                  await leaveSquad(id);
                  router.back();
                } catch (e: any) {
                  Alert.alert('Could not leave', e.message);
                }
              },
            },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const day = squad ? dayNumberFor(squad.startsOn) : 0;
  const iCheckedIn = members.find(m => m.userId === me)?.checkedInToday ?? false;

  const renderPost = ({ item, index }: { item: SquadPost; index: number }) => {
    const older = posts[index + 1];
    const showDate = !older || new Date(older.createdAt).toDateString() !== new Date(item.createdAt).toDateString();
    const author = memberMap.get(item.userId);
    const authorName = author?.username ?? 'Former member';
    const mine = item.userId === me;
    const showName = !mine && (!older || older.userId !== item.userId || older.kind === 'checkin' || showDate);

    return (
      <View>
        {showDate && (
          <View style={styles.dateSepWrap}>
            <Text style={[styles.dateSep, { backgroundColor: card, color: colors.icon }]}>
              {dateLabel(item.createdAt)}
            </Text>
          </View>
        )}
        {item.kind === 'checkin' ? (
          <CheckinCard
            post={item}
            authorName={mine ? 'You' : authorName}
            authorPhoto={author?.photoUrl}
            reactions={reactions.filter(r => r.postId === item.id)}
            me={me}
            card={card}
            textColor={colors.text}
            muted={colors.icon}
            onReact={emoji => react(item, emoji)}
            onOpen={() => setViewer(item)}
            onLongPress={() => onLongPress(item)}
          />
        ) : (
          <Pressable
            onLongPress={() => onLongPress(item)}
            style={[styles.bubbleRow, { justifyContent: mine ? 'flex-end' : 'flex-start' }]}
          >
            <View
              style={[
                styles.bubble,
                mine
                  ? { backgroundColor: Brand.primary, borderBottomRightRadius: 6 }
                  : { backgroundColor: card, borderBottomLeftRadius: 6 },
              ]}
            >
              {showName && squad?.kind !== 'duo' && (
                <Text style={[styles.bubbleName, { color: Brand.purple }]}>{authorName}</Text>
              )}
              <Text style={[styles.bubbleText, { color: mine ? '#fff' : colors.text }]}>{item.body}</Text>
              <Text style={[styles.bubbleTime, { color: mine ? '#ffffffaa' : colors.icon }]}>
                {formatClock(item.createdAt)}
              </Text>
            </View>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 6, backgroundColor: colors.background }]}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back" style={styles.headerBtn}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerEmoji}>{squad?.emoji ?? '🔥'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {squad?.name ?? ''}
          </Text>
          <Text style={[styles.headerSub, { color: colors.icon }]} numberOfLines={1}>
            {squad
              ? `${day >= 1 ? `Day ${day}` : `Starts in ${1 - day} day${1 - day === 1 ? '' : 's'}`} · ${
                  squad.checkedInTodayCount
                }/${squad.memberCount} locked in today`
              : ''}
          </Text>
        </View>
        {squad?.kind !== 'solo' && (
          <TouchableOpacity onPress={shareInvite} style={styles.headerBtn} accessibilityLabel="Invite">
            <Ionicons name="person-add" size={22} color={colors.tint} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={openMenu} style={styles.headerBtn} accessibilityLabel="Squad options">
          <Ionicons name="ellipsis-vertical" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Members strip: ring = checked in today */}
      {members.length > 0 && squad?.kind !== 'solo' && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.membersStrip}
          style={{ flexGrow: 0 }}
        >
          {members.map(m => (
            <View key={m.userId} style={styles.memberItem}>
              <UserAvatar
                uri={m.photoUrl}
                name={m.username}
                size={46}
                borderWidth={3}
                borderColor={m.checkedInToday ? Brand.cyan : colors.icon + '55'}
              />
              {m.checkedInToday && (
                <View style={styles.memberCheck}>
                  <Ionicons name="checkmark" size={11} color="#fff" />
                </View>
              )}
              <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>
                {m.userId === me ? 'You' : m.username}
              </Text>
              <Text style={styles.memberStreak}>🔥 {m.streak}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {atFreeLimit && squad?.isOwner && (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push('/paywall')}
          style={[styles.limitBanner, { backgroundColor: card }]}
          accessibilityLabel="Upgrade to Pro to add more friends"
        >
          <Ionicons name="lock-closed" size={18} color={Brand.purple} />
          <Text style={[styles.limitText, { color: colors.text }]}>
            3/3 friends on Free. <Text style={{ color: Brand.purple, fontWeight: '800' }}>Go Pro</Text> to add more.
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.icon} />
        </TouchableOpacity>
      )}

      <View style={{ flex: 1, paddingBottom: keyboardHeight }}>
        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.tint} />
        ) : (
          <FlatList
            data={posts}
            inverted={posts.length > 0}
            keyExtractor={p => p.id}
            renderItem={renderPost}
            contentContainerStyle={styles.list}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.tint} /> : null}
            ListEmptyComponent={
              squad ? (
                <View style={[styles.emptyCard, { backgroundColor: card }]}>
                  <Text style={styles.emptyEmoji}>{squad.emoji}</Text>
                  <Text style={[styles.emptyTitle, { color: colors.text }]}>{squad.name}</Text>
                  {!!squad.goal && <Text style={[styles.emptyGoal, { color: colors.icon }]}>{squad.goal}</Text>}
                  {squad.kind !== 'solo' && (
                    <>
                      <Text style={[styles.emptyLabel, { color: colors.icon }]}>INVITE CODE</Text>
                      <TouchableOpacity onPress={() => Clipboard.setStringAsync(squad.inviteCode)}>
                        <Text style={[styles.code, { color: colors.text }]}>{squad.inviteCode}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.inviteBtn} onPress={shareInvite}>
                        <Ionicons name="share-social" size={18} color="#fff" />
                        <Text style={styles.inviteBtnText}>
                          Invite your {squad.kind === 'duo' ? 'partner' : 'squad'}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                  <Text style={[styles.emptyHint, { color: colors.icon }]}>
                    {day >= 1
                      ? 'Tap the camera to post your Day ' + day + ' proof.'
                      : `Day 1 is ${new Date(`${squad.startsOn}T00:00:00`).toDateString()}. Get your squad in here first.`}
                  </Text>
                </View>
              ) : null
            }
          />
        )}

        {/* Today's nudge */}
        {!loading && !iCheckedIn && day >= 1 && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => router.push({ pathname: '/checkin', params: { squadId: id } })}
            style={styles.nudgeWrap}
          >
            <LinearGradient colors={Brand.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.nudge}>
              <Ionicons name="camera" size={18} color="#fff" />
              <Text style={styles.nudgeText}>You haven&apos;t posted Day {day} proof yet</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Composer */}
        <View style={[styles.composer, { paddingBottom: keyboardHeight ? 8 : Math.max(insets.bottom, 10), backgroundColor: colors.background }]}>
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/checkin', params: { squadId: id } })}
            accessibilityLabel="Post a photo check-in"
          >
            <LinearGradient colors={Brand.gradientShort} style={styles.camBtn}>
              <Ionicons name="camera" size={22} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Message"
            placeholderTextColor={colors.icon}
            style={[styles.input, { backgroundColor: card, color: colors.text }]}
            multiline
            maxLength={1000}
          />
          <TouchableOpacity
            onPress={send}
            disabled={!text.trim() || sending}
            style={[styles.sendBtn, { backgroundColor: text.trim() ? Brand.primary : colors.icon + '44' }]}
            accessibilityLabel="Send message"
          >
            <Ionicons name="send" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Full-screen photo */}
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewer(null)}>
          {viewer?.imageUrl && (
            <Image source={{ uri: viewer.imageUrl }} style={styles.viewerImg} contentFit="contain" />
          )}
          {!!viewer?.body && <Text style={styles.viewerCaption}>{viewer.body}</Text>}
        </Pressable>
      </Modal>
    </View>
  );
}

function CheckinCard({
  post,
  authorName,
  authorPhoto,
  reactions,
  me,
  card,
  textColor,
  muted,
  onReact,
  onOpen,
  onLongPress,
}: {
  post: SquadPost;
  authorName: string;
  authorPhoto?: string;
  reactions: Reaction[];
  me: string | null;
  card: string;
  textColor: string;
  muted: string;
  onReact: (emoji: string) => void;
  onOpen: () => void;
  onLongPress: () => void;
}) {
  const [imgUrl, setImgUrl] = useState(post.imageUrl);
  useEffect(() => setImgUrl(post.imageUrl), [post.imageUrl]);

  // Realtime inserts can arrive before the signed URL is ready; retry once.
  useEffect(() => {
    if (imgUrl || !post.imagePath) return;
    const t = setTimeout(async () => {
      const fresh = await fetchPost(post.id);
      if (fresh?.imageUrl) setImgUrl(fresh.imageUrl);
    }, 800);
    return () => clearTimeout(t);
  }, [imgUrl, post.id, post.imagePath]);

  const counts = REACTION_EMOJIS.map(e => ({
    emoji: e,
    count: reactions.filter(r => r.emoji === e).length,
    mine: reactions.some(r => r.emoji === e && r.userId === me),
  }));

  return (
    <View style={[styles.checkin, { backgroundColor: card }]}>
      <Pressable onPress={onOpen} onLongPress={onLongPress}>
        <View style={styles.photoWrap}>
          {imgUrl ? (
            <Image source={{ uri: imgUrl }} style={styles.photo} contentFit="cover" transition={200} />
          ) : (
            <View style={[styles.photo, { alignItems: 'center', justifyContent: 'center' }]}>
              <ActivityIndicator color="#fff" />
            </View>
          )}
          <LinearGradient colors={['#00000099', 'transparent']} style={styles.photoTopShade} />
          <View style={styles.photoTop}>
            <UserAvatar uri={authorPhoto} name={authorName} size={30} borderWidth={2} borderColor="#fff" textColor="#fff" />
            <Text style={styles.photoAuthor}>{authorName}</Text>
            <View style={styles.dayPill}>
              <Text style={styles.dayPillText}>DAY {post.dayNumber ?? '?'}</Text>
            </View>
          </View>
          {!!post.body && (
            <View style={styles.captionWrap}>
              <Text style={styles.caption}>{post.body}</Text>
            </View>
          )}
        </View>
      </Pressable>
      <View style={styles.reactRow}>
        {counts.map(c => (
          <TouchableOpacity
            key={c.emoji}
            onPress={() => onReact(c.emoji)}
            style={[
              styles.reactChip,
              { backgroundColor: c.mine ? Brand.primary + '30' : 'transparent', borderColor: c.mine ? Brand.primary : muted + '40' },
            ]}
          >
            <Text style={styles.reactEmoji}>{c.emoji}</Text>
            {c.count > 0 && <Text style={[styles.reactCount, { color: textColor }]}>{c.count}</Text>}
          </TouchableOpacity>
        ))}
        <Text style={[styles.checkinTime, { color: muted }]}>{formatClock(post.createdAt)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8, gap: 6 },
  headerBtn: { padding: 6 },
  headerEmoji: { fontSize: 28 },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 1 },
  membersStrip: { paddingHorizontal: 14, paddingBottom: 10, gap: 14 },
  memberItem: { alignItems: 'center', width: 58 },
  memberCheck: {
    position: 'absolute',
    top: 32,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Brand.cyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  limitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  limitText: { flex: 1, fontSize: 13, fontWeight: '600' },
  memberStreak: { fontSize: 10, color: '#FF6B35', fontWeight: '700' },
  list: { paddingHorizontal: 12, paddingVertical: 12, gap: 6 },
  dateSepWrap: { alignItems: 'center', marginVertical: 10 },
  dateSep: { fontSize: 12, fontWeight: '700', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleName: { fontSize: 12, fontWeight: '800', marginBottom: 2 },
  bubbleText: { fontSize: 16, lineHeight: 21 },
  bubbleTime: { fontSize: 10, alignSelf: 'flex-end', marginTop: 2 },
  checkin: { alignSelf: 'center', width: PHOTO_W, borderRadius: 24, overflow: 'hidden', marginVertical: 6 },
  photoWrap: { width: PHOTO_W, height: PHOTO_W * 1.25, backgroundColor: '#111' },
  photo: { width: '100%', height: '100%' },
  photoTopShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 80 },
  photoTop: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  photoAuthor: { color: '#fff', fontWeight: '800', fontSize: 15, flex: 1 },
  dayPill: { backgroundColor: '#ffffff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  dayPillText: { color: '#000', fontWeight: '900', fontSize: 12, letterSpacing: 0.5 },
  captionWrap: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    maxWidth: '88%',
    backgroundColor: '#00000080',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  caption: { color: '#fff', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  reactRow: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10 },
  reactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reactEmoji: { fontSize: 15 },
  reactCount: { fontSize: 12, fontWeight: '700' },
  checkinTime: { fontSize: 11, marginLeft: 'auto' },
  emptyCard: { margin: 8, padding: 24, borderRadius: 24, alignItems: 'center' },
  emptyEmoji: { fontSize: 52 },
  emptyTitle: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  emptyGoal: { fontSize: 14, textAlign: 'center', marginTop: 4 },
  emptyLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 22 },
  code: { fontSize: 34, fontWeight: '900', letterSpacing: 8, marginTop: 4 },
  inviteBtn: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: Brand.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    marginTop: 14,
  },
  inviteBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  emptyHint: { fontSize: 13, textAlign: 'center', marginTop: 18 },
  nudgeWrap: { paddingHorizontal: 12, paddingBottom: 6 },
  nudge: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: 14 },
  nudgeText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 6 },
  camBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 16 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  viewerImg: { width: '100%', height: '80%' },
  viewerCaption: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 16, paddingHorizontal: 24, textAlign: 'center' },
});
