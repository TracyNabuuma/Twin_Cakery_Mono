import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ImageSource } from 'react-native';
import { useTheme } from '@twin-cakery/theme/native';
import { useStaffAuth } from '@/store/auth';

export default function OpsIndex() {
  const { theme } = useTheme();
  const token = useStaffAuth((s) => s.token);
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
      if (token) router.replace('/(tabs)/today');
      else router.replace('/login');
    }, 700);
    return () => clearTimeout(timer);
  }, [token]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={imageSource} style={styles.logo} resizeMode="contain" />
      <Text style={{ color: theme.text, fontSize: 28, fontWeight: '800', marginTop: 16 }}>Twin Cakery Operations</Text>
      <Text style={{ color: theme.textMuted, marginTop: 4 }}>Today&apos;s work, in your pocket</Text>
    </View>
  );
}

const styles = StyleSheet.create({ logo: { width: 120, height: 120, borderRadius: 20 } });
