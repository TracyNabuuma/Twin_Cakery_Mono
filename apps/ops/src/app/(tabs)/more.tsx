import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { ThemeMode } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, Chip } from '@/components/ui';
import { ROLE_LABEL, can } from '@/lib/capabilities';
import { BRAND_ANIMATION, BRAND_ANIMATION_PATH } from '@/lib/storage';
import { useStaffAuth } from '@/store/auth';

const MODES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const MAX_GIF_BYTES = 4 * 1024 * 1024;

function BrandAnimationCard() {
  const { theme } = useTheme();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const upload = async (file: File) => {
    if (file.type !== 'image/gif') {
      setMessage('Choose an animated GIF file.');
      return;
    }
    if (file.size > MAX_GIF_BYTES) {
      setMessage('Keep the GIF under 4 MB.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read that file.'));
        reader.readAsDataURL(file);
      });
      await api.admin.uploadImage(BRAND_ANIMATION_PATH, dataUrl);
      setVersion((v) => v + 1);
      setMessage('Cake-slice animation replaced. Customers see it on the next app refresh.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not upload the GIF.');
    } finally {
      setBusy(false);
    }
  };

  const replace = () => {
    if (Platform.OS !== 'web') {
      setMessage('Open the admin dashboard in a browser to replace the GIF.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/gif';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => {
      const file = input.files?.[0];
      document.body.removeChild(input);
      if (file) void upload(file);
    };
    input.click();
  };

  return (
    <Card>
      <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 4 }}>Cake-slice animation</Text>
      <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
        Shown in the customer app splash, onboarding, loading and empty states. Upload a new animated GIF to replace it.
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Image
          source={{ uri: `${BRAND_ANIMATION}?v=${version}` }}
          style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: theme.header }}
          resizeMode="contain"
        />
        <View style={{ flex: 1 }}>
          <Btn label="Replace GIF" variant="outline" small loading={busy} onPress={replace} />
          {message ? <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 8 }}>{message}</Text> : null}
        </View>
      </View>
    </Card>
  );
}

export default function OpsMoreScreen() {
  const { theme, mode, setMode } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const signOut = useStaffAuth((s) => s.signOut);

  if (!staff) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: 24, justifyContent: 'center' }}>
        <Text style={{ color: theme.textMuted, textAlign: 'center' }}>Not signed in.</Text>
      </View>
    );
  }

  const links: { label: string; route: string; show: boolean; hint?: string }[] = [
    { label: 'Deliveries & dispatch', route: '/deliveries', show: can(staff, 'deliveries.view'), hint: 'Assign riders, dispatch and complete' },
    { label: 'Custom cake requests', route: '/custom-requests', show: can(staff, 'orders.quote'), hint: 'Review requests and send quotes' },
    { label: 'Walk-in / phone order', route: '/walk-in', show: can(staff, 'orders.create'), hint: 'Take an order at the counter' },
    { label: 'Customer chat', route: '/chat', show: can(staff, 'chat.use'), hint: 'Reply to customers' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>More</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 14 }} refreshControl={refreshControl}>
        <Card>
          <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>{staff.name}</Text>
          <Text style={{ color: theme.textMuted, marginTop: 2 }}>{ROLE_LABEL[staff.role]} · {staff.phone}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 8 }}>
            Actions in this app are filtered by your role. Exact grants stay editable in the operations center.
          </Text>
        </Card>

        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {links.filter((l) => l.show).map((link, index) => (
            <Pressable
              key={link.route}
              onPress={() => router.push(link.route as never)}
              style={[styles.row, { borderTopColor: theme.border, borderTopWidth: index === 0 ? 0 : 1 }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{link.label}</Text>
                {link.hint ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>{link.hint}</Text> : null}
              </View>
              <ChevronRight size={18} color={theme.textMuted} />
            </Pressable>
          ))}
          {links.filter((l) => l.show).length === 0 ? (
            <Text style={{ color: theme.textMuted, padding: 14, fontSize: 13 }}>No extra tools for your role.</Text>
          ) : null}
        </Card>

        <Card>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 4 }}>Appearance</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>Light and dark theme.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {MODES.map((option) => (
              <Chip key={option.value} label={option.label} selected={mode === option.value} onPress={() => setMode(option.value)} />
            ))}
          </View>
        </Card>

        {can(staff, 'brand.manage') ? <BrandAnimationCard /> : null}

        <Btn
          label="Sign out"
          variant="outline"
          onPress={() => {
            signOut();
            router.replace('/login');
          }}
        />
        <Text style={{ color: theme.textMuted, fontSize: 12, textAlign: 'center' }}>Twin Cakery Operations v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
});
