import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { I18nProvider } from '../src/context/I18nContext';

function AuthNavigationGuard() {
  const { isLoading, isAuthenticated, hasProviderProfile } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const firstSegment = segments[0];
    const inAuthGroup = firstSegment === '(auth)';
    const onOnboarding = firstSegment === 'onboarding';

    if (!isAuthenticated) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (!hasProviderProfile) {
      if (!onOnboarding) {
        router.replace('/onboarding');
      }
      return;
    }

    if (inAuthGroup || !firstSegment) {
      router.replace('/(tabs)');
    }
  }, [isLoading, isAuthenticated, hasProviderProfile, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="job/[id]"
        options={{
          headerShown: true,
          title: 'Job Details',
          headerBackTitle: 'Back',
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <I18nProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <AuthNavigationGuard />
      </AuthProvider>
    </I18nProvider>
  );
}
