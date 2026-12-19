import { useRefreshControl } from '@/lib/refresh';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { normalizeUgandaPhone } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, ToggleRow } from '@/components/ui';
import { useSession } from '@/store/session';

export default function PhoneScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const setSession = useSession((s) => s.setSession);
  const setGuest = useSession((s) => s.setGuest);
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | 'x' | null>(null);

  const submit = async () => {
    setError('');
    const normalized = normalizeUgandaPhone(phone);
    if (!normalized) {
      setError('Enter a valid Ugandan number, e.g. 758 461 389.');
      return;
    }
    setLoading(true);
    try {
      const channel = whatsapp ? 'whatsapp' : 'sms';
      const result = await api.auth.requestOtp(normalized, channel);
      router.push({
        pathname: '/otp',
        params: { challengeId: result.challengeId, phone: result.phone, channel: result.channel, devCode: result.devCode ?? '' },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const social = async (provider: 'google' | 'x') => {
    setSocialLoading(provider);
    setError('');
    try {
      const result = await api.auth.social(provider);
      if (result.session) {
        setSession(result.session);
        if (result.needsPhone) {
          router.push({ pathname: '/personal-info', params: { social: '1', mode: 'phone' } });
        } else {
          router.replace('/(tabs)/home');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSocialLoading(null);
    }
  };

  const guest = async () => {
    const session = await api.auth.signInAsGuest();
    setGuest(session);
    router.replace('/(tabs)/home');
  };

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={['#7A4218', '#2A1009']} style={StyleSheet.absoluteFill} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      
        refreshControl={refreshControl}
      >
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
          <ArrowLeft size={20} color="#FFFBF5" />
        </Pressable>
        <View style={{ alignItems: 'center', marginTop: 18, marginBottom: 26 }}>
          <Text style={styles.brand}>Twin Cakery</Text>
        </View>

        <Card style={{ backgroundColor: theme.surface, padding: 20 }}>
          <Text style={[styles.title, { color: theme.text }]}>Enter your phone number</Text>
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 6, marginBottom: 18 }}>
            We will send you a 4-digit code to verify your number.
          </Text>

          <View style={[styles.phoneRow, { backgroundColor: theme.bg, borderColor: error ? theme.danger : theme.border }]}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>+256</Text>
            <View style={{ width: 1, height: 24, backgroundColor: theme.border }} />
            <TextInput
              value={phone}
              onChangeText={(text) => setPhone(text.replace(/[^\d\s]/g, ''))}
              placeholder="758 461 389"
              placeholderTextColor={theme.textMuted}
              keyboardType="phone-pad"
              autoComplete="tel"
              style={{ flex: 1, color: theme.text, fontSize: 17, paddingVertical: 4 }}
            />
          </View>
          {error ? <Text style={{ color: theme.danger, marginTop: 8, fontSize: 13 }}>{error}</Text> : null}

          <View style={{ marginTop: 12 }}>
            <ToggleRow
              title="Send code via WhatsApp"
              subtitle={whatsapp ? 'WhatsApp will be used' : 'SMS will be used by default'}
              value={whatsapp}
              onChange={setWhatsapp}
            />
          </View>

          <View style={{ marginTop: 14 }}>
            <Btn label="Next" onPress={submit} loading={loading} />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: 12 }}>
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </Text>
        </Card>

        <Text style={[styles.or, { color: '#FFFBF5' }]}>or continue with</Text>
        <View style={{ gap: 10 }}>
          <SocialButton label="Continue with Google" provider="google" loading={socialLoading === 'google'} onPress={() => social('google')} />
          <SocialButton label="Continue with X" provider="x" loading={socialLoading === 'x'} onPress={() => social('x')} />
        </View>

        <View style={{ flex: 1 }} />
        <Pressable onPress={guest} style={{ marginTop: 26, alignSelf: 'center' }}>
          <Text style={{ color: '#FFFBF5', fontStyle: 'italic', fontSize: 15 }}>Skip, Continue as guest</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function SocialButton({ label, provider, onPress, loading }: { label: string; provider: 'google' | 'x'; onPress: () => void; loading: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={loading} style={styles.social}>
      {loading ? (
        <ActivityIndicator color="#2A1009" />
      ) : (
        <>
          <Text style={styles.socialGlyph}>{provider === 'google' ? 'G' : '𝕏'}</Text>
          <Text style={styles.socialText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#FFFBF5', fontSize: 28, fontWeight: '800', letterSpacing: 0.5 },
  title: { fontSize: 18, fontWeight: '800', textAlign: 'center', letterSpacing: 0.6 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 14 },
  or: { textAlign: 'center', marginVertical: 18, opacity: 0.85, fontSize: 13, letterSpacing: 0.5 },
  social: { height: 52, borderRadius: 999, backgroundColor: '#FFFBF5', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  socialGlyph: { fontSize: 18, fontWeight: '800', color: '#2A1009' },
  socialText: { color: '#2A1009', fontWeight: '700', fontSize: 15 },
});
