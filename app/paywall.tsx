import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { PRO_PRICE_MONTHLY } from '@/constants/subscription';
import { useSubscription } from '@/contexts/SubscriptionContext';

const PRO_BENEFITS = [
  { icon: 'lock-closed' as const, title: 'Bigger Squads', desc: 'Lock in with up to 49 friends (free: 3)' },
  { icon: 'sparkles' as const, title: 'AI Daily Planner', desc: 'Smart day assembly with focus blocks' },
  { icon: 'calendar' as const, title: 'Google Calendar Sync', desc: 'Plan around meetings and events' },
  { icon: 'people' as const, title: 'Accountability Partner', desc: 'Mutual habit tracking with a friend' },
  { icon: 'infinite' as const, title: 'Unlimited Habits', desc: 'Track as many habits as you need' },
  { icon: 'analytics' as const, title: '365-Day History', desc: 'Full consistency insights' },
  { icon: 'repeat' as const, title: 'Advanced Recurrence', desc: 'Custom scheduling patterns' },
];

export default function PaywallScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { isPro, activatePro, deactivatePro, proExpiresAt } = useSubscription();
  const [loading, setLoading] = useState(false);

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      await activatePro(1);
      Alert.alert(
        'Welcome to Pro!',
        'You now have access to all Pro features. Connect Google Calendar in Settings to unlock smarter planning.',
        [{ text: 'Got it', onPress: () => router.back() }]
      );
    } catch {
      Alert.alert('Error', 'Could not activate Pro. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleManage = () => {
    Alert.alert(
      'Manage Subscription',
      proExpiresAt
        ? `Pro active until ${new Date(proExpiresAt).toLocaleDateString()}`
        : 'Pro is active',
      [
        { text: 'Cancel', style: 'cancel' },
        __DEV__
          ? {
              text: 'Deactivate (Dev)',
              style: 'destructive',
              onPress: async () => {
                await deactivatePro();
                Alert.alert('Pro deactivated');
              },
            }
          : { text: 'OK' },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="close" size={28} color={colors.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <LinearGradient colors={Brand.gradient as unknown as [string, string, string]} style={styles.hero}>
          <Ionicons name="diamond" size={40} color="#FFFFFF" />
          <Text style={styles.heroTitle}>FlowState Pro</Text>
          <Text style={styles.heroSubtitle}>
            Assemble your day, not just a list
          </Text>
          <Text style={styles.price}>${PRO_PRICE_MONTHLY.toFixed(2)}/month</Text>
        </LinearGradient>

        {isPro ? (
          <View style={[styles.proBadge, { backgroundColor: Brand.cyan + '20' }]}>
            <Ionicons name="checkmark-circle" size={20} color={Brand.cyan} />
            <Text style={[styles.proBadgeText, { color: Brand.cyan }]}>You&apos;re on Pro</Text>
          </View>
        ) : null}

        <View style={styles.benefits}>
          {PRO_BENEFITS.map(b => (
            <View key={b.title} style={[styles.benefitRow, { borderColor: colors.icon + '15' }]}>
              <View style={[styles.benefitIcon, { backgroundColor: Brand.primary + '12' }]}>
                <Ionicons name={b.icon} size={20} color={Brand.primary} />
              </View>
              <View style={styles.benefitCopy}>
                <Text style={[styles.benefitTitle, { color: colors.text }]}>{b.title}</Text>
                <Text style={[styles.benefitDesc, { color: colors.icon }]}>{b.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {isPro ? (
          <TouchableOpacity
            style={[styles.manageBtn, { borderColor: colors.icon + '30' }]}
            onPress={handleManage}
          >
            <Text style={[styles.manageText, { color: colors.text }]}>Manage Subscription</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.subscribeBtn}
            onPress={handleSubscribe}
            disabled={loading}
          >
            <LinearGradient
              colors={Brand.gradientShort as unknown as [string, string]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.subscribeGradient}
            >
              <Text style={styles.subscribeText}>
                {loading ? 'Activating...' : 'Start Pro — $6.99/mo'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        <Text style={[styles.legal, { color: colors.icon }]}>
          Cancel anytime. Subscription renews monthly.
          {__DEV__ ? ' Dev builds activate Pro locally for testing.' : ''}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16 },
  backBtn: { padding: 8, alignSelf: 'flex-start' },
  content: { padding: 20, paddingBottom: Platform.OS === 'ios' ? 40 : 24 },
  hero: {
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    marginBottom: 24,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 12,
  },
  heroSubtitle: {
    color: '#FFFFFFCC',
    fontSize: 16,
    marginTop: 6,
    textAlign: 'center',
  },
  price: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 16,
  },
  proBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  proBadgeText: { fontSize: 16, fontWeight: '700' },
  benefits: { marginBottom: 24 },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  benefitIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitCopy: { flex: 1 },
  benefitTitle: { fontSize: 16, fontWeight: '700' },
  benefitDesc: { fontSize: 13, marginTop: 2 },
  subscribeBtn: { borderRadius: 14, overflow: 'hidden', marginBottom: 12 },
  subscribeGradient: { padding: 18, alignItems: 'center' },
  subscribeText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  manageBtn: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    marginBottom: 12,
  },
  manageText: { fontSize: 16, fontWeight: '600' },
  legal: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
});
