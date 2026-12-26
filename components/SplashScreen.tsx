import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Brand } from '@/constants/theme';

interface SplashScreenProps {
  phase?: string;
}

export default function SplashScreen({ phase = 'Preparing your workspace' }: SplashScreenProps) {
  return (
    <LinearGradient
      colors={[Brand.black, '#0A0A12', Brand.darkSurface]}
      locations={[0, 0.58, 1]}
      style={styles.container}
    >
      <LinearGradient
        colors={Brand.gradientShort}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topAccent}
      />
      <View style={styles.content}>
        <View style={styles.logoShell}>
          <Image
            source={require('@/assets/images/splash-logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>

        <Text style={styles.appName}>FlowState</Text>
        <Text style={styles.tagline}>Plan calmly. Focus deeply. Finish well.</Text>

        <View style={styles.progressTrack}>
          <LinearGradient
            colors={[...Brand.gradient]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.progressFill}
          />
        </View>

        <View style={styles.phaseRow}>
          <Ionicons name="sync" size={14} color={Brand.cyan} />
          <Text style={styles.phaseText}>{phase}</Text>
        </View>
      </View>

      <View style={styles.bottomBar}>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>01</Text>
          <Text style={styles.metricLabel}>next action</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metric}>
          <Text style={styles.metricValue}>25m</Text>
          <Text style={styles.metricLabel}>focus block</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  topAccent: {
    position: 'absolute',
    top: 64,
    width: 64,
    height: 4,
    borderRadius: 2,
  },
  content: {
    width: '100%',
    alignItems: 'center',
  },
  logoShell: {
    width: 152,
    height: 152,
    borderRadius: 38,
    backgroundColor: 'rgba(58, 134, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  logo: {
    width: 110,
    height: 110,
  },
  appName: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: 0,
    textAlign: 'center',
  },
  tagline: {
    color: '#94A3B8',
    fontSize: 15,
    fontWeight: '500',
    marginTop: 10,
    textAlign: 'center',
  },
  progressTrack: {
    width: '72%',
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginTop: 34,
    overflow: 'hidden',
  },
  progressFill: {
    width: '68%',
    height: '100%',
    borderRadius: 3,
  },
  phaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  phaseText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 46,
    left: 28,
    right: 28,
    minHeight: 64,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(58, 134, 255, 0.2)',
    backgroundColor: 'rgba(18, 18, 26, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metric: {
    flex: 1,
    alignItems: 'center',
  },
  metricValue: {
    color: '#F1F5F9',
    fontSize: 18,
    fontWeight: '800',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
    textTransform: 'uppercase',
  },
  divider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
  },
});
