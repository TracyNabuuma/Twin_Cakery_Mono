import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ImageSource } from 'react-native';
import { useTheme } from '@twin-cakery/theme/native';
import { useSession } from '@/store/session';

export default function SplashScreenRoute() {
  const { theme } = useTheme();
  const onboardingDone = useSession((s) => s.onboardingDone);
  const [imageSource, setImageSource] = useState<ImageSource | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const SUPABASE_URL = typeof process !== 'undefined' && process.env && (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '');
      const ANON_KEY = typeof process !== 'undefined' && process.env && (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '');
      if (!SUPABASE_URL || !ANON_KEY) {
        if (!cancelled) setImageSource(require('../../assets/images/logo.jpg') as ImageSource);
        return;
      }
      try {
        const r = await fetch(
          `${SUPABASE_URL}/storage/v1/object/public/twin-cakery-images/mobile/twin-cakery-logo.jpg`,
          { headers: { apikey: ANON_KEY } },
        );
        if (!r.ok) throw new Error('demo only');
        if (!cancelled) setImageSource(require('../../assets/images/logo.jpg') as ImageSource);
      } catch {
        if (!cancelled) setImageSource(require('../../assets/images/logo.jpg') as ImageSource);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (onboardingDone) router.replace('/(tabs)/home');
      else router.replace('/onboarding');
    }, 1300);
    return () => clearTimeout(timer);
  }, [onboardingDone]);

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <View style={[styles.glow, { backgroundColor: theme.header }]} />
      <Image source={imageSource} style={styles.logo} resizeMode="contain" />
      <Text style={[styles.title, { color: theme.text }]}>Twin Cakery</Text>
      <Text style={[styles.tagline, { color: theme.textMuted }]}>Baked with love in Kampala</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 340, height: 340, borderRadius: 170, opacity: 0.5 },
  logo: { width: 150, height: 150, borderRadius: 24 },
  title: { fontSize: 32, fontWeight: '800', marginTop: 18, letterSpacing: 0.5 },
  tagline: { fontSize: 15, marginTop: 6 },
});
