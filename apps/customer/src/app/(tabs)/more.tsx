import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { Bell, ChevronRight, HelpCircle, MapPin, MessageCircle, Settings, ShoppingBag, Star } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card } from '@/components/ui';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

const ROWS: { label: string; route: string; Icon: typeof MapPin }[] = [
  { label: 'Track order', route: '/(tabs)/orders', Icon: ShoppingBag },
  { label: 'Address book', route: '/addresses', Icon: MapPin },
  { label: 'Favorites', route: '/menu', Icon: Star },
  { label: 'Chat with us', route: '/chat', Icon: MessageCircle },
  { label: 'Notifications', route: '/notifications', Icon: Bell },
  { label: 'Help & FAQs', route: '/help', Icon: HelpCircle },
  { label: 'Settings', route: '/settings', Icon: Settings },
] as const;

export default function MoreTab() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const signOut = useSession((s) => s.signOut);
  const setOrderNote = useCart((s) => s.setOrderNote);

  const signedIn = status === 'authenticated' && session;
  const name = signedIn ? `${session.user.firstName} ${session.user.lastName}`.trim() : 'Guest';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>More</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }} refreshControl={refreshControl}>
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
              <Text style={{ color: theme.onPrimary, fontWeight: '800', fontSize: 20 }}>
                {(signedIn ? session.user.firstName : 'G').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '800', fontSize: 17 }}>{name}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                {signedIn ? session.user.phone : 'Sign in to save addresses, orders and points'}
              </Text>
            </View>
          </View>
          {signedIn ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Btn label="Edit profile" variant="outline" small onPress={() => router.push('/settings')} style={{ flex: 1 }} />
              <Btn
                label="Sign out"
                variant="outline"
                small
                onPress={() => {
                  signOut();
                  setOrderNote('');
                  router.replace('/phone');
                }}
                style={{ flex: 1 }}
              />
            </View>
          ) : (
            <View style={{ marginTop: 12 }}>
              <Btn label="Sign in or create account" onPress={() => router.push('/phone')} />
            </View>
          )}
        </Card>

        <Card style={{ padding: 0, overflow: 'hidden', marginBottom: 14 }}>
          {ROWS.map(({ label, route, Icon }, index) => (
            <Pressable
              key={label}
              onPress={() => router.push(route as never)}
              style={[styles.row, { borderTopColor: theme.border, borderTopWidth: index === 0 ? 0 : 1 }]}
            >
              <Icon size={20} color={theme.accentText} />
              <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }}>{label}</Text>
              <ChevronRight size={18} color={theme.textMuted} />
            </Pressable>
          ))}
        </Card>

        <Card>
          <Pressable onPress={() => router.push('/custom')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 22 }}>🎂</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>Request a custom cake</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>Occasions, tiers, flavours and a quote</Text>
            </View>
            <ChevronRight size={18} color={theme.textMuted} />
          </Pressable>
        </Card>

        <Text style={{ color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: 18 }}>
          Twin Cakery v1.0.0 · Baked with love in Kampala
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 15 },
});
