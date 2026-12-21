import '@/lib/bootstrap';
import {
  NunitoSans_400Regular,
  NunitoSans_600SemiBold,
  NunitoSans_700Bold,
  NunitoSans_800ExtraBold,
} from '@expo-google-fonts/nunito-sans';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@twin-cakery/theme/native';
import { api } from '@twin-cakery/api-client';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    NunitoSans_400Regular,
    NunitoSans_600SemiBold,
    NunitoSans_700Bold,
    NunitoSans_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppStack ready={Boolean(fontsLoaded || fontError)} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppStack({ ready }: { ready: boolean }) {
  const { theme, name } = useTheme();
  const hydrated = useSession((s) => s.hydrated);
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      try {
        const products = await api.catalogue.list();
        if (cancelled) return;
        useCart.getState().prune(new Set(products.map((p: any) => p.id)));
      } catch {
        // ignore; cart pruning is best-effort
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated]);
  // Some platforms hydrate before the listener attaches; status is persisted, so wait a tick.
  useEffect(() => {
    if (!useSession.getState().hydrated) {
      const timer = setTimeout(() => useSession.getState().markHydrated(), 600);
      return () => clearTimeout(timer);
    }
  }, []);

  if (!ready || !hydrated) {
    return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  }

  return (
    <>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="hello" options={{ animation: 'fade' }} />
        <Stack.Screen name="checkout" options={{ presentation: 'modal' }} />
        <Stack.Screen name="custom" options={{ presentation: 'modal' }} />
        <Stack.Screen name="schedule" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}
