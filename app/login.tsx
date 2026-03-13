import React, { useState } from 'react';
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
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { makeRedirectUri } from 'expo-auth-session';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { AuthService } from '@/utils/auth';
import { logger } from '@/utils/logger';
import { Validation } from '@/utils/validation';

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

  const [request, response, promptAsync] = Google.useAuthRequest({
    expoClientId: 'YOUR_EXPO_CLIENT_ID',
    iosClientId: 'YOUR_IOS_CLIENT_ID',
    androidClientId: 'YOUR_ANDROID_CLIENT_ID',
  });

  React.useEffect(() => {
    if (response?.type === 'success') {
      const { authentication } = response;
      handleGoogleAuthSuccess(authentication?.accessToken);
    } else if (response?.type === 'error') {
      Alert.alert('Error', 'Google sign-in failed. Please try again.');
      setGoogleLoading(false);
    }
  }, [response]);

  const handleGoogleAuthSuccess = async (accessToken: string | null | undefined) => {
    if (!accessToken) {
      Alert.alert('Error', 'Failed to get access token');
      setGoogleLoading(false);
      return;
    }

    try {
      // In a real app, you would verify the token with your backend
      // For now, we'll use mock user data
      // You can decode the token or call Google's userinfo endpoint
      const userInfoResponse = await fetch(
        `https://www.googleapis.com/oauth2/v2/userinfo?access_token=${accessToken}`
      );
      const userInfo = await userInfoResponse.json();
      
      const user = await AuthService.signInWithGoogle(userInfo.email, userInfo.name);
      logger.log('User signed in with Google:', user);
      
      await new Promise(resolve => setTimeout(resolve, 300));
      router.replace('/(tabs)/habits');
    } catch (error) {
      Alert.alert('Error', 'Failed to sign in with Google. Please try again.');
      logger.error(error);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      await promptAsync();
    } catch (error) {
      Alert.alert('Error', 'Failed to start Google sign-in. Please try again.');
      logger.error(error);
      setGoogleLoading(false);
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
        const user = await AuthService.signUp(
          Validation.sanitizeString(email),
          Validation.sanitizeString(username, 20),
          password
        );
        logger.log('User signed up:', user);
        // Verify user was saved and wait for AsyncStorage to persist
        const savedUser = await AuthService.getCurrentUser();
        logger.log('Verified saved user:', savedUser);
        
        if (!savedUser) {
          Alert.alert('Error', 'Failed to save user. Please try again.');
          setLoading(false);
          return;
        }
        
        // Ensure the user is persisted before navigation
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Navigate to habits - the root layout will handle authentication state
        router.replace('/(tabs)/habits');
      } else {
        const user = await AuthService.signIn(
          Validation.sanitizeString(email),
          password
        );
        if (user) {
          logger.log('User signed in:', user);
          // Verify user was saved
          const savedUser = await AuthService.getCurrentUser();
          logger.log('Verified saved user:', savedUser);
          
          if (!savedUser) {
            Alert.alert('Error', 'Failed to sign in. Please try again.');
            setLoading(false);
            return;
          }
          
          // Ensure the user is persisted before navigation
          await new Promise(resolve => setTimeout(resolve, 100));
          
          // Navigate to habits - the root layout will handle authentication state
          router.replace('/(tabs)/habits');
        } else {
          Alert.alert('Error', 'Invalid email or password. Please sign up first.');
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Something went wrong. Please try again.');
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
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.form}>
          <Text style={[styles.title, { color: colors.text }]}>
            {isSignUp ? 'Create Account' : 'Welcome Back'}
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
            style={[styles.submitButton, { backgroundColor: '#FF8C42' }]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Loading...' : isSignUp ? 'Sign Up' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={[styles.dividerLine, { backgroundColor: colors.icon + '40' }]} />
            <Text style={[styles.dividerText, { color: colors.icon }]}>OR</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.icon + '40' }]} />
          </View>

          <TouchableOpacity
            style={[styles.googleButton, { borderColor: colors.icon + '40' }]}
            onPress={handleGoogleSignIn}
            disabled={googleLoading || loading}
          >
            <Ionicons name="logo-google" size={20} color={colors.text} style={styles.googleIcon} />
            <Text style={[styles.googleButtonText, { color: colors.text }]}>
              {googleLoading ? 'Loading...' : 'Continue with Google'}
            </Text>
          </TouchableOpacity>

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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  form: {
    width: '100%',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    marginBottom: 32,
    textAlign: 'center',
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
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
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
  },
  googleIcon: {
    marginRight: 12,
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
