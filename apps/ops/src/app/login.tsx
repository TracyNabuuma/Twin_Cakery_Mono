import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, STAFF_ACCESS_CODES } from '@twin-cakery/api-client';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, Field } from '@/components/ui';
import { ROLE_LABEL } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

const DEMO_CODES: { code: string; role: string }[] = [
  { code: 'ADMIN1', role: 'Admin / Proprietor' },
  { code: 'BAKE11', role: 'Production Manager' },
  { code: 'SALES1', role: 'Sales Manager' },
  { code: 'CARE11', role: 'Customer Service' },
  { code: 'RIDE11', role: 'Rider' },
];

export default function LoginScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const signIn = useStaffAuth((s) => s.signIn);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError('');
    if (!code.trim()) {
      setError('Enter your staff access code or phone number.');
      return;
    }
    setLoading(true);
    try {
      const result = await api.auth.staffLogin(code);
      signIn(result.token, result.staff, result.refreshToken, result.expiresAt);
      router.replace('/(tabs)/today');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 44, paddingBottom: insets.bottom + 30, paddingHorizontal: 20, flexGrow: 1 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Text style={{ color: theme.accentText, fontWeight: '700', letterSpacing: 2, fontSize: 12 }}>TWIN CAKERY OPS</Text>
        <Text style={{ color: theme.text, fontSize: 32, fontWeight: '800', marginTop: 8 }}>Staff sign in</Text>
        <Text style={{ color: theme.textMuted, marginTop: 8, marginBottom: 24 }}>
          Use your staff access code to open today&apos;s orders, production board and deliveries.
        </Text>

        <Card>
          <View style={{ gap: 14 }}>
            <Field
              label="Staff access code or phone"
              value={code}
              onChangeText={(text) => setCode(text.toUpperCase())}
              placeholder="e.g. BAKE11"
              autoCapitalize="characters"
              autoCorrect={false}
              error={error}
              onSubmitEditing={submit}
            />
            <Btn label="Sign in" variant="strong" loading={loading} onPress={submit} />
          </View>
        </Card>

        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 22, marginBottom: 8, letterSpacing: 0.4 }}>
          DEMO ACCESS CODES (STUB)
        </Text>
        <View style={{ gap: 8 }}>
          {DEMO_CODES.map((item) => (
            <Card key={item.code} style={{ paddingVertical: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text style={{ color: theme.text, fontWeight: '800', letterSpacing: 1 }}>{item.code}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.role}</Text>
                </View>
                <Btn label="Use" variant="outline" small onPress={() => setCode(item.code)} />
              </View>
            </Card>
          ))}
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 14 }}>
          {Object.keys(STAFF_ACCESS_CODES).length} roles enabled · role grants are editable in the operations center later.
          {' '}{ROLE_LABEL.admin} has full access.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({});
