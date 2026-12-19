import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { ChatThread } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Card, EmptyState, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

export default function ChatInboxScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'chat.use')) {
      setLoaded(true);
      return;
    }
    setThreads(await api.ops.staffChatThreads(staff));
    setLoaded(true);
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!staff || !can(staff, 'chat.use')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Chat" />
        <EmptyState title="No chat access" body="Your role does not include customer chat." />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Customer chat" />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
      >
        {loaded && threads.length === 0 ? (
          <EmptyState title="No conversations yet" body="Messages customers start from the app will appear here." />
        ) : (
          threads.map((thread) => (
            <Pressable
              key={thread.id}
              onPress={() => router.push(`/chat/${thread.customerId}?name=${encodeURIComponent(thread.customerName)}&threadId=${thread.id}${thread.orderId ? `&orderId=${thread.orderId}` : ''}`)}
            >
              <Card style={{ marginBottom: 10, borderColor: thread.unreadForStaff > 0 ? theme.primary : theme.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>{thread.customerName}</Text>
                  {thread.unreadForStaff > 0 ? <StatusPill label={`${thread.unreadForStaff} new`} tone="gold" /> : null}
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                  Updated {new Date(thread.updatedAt).toLocaleString('en-UG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                  {thread.orderId ? ' · linked to an order' : ''}
                </Text>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}
