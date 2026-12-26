import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Brand, Colors } from '@/constants/theme';
import { AuthService, getAuthErrorMessage } from '@/utils/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { GoogleLogo } from '@/components/GoogleLogo';
import { logger } from '@/utils/logger';
import { Validation } from '@/utils/validation';

const { height } = Dimensions.get('window');

// Complete the auth session when the browser closes
WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const googleSignInEnabled = isSupabaseConfigured || Boolean(googleClientId);

  const [request, response, promptAsync] = Google.useAuthRequest({
    clientId: googleClientId,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
  });

  const handleDevGoogleAuthSuccess = useCallback(async (accessToken: string | null | undefined) => {
    if (!accessToken) {
      Alert.alert('Error', 'Failed to get access token');
      setGoogleLoading(false);
      return;
    }

    try {
      const userInfoResponse = await fetch(
        `https://www.googleapis.com/oauth2/v2/userinfo?access_token=${accessToken}`
      );
      const userInfo = await userInfoResponse.json();

      await AuthService.signInWithGoogle(userInfo.email, userInfo.name);
      await new Promise(resolve => setTimeout(resolve, 300));
      router.replace('/(tabs)/squads');
    } catch (error) {
      Alert.alert('Error', 'Failed to sign in with Google. Please try again.');
      logger.error(error);
    } finally {
      setGoogleLoading(false);
    }
  }, [router]);

  React.useEffect(() => {
    if (isSupabaseConfigured) return;
    if (response?.type === 'success') {
      const { authentication } = response;
      handleDevGoogleAuthSuccess(authentication?.accessToken);
    } else if (response?.type === 'error') {
      Alert.alert('Error', 'Google sign-in failed. Please try again.');
      setGoogleLoading(false);
    }
  }, [handleDevGoogleAuthSuccess, response]);

  const handleGoogleSignIn = async () => {
    if (!googleSignInEnabled) {
      Alert.alert('Unavailable', 'Google sign-in is not configured for this build.');
      return;
    }

    setGoogleLoading(true);
    try {
      if (isSupabaseConfigured) {
        await AuthService.signInWithGoogleOAuth();
        router.replace('/(tabs)/squads');
      } else {
        await promptAsync();
      }
    } catch (error) {
      Alert.alert('Error', getAuthErrorMessage(error));
      logger.error(error);
      setGoogleLoading(false);
    } finally {
      if (isSupabaseConfigured) {
        setGoogleLoading(false);
      }
    }
  };

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    // Validate email format
    if (!Validation.isValidEmail(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    // Validate password
    if (!Validation.isValidPassword(password)) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return;
    }

    if (isSignUp) {
      if (!username.trim()) {
        Alert.alert('Error', 'Please enter a username');
        return;
      }

      // Validate username format
      if (!Validation.isValidUsername(username)) {
        Alert.alert('Error', 'Username must be 3-20 characters and contain only letters, numbers, underscores, or hyphens');
        return;
      }
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const { user, needsEmailConfirmation } = await AuthService.signUp(
          Validation.sanitizeString(email),
          Validation.sanitizeString(username, 20),
          password
        );
        logger.log('User signed up', { needsEmailConfirmation });

        if (needsEmailConfirmation) {
          Alert.alert(
            'Check your email',
            `We sent a confirmation link to ${user.email}. Open it to verify your account, then sign in here.`,
            [{ text: 'OK', onPress: () => setIsSignUp(false) }]
          );
          return;
        }

        const savedUser = await AuthService.getCurrentUser();
        logger.log('Verified saved user:', Boolean(savedUser));

        if (!savedUser) {
          Alert.alert('Error', 'Account created but sign-in failed. Please try signing in.');
          setIsSignUp(false);
          return;
        }

        await new Promise(resolve => setTimeout(resolve, 100));
        router.replace('/(tabs)/squads');
      } else {
        const user = await AuthService.signIn(
          Validation.sanitizeString(email),
          password
        );
        if (user) {
          logger.log('User signed in');
          await new Promise(resolve => setTimeout(resolve, 100));
          router.replace('/(tabs)/squads');
        } else {
          Alert.alert('Error', 'Invalid email or password. Please sign up first.');
        }
      }
    } catch (error) {
      Alert.alert('Error', getAuthErrorMessage(error));
      logger.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Hero */}
      <LinearGradient
        colors={Brand.gradient as unknown as [string, string, string]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <Ionicons name="flame" size={44} color="#FFFFFF" style={styles.heroIcon} />
        <Text style={styles.heroTitle}>FlowState</Text>
        <Text style={styles.heroTagline}>Flow starts here</Text>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.form}>
          <Text style={[styles.title, { color: colors.text }]}>
            {isSignUp ? 'Create account' : 'Welcome back'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.icon }]}>
            {isSignUp
              ? 'Start your journey to better habits'
              : 'Sign in to continue your streak'}
          </Text>

          {isSignUp && (
            <View style={styles.inputContainer}>
              <Ionicons name="person-outline" size={20} color={colors.icon} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.icon + '40' }]}
                placeholder="Username"
                placeholderTextColor={colors.icon}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            </View>
          )}

          <View style={styles.inputContainer}>
            <Ionicons name="mail-outline" size={20} color={colors.icon} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.icon + '40' }]}
              placeholder="Email"
              placeholderTextColor={colors.icon}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputContainer}>
            <Ionicons name="lock-closed-outline" size={20} color={colors.icon} style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.icon + '40' }]}
              placeholder="Password"
              placeholderTextColor={colors.icon}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            style={[styles.submitButton, { backgroundColor: Brand.primary }]}
            onPress={handleSubmit}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={isSignUp ? 'Sign up' : 'Sign in'}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Loading...' : isSignUp ? 'Sign Up' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          {googleSignInEnabled && (
            <>
              <View style={styles.divider}>
                <View style={[styles.dividerLine, { backgroundColor: colors.icon + '40' }]} />
                <Text style={[styles.dividerText, { color: colors.icon }]}>OR</Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.icon + '40' }]} />
              </View>

              <TouchableOpacity
                style={[styles.googleButton, { borderColor: colors.icon + '40' }]}
                onPress={handleGoogleSignIn}
                disabled={(!isSupabaseConfigured && !request) || googleLoading || loading}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
              >
                <GoogleLogo size={20} />
                <Text style={[styles.googleButtonText, { color: colors.text }]}>
                  {googleLoading ? 'Loading...' : 'Continue with Google'}
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            onPress={() => setIsSignUp(!isSignUp)}
            style={styles.switchButton}
          >
            <Text style={[styles.switchText, { color: colors.icon }]}>
              {isSignUp
                ? 'Already have an account? Sign In'
                : "Don't have an account? Sign Up"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    height: height * 0.30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    marginBottom: 8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  heroTagline: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 15,
    fontWeight: '500',
    marginTop: 4,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 28,
  },
  form: {
    width: '100%',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 28,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
  submitButton: {
    borderRadius: 14,
    padding: 17,
    alignItems: 'center',
    marginTop: 8,
    elevation: 8,
    shadowColor: Brand.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 14,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    marginTop: 8,
    gap: 12,
  },
  googleButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  switchButton: {
    marginTop: 24,
    alignItems: 'center',
  },
  switchText: {
    fontSize: 14,
  },
});
