import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-reanimated';

import { Brand, Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import SplashScreenComponent from '@/components/SplashScreen';
import { HydrationOverlay } from '@/components/HydrationOverlay';
import { AuthService } from '@/utils/auth';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { SubscriptionProvider } from '@/contexts/SubscriptionContext';
import { logger } from '@/utils/logger';
import * as Linking from 'expo-linking';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export const unstable_settings = {
  anchor: '(tabs)',
};

const FlowStateLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Brand.primary,
    background: Colors.light.background,
    card: Colors.light.surface,
    text: Colors.light.text,
    border: Colors.light.icon + '30',
  },
};

const FlowStateDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Brand.cyan,
    background: Colors.dark.background,
    card: Colors.dark.surface,
    text: Colors.dark.text,
    border: Colors.dark.icon + '30',
  },
};

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [appIsReady, setAppIsReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);
  const [hydrationPhase, setHydrationPhase] = useState('Opening FlowState');
  const [showHydrationOverlay, setShowHydrationOverlay] = useState(true);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;

    async function prepare() {
      try {
        await new Promise(resolve => setTimeout(resolve, 250));
        await SplashScreen.hideAsync();
        if (!isMounted) return;

        setHydrationPhase('Checking your session');

        // Check onboarding and auth in parallel
        const [user, onboardingFlag] = await Promise.all([
          AuthService.getCurrentUser(),
          AsyncStorage.getItem('onboarding_complete'),
        ]);
        const authenticated = !!user;
        setIsAuthenticated(authenticated);
        setOnboardingComplete(!!onboardingFlag);
        
        logger.log('App startup - User authenticated:', authenticated);
        if (user) {
          logger.log('App startup - User found:', user.email);
        }
        
        setHydrationPhase(authenticated ? 'Restoring your focus space' : 'Preparing sign in');
        await new Promise(resolve => setTimeout(resolve, 900));
      } catch (e) {
        logger.error('Error checking authentication:', e);
        setIsAuthenticated(false);
      } finally {
        // Tell the application to render
        if (isMounted) {
          setAppIsReady(true);
        }
      }
    }

    prepare();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!appIsReady) return;

    const timeoutId = setTimeout(() => {
      setShowHydrationOverlay(false);
    }, 850);

    return () => clearTimeout(timeoutId);
  }, [appIsReady]);

  useEffect(() => {
    if (!appIsReady || isAuthenticated === null || onboardingComplete === null) return;

    const seg0 = segments[0] as string;
    const isLoginScreen = seg0 === 'login';
    const isOnboardingScreen = seg0 === 'onboarding';

    if (!isAuthenticated) {
      if (!onboardingComplete) {
        if (!isOnboardingScreen) router.replace('/onboarding' as never);
      } else {
        if (!isLoginScreen) router.replace('/login');
      }
    } else {
      if (isLoginScreen || isOnboardingScreen) {
        router.replace('/(tabs)/squads');
      }
    }
  }, [isAuthenticated, onboardingComplete, segments, appIsReady, router]);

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

  useEffect(() => {
    if (!appIsReady || !isAuthenticated) return;

    const handleDeepLink = (url: string) => {
      try {
        const parsed = Linking.parse(url);
        if (parsed.hostname === 'join' || parsed.path === 'join') {
          const code = parsed.queryParams?.code as string | undefined;
          if (code) router.push({ pathname: '/squad/join', params: { code } });
          return;
        }
        if (parsed.hostname === 'add-friend' || parsed.path === 'add-friend') {
          const userId = parsed.queryParams?.userId as string | undefined;
          const username = parsed.queryParams?.username as string | undefined;
          if (userId) {
            router.push({
              pathname: '/(tabs)/friends',
              params: { addUserId: userId, addUsername: username ?? '' },
            });
          }
        }
      } catch (e) {
        logger.warn('Deep link parse error:', e);
      }
    };

    Linking.getInitialURL().then(url => {
      if (url) handleDeepLink(url);
    });

    const sub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));
    return () => sub.remove();
  }, [appIsReady, isAuthenticated, router]);

  if (!appIsReady) {
    return (
      <>
        <SplashScreenComponent phase={hydrationPhase} />
        <StatusBar style="light" />
      </>
    );
  }

  return (
    <ErrorBoundary>
      <SubscriptionProvider>
      <ThemeProvider value={colorScheme === 'dark' ? FlowStateDarkTheme : FlowStateLightTheme}>
        <Stack>
          <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add-task" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="paywall" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="squad/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="squad/new" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="squad/join" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen
            name="checkin"
            options={{ presentation: 'fullScreenModal', headerShown: false, animation: 'slide_from_bottom' }}
          />
        </Stack>
        <HydrationOverlay
          visible={showHydrationOverlay}
          message={isAuthenticated ? 'Syncing your day' : 'Opening FlowState'}
        />
        <StatusBar style="auto" />
      </ThemeProvider>
      </SubscriptionProvider>
    </ErrorBoundary>
  );
}
