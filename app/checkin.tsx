import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Dimensions,
  Linking,
} from 'react-native';
import { CameraView, useCameraPermissions, type CameraType, type FlashMode } from 'expo-camera';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Brand } from '@/constants/theme';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { dayNumberFor, fetchMySquads, postCheckin, SquadSummary } from '@/utils/squads';

const { width } = Dimensions.get('window');
const FRAME_W = width - 24;
const FRAME_H = FRAME_W * 1.25;

export default function CheckinScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const { squadId } = useLocalSearchParams<{ squadId?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [squads, setSquads] = useState<SquadSummary[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    fetchMySquads()
      .then(list => {
        const active = list.filter(s => dayNumberFor(s.startsOn) >= 1);
        setSquads(active);
        // Pre-select the squad we came from, or every squad still waiting on today's proof.
        const initial = squadId
          ? active.filter(s => s.id === squadId)
          : active.filter(s => !s.iCheckedInToday);
        setSelected(new Set(initial.map(s => s.id)));
      })
      .catch(e => Alert.alert('Could not load squads', e.message));
  }, [squadId]);

  const snap = async () => {
    if (!cameraRef.current || !ready) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      const pic = await cameraRef.current.takePictureAsync({ quality: 0.8, skipProcessing: false });
      if (pic?.uri) setPhoto(pic.uri);
    } catch (e: any) {
      Alert.alert('Camera error', e.message);
    }
  };

  const toggle = (id: string) => {
    Haptics.selectionAsync();
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const post = async () => {
    if (!photo || !selected.size) return;
    const targets = squads.filter(s => selected.has(s.id));
    const already = targets.filter(s => s.iCheckedInToday);
    if (already.length === targets.length) {
      Alert.alert('Already checked in', 'You already posted proof today in the selected squads.');
      return;
    }
    setPosting(true);
    try {
      const { posted, failed } = await postCheckin(
        photo,
        caption,
        targets.filter(s => !s.iCheckedInToday)
      );
      if (posted.length) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (failed.length) {
        const names = failed
          .map(f => `${squads.find(s => s.id === f.squadId)?.name}: ${f.message}`)
          .join('\n');
        Alert.alert(posted.length ? 'Some check-ins failed' : 'Check-in failed', names);
        if (!posted.length) return;
      }
      if (posted.length === 1) {
        router.replace({ pathname: '/squad/[id]', params: { id: posted[0] } });
      } else {
        router.back();
      }
    } catch (e: any) {
      Alert.alert('Check-in failed', e.message);
    } finally {
      setPosting(false);
    }
  };

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.center, { paddingTop: insets.top }]}>
        <Ionicons name="camera" size={56} color="#fff" />
        <Text style={styles.permTitle}>Proof needs a camera</Text>
        <Text style={styles.permText}>
          Check-ins are live photos so your squad knows you actually did it.
        </Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
        >
          <Text style={styles.primaryBtnText}>{permission.canAskAgain ? 'Allow camera' : 'Open settings'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={styles.link}>Not now</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingBottom: keyboardHeight }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
        <TouchableOpacity onPress={() => (photo ? setPhoto(null) : router.back())} style={styles.roundBtn}>
          <Ionicons name={photo ? 'arrow-back' : 'close'} size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>{photo ? 'Send proof' : 'Check in'}</Text>
        {!photo ? (
          <TouchableOpacity
            onPress={() => setFlash(f => (f === 'off' ? 'on' : 'off'))}
            style={styles.roundBtn}
            accessibilityLabel="Toggle flash"
          >
            <Ionicons name={flash === 'off' ? 'flash-off' : 'flash'} size={22} color={flash === 'off' ? '#fff' : '#FFD60A'} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      <View style={styles.frame}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            flash={flash}
            mirror={facing === 'front'}
            onCameraReady={() => setReady(true)}
          />
        )}
        {photo && (
          <View style={styles.captionWrap}>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a message"
              placeholderTextColor="#ffffffaa"
              style={styles.captionInput}
              maxLength={80}
              returnKeyType="done"
            />
          </View>
        )}
      </View>

      {!photo ? (
        <View style={[styles.controls, { paddingBottom: insets.bottom + 24 }]}>
          <View style={{ width: 52 }} />
          <TouchableOpacity onPress={snap} style={styles.shutterOuter} accessibilityLabel="Take photo">
            <View style={styles.shutterInner} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFacing(f => (f === 'back' ? 'front' : 'back'))}
            style={styles.roundBtnLg}
            accessibilityLabel="Flip camera"
          >
            <Ionicons name="camera-reverse" size={28} color="#fff" />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.sendArea, { paddingBottom: keyboardHeight ? 12 : insets.bottom + 16 }]}>
          <Text style={styles.sendLabel}>SEND TO</Text>
          {squads.length === 0 ? (
            <Text style={styles.permText}>No active squads yet. Create one first.</Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8, alignItems: 'center' }}
            >
              {squads.map(s => {
                const on = selected.has(s.id);
                return (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => toggle(s.id)}
                    disabled={s.iCheckedInToday}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? Brand.primary : '#ffffff18',
                        opacity: s.iCheckedInToday ? 0.45 : 1,
                      },
                    ]}
                  >
                    <Text style={styles.chipText}>
                      {s.emoji} {s.name}
                      {s.iCheckedInToday ? ' ✓' : ` · Day ${dayNumberFor(s.startsOn)}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
          <TouchableOpacity
            style={[styles.primaryBtn, { opacity: selected.size ? 1 : 0.5, alignSelf: 'stretch', marginTop: 16 }]}
            onPress={post}
            disabled={posting || !selected.size}
          >
            {posting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>
                Post proof{selected.size > 1 ? ` to ${selected.size} squads` : ''}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  permTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 16 },
  permText: { color: '#ffffffaa', fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 24 },
  link: { color: '#ffffffaa', fontWeight: '700' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  topTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundBtnLg: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#ffffff18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: FRAME_W,
    height: FRAME_H,
    alignSelf: 'center',
    borderRadius: 36,
    overflow: 'hidden',
    backgroundColor: '#111',
  },
  captionWrap: { position: 'absolute', bottom: 18, left: 0, right: 0, alignItems: 'center' },
  captionInput: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    backgroundColor: '#00000080',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 180,
    maxWidth: FRAME_W - 40,
    textAlign: 'center',
  },
  controls: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  shutterOuter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 5,
    borderColor: Brand.cyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' },
  sendArea: { flex: 1, paddingHorizontal: 16, paddingTop: 18, justifyContent: 'flex-end' },
  sendLabel: { color: '#ffffff88', fontSize: 12, fontWeight: '800', letterSpacing: 1, marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  chipText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  primaryBtn: {
    backgroundColor: Brand.primary,
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 17 },
});
