import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { View } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import SplashScreenComponent from '@/components/SplashScreen';
import { AuthService } from '@/utils/auth';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { logger } from '@/utils/logger';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [appIsReady, setAppIsReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    async function prepare() {
      try {
        // Check authentication status first - this determines if user stays logged in
        const user = await AuthService.getCurrentUser();
        const authenticated = !!user;
        setIsAuthenticated(authenticated);
        
        logger.log('App startup - User authenticated:', authenticated);
        if (user) {
          logger.log('App startup - User found:', user.email);
        }
        
        // Pre-load fonts, make any API calls you need to do here
        await new Promise(resolve => setTimeout(resolve, 2000)); // Show splash for 2 seconds
      } catch (e) {
        logger.error('Error checking authentication:', e);
        setIsAuthenticated(false);
      } finally {
        // Tell the application to render
        setAppIsReady(true);
        await SplashScreen.hideAsync();
      }
    }

    prepare();
  }, []);

  useEffect(() => {
    if (!appIsReady || isAuthenticated === null) return;

    const inAuthGroup = segments[0] === '(tabs)';
    const isLoginScreen = segments[0] === 'login';
    const isAddTaskScreen = segments[0] === 'add-task';

    if (!isAuthenticated) {
      // Not authenticated - redirect to login unless already on login screen
      if (!isLoginScreen && (inAuthGroup || segments.length === 0 || isAddTaskScreen)) {
        router.replace('/login');
      }
    } else {
      // Authenticated - ensure user is on protected routes, not login screen
      if (isLoginScreen) {
        // User is logged in but on login screen - redirect to main app
        router.replace('/(tabs)/habits');
      } else if (segments.length === 0) {
        // App just started and user is authenticated - go to main app
        router.replace('/(tabs)/habits');
      }
    }
  }, [isAuthenticated, segments, appIsReady, router]);

  // Re-check auth when segments change (e.g., after navigation from login)
  useEffect(() => {
    if (!appIsReady) return;
    
    const checkAuth = async () => {
      try {
        const user = await AuthService.getCurrentUser();
        const newAuthState = !!user;
        if (newAuthState !== isAuthenticated && isAuthenticated !== null) {
          logger.log('Auth state changed:', newAuthState);
          setIsAuthenticated(newAuthState);
        }
      } catch (error) {
        logger.error('Error re-checking auth:', error);
      }
    };
    
    // Small delay to ensure AsyncStorage has been updated after sign up/sign in
    const timeoutId = setTimeout(checkAuth, 300);
    return () => clearTimeout(timeoutId);
  }, [segments, appIsReady, isAuthenticated]);

  if (!appIsReady) {
    return (
      <>
        <SplashScreenComponent />
        <StatusBar style="light" />
      </>
    );
  }

  return (
    <ErrorBoundary>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add-task" options={{ presentation: 'modal', headerShown: false }} />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
