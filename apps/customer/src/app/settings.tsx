import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { validatePersonalInfo, type ThemeMode } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Chip, Field } from '@/components/ui';
import { useSession } from '@/store/session';

const MODES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const { theme, mode, setMode } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const refreshProfile = useSession((s) => s.refreshProfile);
  const setSession = useSession((s) => s.setSession);

  const signedIn = status === 'authenticated' && session;
  const [firstName, setFirstName] = useState(session?.user.firstName ?? '');
  const [lastName, setLastName] = useState(session?.user.lastName ?? '');
  const [email, setEmail] = useState(session?.user.email ?? '');
  const [phone, setPhone] = useState(session?.user.phone ?? '');
  const [dob, setDob] = useState(session?.user.dateOfBirth ?? '');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!session) return;
    setFirstName(session.user.firstName);
    setLastName(session.user.lastName);
    setEmail(session.user.email);
    setPhone(session.user.phone);
    setDob(session.user.dateOfBirth ?? '');
  }, [session]);

  const save = async () => {
    if (!session) return;
    const errors = validatePersonalInfo({ firstName, lastName, email, dateOfBirth: dob || undefined });
    if (Object.keys(errors).length > 0) {
      setNotice(Object.values(errors)[0] ?? 'Check your details.');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const updated = await api.auth.updateProfile(session.token, {
        firstName, lastName, email, dateOfBirth: dob || undefined,
        phone: phone !== session.user.phone ? phone : undefined,
      });
      refreshProfile(updated);
      setSession({ ...session, user: updated });
      setNotice('Profile updated.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 14 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Card>
          <Text style={[styles.section, { color: theme.text }]}>Appearance</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2, marginBottom: 10 }}>
            Light and dark theme. Every screen supports both.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {MODES.map((option) => (
              <Chip key={option.value} label={option.label} selected={mode === option.value} onPress={() => setMode(option.value)} />
            ))}
          </View>
        </Card>

        {signedIn ? (
          <Card style={{ gap: 12 }}>
            <Text style={[styles.section, { color: theme.text }]}>Edit profile</Text>
            <Field label="First name" value={firstName} onChangeText={setFirstName} />
            <Field label="Last name" value={lastName} onChangeText={setLastName} />
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <Field label="Date of birth (optional)" value={dob} onChangeText={setDob} placeholder="YYYY-MM-DD" />
            {notice ? <Text style={{ color: notice.includes('updated') ? theme.success : theme.danger }}>{notice}</Text> : null}
            <Btn label="Save changes" loading={saving} onPress={save} />
          </Card>
        ) : (
          <Card>
            <Text style={[styles.section, { color: theme.text }]}>Account</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4, marginBottom: 10 }}>
              Sign in to edit your profile, view orders and collect rewards.
            </Text>
            <Btn label="Sign in" onPress={() => router.push('/phone')} />
          </Card>
        )}

        <Card>
          <Text style={[styles.section, { color: theme.text }]}>About</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
            Twin Cakery v1.0.0{'\n'}Baked with love in Kampala.
          </Text>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '700' },
});
