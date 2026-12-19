import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card } from '@/components/ui';

export default function RegionScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={['#7A4218', '#2A1009']} style={StyleSheet.absoluteFill} />
      <View style={[styles.wrap, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 28 }]}>
        <Text style={styles.headline}>Where are you{'\n'}ordering from?</Text>
        <Text style={styles.sub}>We deliver around Kampala and bake fresh every day.</Text>
        <Card style={{ backgroundColor: theme.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 30 }}>🇺🇬</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700' }}>Uganda</Text>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>+256 · Ugandan Shilling (UGX)</Text>
            </View>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: theme.onPrimary, fontSize: 12, fontWeight: '800' }}>✓</Text>
            </View>
          </View>
        </Card>
        <View style={{ flex: 1 }} />
        <Btn label="Continue" onPress={() => router.push('/phone')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 24 },
  headline: { color: '#FFFBF5', fontSize: 34, fontWeight: '800', lineHeight: 40 },
  sub: { color: '#FFFBF5', opacity: 0.8, fontSize: 16, marginTop: 12, marginBottom: 28 },
});
