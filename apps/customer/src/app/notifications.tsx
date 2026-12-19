import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { AppNotification } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Card, EmptyState } from '@/components/ui';
import { useSession } from '@/store/session';

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const customerId = session?.user.id ?? null;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      api.notifications.list(customerId).then((list) => {
        if (!cancelled) {
          setItems(list);
          setLoaded(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [customerId]),
  );

  const open = async (notification: AppNotification) => {
    if (!notification.read) {
      await api.notifications.markRead(notification.id);
      setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)));
    }
    if (notification.link?.startsWith('/orders/')) {
      router.push(notification.link as never);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Notifications" showBack />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }} refreshControl={refreshControl}>
        {loaded && items.length === 0 ? (
          <EmptyState title="Nothing yet" body="Order updates, offers and messages will show up here." />
        ) : (
          items.map((notification) => (
            <Pressable key={notification.id} onPress={() => open(notification)}>
              <Card style={{ marginBottom: 10, borderColor: notification.read ? theme.border : theme.primary }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {!notification.read ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
                  <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>{notification.title}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                    {new Date(notification.createdAt).toLocaleTimeString('en-UG', { hour: 'numeric', minute: '2-digit' })}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>{notification.body}</Text>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = { dot: { width: 8, height: 8, borderRadius: 4 } } as const;
