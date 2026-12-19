import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ThemeMode } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, Chip } from '@/components/ui';
import { ROLE_LABEL, can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

const MODES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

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

        <Btn
          label="Sign out"
          variant="outline"
          onPress={() => {
            signOut();
            router.replace('/login');
          }}
        />
        <Text style={{ color: theme.textMuted, fontSize: 12, textAlign: 'center' }}>Twin Cakery Ops v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
});
