import { router, usePathname } from 'expo-router';
import { ArrowLeft, Bell, ShoppingBag } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@twin-cakery/theme/native';
import { cartCount, useCart } from '@/store/cart';

export function CartButton() {
  const { theme } = useTheme();
  const lines = useCart((s) => s.lines);
  const count = cartCount(lines);
  return (
    <Pressable
      accessibilityLabel={`Cart, ${count} item${count === 1 ? '' : 's'}`}
      onPress={() => router.push('/cart')}
      style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <ShoppingBag size={20} color={theme.text} />
      {count > 0 ? (
        <View style={[styles.badge, { backgroundColor: theme.primary }]}>
          <Text style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '800' }}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Header({
  title,
  showBack = true,
  right,
  tinted = false,
}: {
  title?: string;
  showBack?: boolean;
  right?: ReactNode;
  tinted?: boolean;
}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isShopping = ['/', '/menu', '/cart'].includes(pathname) || pathname.startsWith('/product');
  return (
    <View
      style={{
        paddingTop: insets.top + 6,
        paddingBottom: 10,
        paddingHorizontal: 16,
        backgroundColor: tinted ? theme.header : theme.bg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {showBack ? (
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          accessibilityLabel="Back"
        >
          <ArrowLeft size={20} color={theme.text} />
        </Pressable>
      ) : null}
      <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700', flex: 1 }} numberOfLines={1}>
        {title ?? ''}
      </Text>
      {right}
      {isShopping && !right?.toString().includes('CartButton') ? <CartButton /> : null}
    </View>
  );
}

export function BellButton() {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      accessibilityLabel="Notifications"
      style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <Bell size={20} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});
