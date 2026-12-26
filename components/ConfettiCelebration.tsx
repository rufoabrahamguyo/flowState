import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Easing,
  Extrapolation,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Brand } from '@/constants/theme';

const { width: W, height: H } = Dimensions.get('window');

const DURATION = 2800; // ms
const GRAVITY = 680; // px/s² — pulls burst particles down

const COLORS = [
  Brand.primary,
  Brand.cyan,
  Brand.purple,
  '#FF6B6B',
  '#FFE66D',
  '#4ECDC4',
  '#FF9F43',
  '#A29BFE',
  '#FD79A8',
  '#26DE81',
  '#FDCB6E',
  '#E17055',
];

// ─── Burst sources ───────────────────────────────────────────────────────────
// Three firework explosions at different screen positions, staggered in time

const BURST_SOURCES = [
  { cx: W * 0.28, cy: H * 0.24, startP: 0.0,  endP: 0.55 },
  { cx: W * 0.72, cy: H * 0.18, startP: 0.16, endP: 0.70 },
  { cx: W * 0.50, cy: H * 0.30, startP: 0.30, endP: 0.88 },
];
const PER_BURST = 16;

type BurstCfg = {
  cx: number; cy: number;
  vx: number; vy: number;
  startP: number; endP: number;
  color: string; size: number;
  isCircle: boolean;
};

const BURST_PARTICLES: BurstCfg[] = BURST_SOURCES.flatMap((src, bi) =>
  Array.from({ length: PER_BURST }, (_, i) => {
    const angle = (i / PER_BURST) * Math.PI * 2;
    const speed = 190 + Math.random() * 200;
    return {
      cx: src.cx,
      cy: src.cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 90, // bias upward so arcs look like fireworks
      startP: src.startP,
      endP: src.endP,
      color: COLORS[(bi * PER_BURST + i) % COLORS.length],
      size: 5 + Math.random() * 7,
      isCircle: i % 4 === 0,
    };
  })
);

// ─── Flash rings ─────────────────────────────────────────────────────────────
// A bright ring that flashes and expands at each burst origin

type FlashCfg = {
  cx: number; cy: number;
  startP: number; endP: number;
  color: string;
};

const FLASH_PARTICLES: FlashCfg[] = BURST_SOURCES.map((src, i) => ({
  cx: src.cx,
  cy: src.cy,
  startP: src.startP,
  endP: src.startP + (src.endP - src.startP) * 0.14,
  color: COLORS[(i * 3 + 1) % COLORS.length],
}));

// ─── Rain particles ───────────────────────────────────────────────────────────
// Gentle celebratory pieces that fall from the top like confetti rain

const RAIN_COUNT = 44;

type RainCfg = {
  x: number;
  driftX: number;
  startP: number;
  endP: number;
  color: string;
  w: number;
  h: number;
  isCircle: boolean;
  rotation: number;
};

const RAIN_PARTICLES: RainCfg[] = Array.from({ length: RAIN_COUNT }, (_, i) => {
  const startP = Math.random() * 0.30;
  const fall = 0.42 + Math.random() * 0.32;
  const shape = i % 3;
  return {
    x: (W / RAIN_COUNT) * i + Math.random() * (W / RAIN_COUNT),
    driftX: (Math.random() - 0.5) * 80,
    startP,
    endP: Math.min(startP + fall, 1.0),
    color: COLORS[i % COLORS.length],
    w: shape === 2 ? 4 + Math.random() * 3 : 7 + Math.random() * 7,
    h: shape === 2 ? 14 + Math.random() * 10 : 7 + Math.random() * 7,
    isCircle: shape === 1,
    rotation: 90 + Math.random() * 540,
  };
});

// ─── Particle components ──────────────────────────────────────────────────────

function BurstParticle({ progress, cfg }: { progress: SharedValue<number>; cfg: BurstCfg }) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    if (p <= cfg.startP) {
      return { opacity: 0, transform: [{ translateX: cfg.cx }, { translateY: cfg.cy }] };
    }

    const t = Math.min(1, (p - cfg.startP) / (cfg.endP - cfg.startP));
    const windowSec = ((cfg.endP - cfg.startP) * DURATION) / 1000;
    const realT = t * windowSec;

    // Projectile physics
    const x = cfg.cx + cfg.vx * realT;
    const y = cfg.cy + cfg.vy * realT + 0.5 * GRAVITY * realT * realT;

    const opacity = interpolate(t, [0, 0.06, 0.65, 1], [0, 1, 1, 0], Extrapolation.CLAMP);
    const rotate = t * 720;

    return {
      opacity,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${rotate}deg` }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.particle,
        {
          width: cfg.size,
          height: cfg.isCircle ? cfg.size : cfg.size * 1.4,
          borderRadius: cfg.isCircle ? cfg.size / 2 : 2,
          backgroundColor: cfg.color,
        },
        style,
      ]}
    />
  );
}

function FlashParticle({ progress, cfg }: { progress: SharedValue<number>; cfg: FlashCfg }) {
  const RING = 48;
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    if (p < cfg.startP || p > cfg.endP) {
      return { opacity: 0, transform: [{ translateX: cfg.cx - RING / 2 }, { translateY: cfg.cy - RING / 2 }, { scale: 0 }] };
    }

    const t = (p - cfg.startP) / (cfg.endP - cfg.startP);
    const scale = interpolate(t, [0, 0.4, 1], [0.1, 2.2, 4.5], Extrapolation.CLAMP);
    const opacity = interpolate(t, [0, 0.08, 0.5, 1], [0, 0.9, 0.6, 0], Extrapolation.CLAMP);

    return {
      opacity,
      transform: [
        { translateX: cfg.cx - RING / 2 },
        { translateY: cfg.cy - RING / 2 },
        { scale },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.flash,
        {
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          borderColor: cfg.color,
        },
        style,
      ]}
    />
  );
}

function RainParticle({ progress, cfg }: { progress: SharedValue<number>; cfg: RainCfg }) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    if (p <= cfg.startP) {
      return { opacity: 0, transform: [{ translateX: cfg.x }, { translateY: -20 }] };
    }

    const t = Math.min(1, (p - cfg.startP) / (cfg.endP - cfg.startP));

    const x = cfg.x + cfg.driftX * t;
    const y = interpolate(t, [0, 1], [-20, H + 30], Extrapolation.CLAMP);
    const rotate = t * cfg.rotation;
    const opacity = interpolate(t, [0, 0.08, 0.78, 1], [0, 1, 1, 0], Extrapolation.CLAMP);

    return {
      opacity,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${rotate}deg` }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.particle,
        {
          width: cfg.w,
          height: cfg.isCircle ? cfg.w : cfg.h,
          borderRadius: cfg.isCircle ? cfg.w / 2 : 2,
          backgroundColor: cfg.color,
        },
        style,
      ]}
    />
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface ConfettiCelebrationProps {
  trigger: number;
}

export function ConfettiCelebration({ trigger }: ConfettiCelebrationProps) {
  const progress = useSharedValue(0);
  const prev = useRef(0);

  useEffect(() => {
    if (trigger > 0 && trigger !== prev.current) {
      prev.current = trigger;
      progress.value = 0;
      progress.value = withTiming(1, {
        duration: DURATION,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [trigger, progress]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {FLASH_PARTICLES.map((cfg, i) => (
        <FlashParticle key={`flash-${i}`} progress={progress} cfg={cfg} />
      ))}
      {BURST_PARTICLES.map((cfg, i) => (
        <BurstParticle key={`burst-${i}`} progress={progress} cfg={cfg} />
      ))}
      {RAIN_PARTICLES.map((cfg, i) => (
        <RainParticle key={`rain-${i}`} progress={progress} cfg={cfg} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  flash: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderWidth: 3,
    backgroundColor: 'transparent',
  },
});
