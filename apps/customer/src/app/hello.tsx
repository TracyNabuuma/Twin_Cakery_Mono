import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@twin-cakery/theme/native';

export default function HelloScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const rise = useRef(new Animated.Value(36)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(rise, { toValue: 0, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]).start();
    const timer = setTimeout(() => router.replace('/region'), 2200);
    return () => clearTimeout(timer);
  }, [fade, rise]);

  return (
    <Pressable style={{ flex: 1 }} onPress={() => router.replace('/region')}>
      <LinearGradient
        colors={['#6B3A14', '#2A1009']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.decor, { backgroundColor: theme.primary }]} />
      <View style={[styles.decorTwo, { backgroundColor: theme.header }]} />
      <View style={[styles.content, { paddingBottom: insets.bottom + 48, paddingTop: insets.top + 24 }]}>
        <Text style={styles.brand}>TWIN CAKERY</Text>
        <Animated.View style={{ opacity: fade, transform: [{ translateY: rise }] }}>
          <Text style={styles.headline}>Hello.</Text>
          <Text style={styles.body}>Start your Twin Cakery journey with something sweet today.</Text>
        </Animated.View>
        <View style={styles.dots}>
          <View style={[styles.dot, { backgroundColor: theme.primary, width: 22 }]} />
          <View style={[styles.dot, { backgroundColor: '#FFFBF5', opacity: 0.5 }]} />
          <View style={[styles.dot, { backgroundColor: '#FFFBF5', opacity: 0.5 }]} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  decor: { position: 'absolute', width: 260, height: 260, borderRadius: 130, right: -80, top: 90, opacity: 0.25 },
  decorTwo: { position: 'absolute', width: 200, height: 200, borderRadius: 100, left: -70, bottom: 180, opacity: 0.12 },
  content: { flex: 1, paddingHorizontal: 28, justifyContent: 'space-between' },
  brand: { color: '#FFFBF5', fontSize: 13, letterSpacing: 3, fontWeight: '700' },
  headline: { color: '#FFFBF5', fontSize: 56, fontWeight: '800', marginBottom: 14 },
  body: { color: '#FFFBF5', fontSize: 22, lineHeight: 30, fontWeight: '600', opacity: 0.95 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
