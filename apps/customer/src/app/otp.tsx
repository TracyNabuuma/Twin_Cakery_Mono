import { useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { useTheme } from '@twin-cakery/theme/native';
import { CodeInput } from '@/components/CodeInput';
import { Card, Toast } from '@/components/ui';
import { useSession } from '@/store/session';

export default function OtpScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ challengeId: string; phone: string; channel: string; devCode?: string; mode?: string }>();
  const setSession = useSession((s) => s.setSession);
  const [challengeId, setChallengeId] = useState(String(params.challengeId ?? ''));
  const [channel, setChannel] = useState(params.channel === 'whatsapp' ? 'whatsapp' : 'sms');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const submittedRef = useRef(false);

  const phone = String(params.phone ?? '');
  const masked = phone ? `${phone.slice(0, 7)} ••• ${phone.slice(-3)}` : 'your number';

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const verify = async (value: string) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      if (params.mode === 'verify-phone') {
        const session = await api.auth.verifyPhone(challengeId, value, { firstName: '', lastName: '', email: '' });
        setSession(session);
        setVerified(true);
        setTimeout(() => router.replace('/(tabs)/home'), 700);
        return;
      }
      const result = await api.auth.verifyOtp(challengeId, value);
      if (result.session) {
        setSession(result.session);
        setVerified(true);
        setTimeout(() => router.replace(result.isNewUser ? '/service-type' : '/(tabs)/home'), 700);
      } else if (result.signupToken) {
        setVerified(true);
        setTimeout(() => router.push({ pathname: '/personal-info', params: { signupToken: result.signupToken, phone } }), 300);
      }
    } catch (err) {
      submittedRef.current = false;
      setCode('');
      setError(err instanceof Error ? err.message : 'Could not verify the code.');
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async (via: 'sms' | 'whatsapp') => {
    setError('');
    try {
      const result = await api.auth.requestOtp(phone, via);
      setChallengeId(result.challengeId);
      setChannel(result.channel);
      setSeconds(result.resendAfter);
      setCode('');
      submittedRef.current = false;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend the code.');
    }
  };

  if (verified) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={[styles.check, { backgroundColor: theme.success }]}>
          <Text style={{ color: '#FFFFFF', fontSize: 34, fontWeight: '800' }}>✓</Text>
        </View>
        <Text style={{ color: theme.text, fontSize: 22, fontWeight: '800', marginTop: 16 }}>Number verified</Text>
        <Text style={{ color: theme.textMuted, marginTop: 6 }}>You are all set.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 20 }}
      keyboardShouldPersistTaps="handled"
    
      refreshControl={refreshControl}
    >
      <Text style={[styles.title, { color: theme.text }]}>Enter the code</Text>
      <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 8, marginBottom: 24 }}>
        We sent a 4-digit code {channel === 'whatsapp' ? 'on WhatsApp' : 'by SMS'} to {masked}.
      </Text>
      <Card>
        <CodeInput
          value={code}
          onChangeText={(text) => {
            setCode(text);
            setError('');
          }}
          onComplete={verify}
          error={error}
        />
        {submitting ? <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 12 }}>Verifying…</Text> : null}
        {params.devCode ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 12, fontSize: 12 }}>
            Demo stub code: {params.devCode}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 20 }}>
          {seconds > 0 ? (
            <Text style={{ color: theme.textMuted }}>Resend in {seconds}s</Text>
          ) : (
            <Pressable onPress={() => resend(channel === 'whatsapp' ? 'whatsapp' : 'sms')}>
              <Text style={{ color: theme.accentText, fontWeight: '700' }}>Resend</Text>
            </Pressable>
          )}
          {channel === 'whatsapp' ? (
            <Pressable onPress={() => resend('sms')}>
              <Text style={{ color: theme.accentText, fontWeight: '700' }}>Receive via SMS</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => resend('whatsapp')}>
              <Text style={{ color: theme.accentText, fontWeight: '700' }}>Receive via WhatsApp</Text>
            </Pressable>
          )}
        </View>
      </Card>
      <Pressable onPress={() => router.back()} style={{ marginTop: 20, alignSelf: 'center' }}>
        <Text style={{ color: theme.textMuted }}>Wrong number? Go back</Text>
      </Pressable>
      {verified ? <Toast message="Number verified" /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  check: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
});
