import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { Brand, Colors } from '@/constants/theme';
import { GoogleCalendarService } from '@/utils/googleCalendar';
import { useSubscription } from '@/contexts/SubscriptionContext';

WebBrowser.maybeCompleteAuthSession();

interface CalendarConnectProps {
  colors: (typeof Colors)['light'];
  onUpgrade: () => void;
}

export function CalendarConnect({ colors, onUpgrade }: CalendarConnectProps) {
  const { isPro } = useSubscription();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const config = GoogleCalendarService.getAuthConfig();

  const [request, , promptAsync] = Google.useAuthRequest({
    clientId: config.clientId,
    iosClientId: config.iosClientId,
    androidClientId: config.androidClientId,
    scopes: config.scopes,
    redirectUri: config.redirectUri,
  });

  React.useEffect(() => {
    GoogleCalendarService.isEnabled().then(setEnabled);
  }, []);

  const handleConnect = async () => {
    if (!isPro) {
      onUpgrade();
      return;
    }
    if (!config.clientId) {
      Alert.alert('Not configured', 'Add Google OAuth client IDs to your .env file.');
      return;
    }

    setConnecting(true);
    try {
      const result = await promptAsync();
      if (result.type === 'success' && result.authentication?.accessToken) {
        await GoogleCalendarService.storeToken(result.authentication.accessToken);
        await GoogleCalendarService.setEnabled(true);
        setEnabled(true);
        Alert.alert('Connected', 'Google Calendar sync is now enabled.');
      }
    } catch {
      Alert.alert('Error', 'Could not connect Google Calendar.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    await GoogleCalendarService.clearToken();
    setEnabled(false);
    setLoading(false);
  };

  const handleToggle = async () => {
    if (!isPro) {
      onUpgrade();
      return;
    }
    if (enabled) {
      await handleDisconnect();
    } else {
      await handleConnect();
    }
  };

  return (
    <View style={[styles.container, { borderColor: colors.icon + '20' }]}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: Brand.cyan + '15' }]}>
          <Ionicons name="calendar" size={22} color={Brand.cyan} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.text }]}>Google Calendar</Text>
          <Text style={[styles.desc, { color: colors.icon }]}>
            {enabled ? 'Syncing busy blocks into your day plan' : 'Plan around your real schedule'}
          </Text>
        </View>
        {loading || connecting ? (
          <ActivityIndicator color={Brand.primary} />
        ) : (
          <TouchableOpacity
            style={[
              styles.toggle,
              { backgroundColor: enabled ? Brand.cyan : colors.icon + '20' },
            ]}
            onPress={handleToggle}
            disabled={!request}
          >
            <Text style={[styles.toggleText, { color: enabled ? '#FFFFFF' : colors.text }]}>
              {enabled ? 'On' : isPro ? 'Connect' : 'Pro'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      {!isPro && (
        <Text style={[styles.proHint, { color: colors.icon }]}>
          Calendar sync is included with FlowState Pro.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  desc: { fontSize: 13, marginTop: 2 },
  toggle: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  toggleText: { fontSize: 13, fontWeight: '700' },
  proHint: { fontSize: 12, marginTop: 10 },
});
