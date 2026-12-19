import { useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { normalizeUgandaPhone, validatePersonalInfo } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Field } from '@/components/ui';
import { useSession } from '@/store/session';

export default function PersonalInfoScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ signupToken?: string; phone?: string; mode?: string; social?: string }>();
  const session = useSession((s) => s.session);
  const setSession = useSession((s) => s.setSession);
  const socialMode = params.mode === 'phone';

  const [firstName, setFirstName] = useState(session?.user.firstName && session.user.firstName !== 'Demo' ? session.user.firstName : '');
  const [lastName, setLastName] = useState(session?.user.lastName && session.user.lastName !== 'Google' && session.user.lastName !== 'X User' ? session.user.lastName : '');
  const [email, setEmail] = useState(session?.user.email?.includes('@example.com') && socialMode ? '' : session?.user.email ?? '');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [topError, setTopError] = useState('');

  const submit = async () => {
    setTopError('');
    if (socialMode) {
      const normalized = normalizeUgandaPhone(phone);
      if (!normalized) {
        setErrors({ phone: 'Enter a valid Ugandan phone number, e.g. 758 461 389.' });
        return;
      }
      if (!session) return;
      setLoading(true);
      try {
        const result = await api.auth.completePhone(session.token, normalized, 'sms');
        router.push({
          pathname: '/otp',
          params: { challengeId: result.challengeId, phone: result.phone, channel: result.channel, mode: 'verify-phone', devCode: result.devCode ?? '' },
        });
      } catch (err) {
        setTopError(err instanceof Error ? err.message : 'Could not send the code.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const nextErrors = validatePersonalInfo({ firstName, lastName, email, dateOfBirth: dob || undefined });
    setErrors(nextErrors as Record<string, string>);
    if (Object.keys(nextErrors).length > 0) return;
    if (!params.signupToken) {
      setTopError('Your sign-up session expired. Please verify your phone again.');
      return;
    }
    setLoading(true);
    try {
      const created = await api.auth.createProfile(params.signupToken, {
        firstName, lastName, email, dateOfBirth: dob || undefined,
      });
      setSession(created);
      router.replace('/service-type');
    } catch (err) {
      setTopError(err instanceof Error ? err.message : 'Could not create your account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24, paddingHorizontal: 20 }}
      keyboardShouldPersistTaps="handled"
    
      refreshControl={refreshControl}
    >
      <Text style={[styles.title, { color: theme.text }]}>{socialMode ? 'Add your phone number' : 'Personal info'}</Text>
      <Text style={{ color: theme.textMuted, marginTop: 6, marginBottom: 22 }}>
        {socialMode ? 'We use your number to confirm orders and delivery updates.' : 'Tell us a little about you.'}
      </Text>

      {socialMode && session ? (
        <View style={{ marginBottom: 16 }}>
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>Signed in as</Text>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>
            {[session.user.firstName, session.user.lastName].filter(Boolean).join(' ')} · {session.user.email}
          </Text>
        </View>
      ) : (
        <>
          <View style={{ gap: 14 }}>
            <Field label="First name" value={firstName} onChangeText={setFirstName} error={errors.firstName} autoCapitalize="words" />
            <Field label="Last name" value={lastName} onChangeText={setLastName} error={errors.lastName} autoCapitalize="words" />
            <Field label="Email" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" />
            <Field
              label="Date of birth (optional)"
              value={dob}
              onChangeText={setDob}
              error={errors.dateOfBirth}
              placeholder="YYYY-MM-DD"
              hint="Powers birthday treats and offers."
            />
          </View>
        </>
      )}

      {socialMode ? (
        <View style={{ marginTop: 8 }}>
          <Field
            label="Phone number"
            value={phone}
            onChangeText={(text) => setPhone(text.replace(/[^\d\s]/g, ''))}
            error={errors.phone}
            placeholder="758 461 389"
            keyboardType="phone-pad"
          />
        </View>
      ) : null}

      {topError ? <Text style={{ color: theme.danger, marginTop: 12 }}>{topError}</Text> : null}
      <View style={{ marginTop: 24 }}>
        <Btn label={socialMode ? 'Send code' : 'Sign up'} onPress={submit} loading={loading} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800' },
});
