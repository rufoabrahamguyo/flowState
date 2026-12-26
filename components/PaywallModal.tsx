import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, Href } from 'expo-router';
import { Brand, Colors } from '@/constants/theme';
import { PRO_PRICE_MONTHLY, ProFeature } from '@/constants/subscription';
import { SubscriptionService } from '@/utils/subscription';

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
  feature: ProFeature;
  colors: (typeof Colors)['light'];
}

const FEATURES = [
  { icon: 'sparkles' as const, title: 'AI Daily Planner', desc: 'Assembles your day, not just a list' },
  { icon: 'calendar' as const, title: 'Calendar Sync', desc: 'Plans around your real schedule' },
  { icon: 'people' as const, title: 'Accountability Partner', desc: 'Share a habit, see daily status' },
  { icon: 'infinite' as const, title: 'Unlimited Habits', desc: 'No cap on active habits' },
  { icon: 'analytics' as const, title: 'Full History', desc: '365-day consistency insights' },
];

export function PaywallModal({ visible, onClose, feature, colors }: PaywallModalProps) {
  const router = useRouter();
  const message = SubscriptionService.getLimitMessage(feature);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.icon} />
          </TouchableOpacity>

          <LinearGradient colors={[Brand.purple, Brand.primary]} style={styles.hero}>
            <Ionicons name="diamond" size={32} color="#FFFFFF" />
            <Text style={styles.heroTitle}>FlowState Pro</Text>
            <Text style={styles.heroPrice}>
              ${PRO_PRICE_MONTHLY.toFixed(2)}/month
            </Text>
          </LinearGradient>

          <Text style={[styles.message, { color: colors.text }]}>{message}</Text>

          <ScrollView style={styles.featureList} showsVerticalScrollIndicator={false}>
            {FEATURES.map(f => (
              <View key={f.title} style={[styles.featureRow, { borderColor: colors.icon + '15' }]}>
                <View style={[styles.featureIcon, { backgroundColor: Brand.primary + '15' }]}>
                  <Ionicons name={f.icon} size={18} color={Brand.primary} />
                </View>
                <View style={styles.featureCopy}>
                  <Text style={[styles.featureTitle, { color: colors.text }]}>{f.title}</Text>
                  <Text style={[styles.featureDesc, { color: colors.icon }]}>{f.desc}</Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity
            style={styles.upgradeBtn}
            onPress={() => {
              onClose();
              router.push('/paywall' as Href);
            }}
          >
            <LinearGradient
              colors={Brand.gradientShort as unknown as [string, string]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.upgradeGradient}
            >
              <Text style={styles.upgradeText}>Upgrade to Pro</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    maxHeight: '85%',
  },
  closeBtn: {
    alignSelf: 'flex-end',
    padding: 4,
    marginBottom: 8,
  },
  hero: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 8,
  },
  heroPrice: {
    color: '#FFFFFFCC',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 4,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
    textAlign: 'center',
  },
  featureList: {
    maxHeight: 220,
    marginBottom: 16,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureCopy: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  featureDesc: {
    fontSize: 13,
    marginTop: 2,
  },
  upgradeBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  upgradeGradient: {
    padding: 16,
    alignItems: 'center',
  },
  upgradeText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});
