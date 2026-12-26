import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Brand } from '@/constants/theme';

interface HydrationOverlayProps {
  visible: boolean;
  message?: string;
}

export function HydrationOverlay({
  visible,
  message = 'Syncing your day',
}: HydrationOverlayProps) {
  if (!visible) return null;

  return (
    <View style={styles.overlay} pointerEvents="auto">
      <LinearGradient
        colors={['rgba(0, 0, 0, 0.92)', 'rgba(10, 10, 18, 0.84)']}
        style={styles.backdrop}
      >
        <View style={styles.panel}>
          <View style={styles.iconWrap}>
            <Ionicons name="sparkles-outline" size={22} color={Brand.cyan} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>{message}</Text>
            <Text style={styles.subtitle}>Getting your focus space ready</Text>
          </View>
          <View style={styles.pulse}>
            <View style={styles.pulseDot} />
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 20,
    paddingBottom: 42,
  },
  panel: {
    minHeight: 76,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(58, 134, 255, 0.2)',
    backgroundColor: 'rgba(18, 18, 26, 0.96)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Brand.darkElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  copy: {
    flex: 1,
  },
  title: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '800',
  },
  subtitle: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  pulse: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(58, 134, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Brand.primary,
  },
});
