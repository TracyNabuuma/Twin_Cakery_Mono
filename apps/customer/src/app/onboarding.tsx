import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@twin-cakery/theme/native';
import { useSession } from '@/store/session';
import { useCart } from '@/store/cart';

export default function OnboardingScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const onboardingDone = useSession((s) => s.onboardingDone);
  const markOnboardingComplete = useCart((s) => s.markOnboardingComplete);

  const rise = useRef(new Animated.Value(36)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0.92)).current;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (onboardingDone) {
      markOnboardingComplete();
      router.replace('/(tabs)/home');
      return;
    }
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.05, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.92, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    const spinLoop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: true }),
    );
    Animated.parallel([
      Animated.timing(rise, { toValue: 0, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
      pulseLoop,
      spinLoop,
    ]).start();
    const timer = setTimeout(() => router.replace('/hello'), 2300);
    return () => clearTimeout(timer);
  }, [onboardingDone, markOnboardingComplete]);

  const spinRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <View style={[styles.glow, { backgroundColor: theme.header }]} />
      <Animated.Image
        source={DUMMY_SLICE_SOURCE}
        style={[styles.spinBg, { opacity: fade, transform: [{ rotate: spinRotate }] }]}
        resizeMode="contain"
      />
      <Animated.Image
        source={LOGO_SOURCE}
        style={[styles.logo, { opacity: fade, transform: [{ translateY: rise }, { scale: pulse }] }]}
        resizeMode="contain"
      />
      <Animated.View style={[styles.titleRowStretch, { opacity: fade }]}>
        <Text style={[styles.title, { color: theme.text }]}>Twin Cakery</Text>
        <Text style={[styles.tagline, { color: theme.textMuted }]}>Baked with love in Kampala</Text>
      </Animated.View>
      <Animated.View style={[styles.spinHint, { opacity: fade }]}>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>Warming up the oven…</Text>
      </Animated.View>
    </View>
  );
}

const LOGO_SOURCE = typeof process !== 'undefined' && process.env && process.env.EXPO_PUBLIC_SUPABASE_URL
  ? { uri: `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/twin-cakery-images/mobile/twin-cakery-logo.jpg` }
  : require('../../assets/images/logo.jpg');

export const DUMMY_SLICE_SOURCE = typeof process !== 'undefined' && process.env && process.env.EXPO_PUBLIC_SUPABASE_URL
  ? { uri: `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/twin-cakery-images/brand/dummy-slice.gif` }
  : require('../assets/images/cake-slice.gif');

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 340, height: 340, borderRadius: 170, opacity: 0.5 },
  logo: { width: 150, height: 150, borderRadius: 24 },
  spinBg: { position: 'absolute', width: 300, height: 300 },
  titleRowStretch: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 4 },
  title: { fontSize: 32, fontWeight: '800', letterSpacing: 0.5 },
  tagline: { fontSize: 15 },
  spinHint: { marginTop: 12, alignItems: 'center' },
});
