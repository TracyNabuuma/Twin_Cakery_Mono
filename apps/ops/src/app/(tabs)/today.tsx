import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { OpsToday } from '@twin-cakery/api-client';
import { STATUS_LABEL, formatSchedule, formatUGX } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Card, EmptyState } from '@/components/ui';
import { ROLE_LABEL } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

export default function TodayScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [data, setData] = useState<OpsToday | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!staff) return;
    try {
      setData(await api.ops.today(staff));
    } catch {
      // keep previous data
    }
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!staff) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: 24, justifyContent: 'center' }}>
        <EmptyState title="Not signed in" body="Sign in with your staff access code." />
      </View>
    );
  }

  const stats: { label: string; value: number; route: string; tone?: 'warn' }[] = data
    ? [
        { label: 'New orders', value: data.newOrderCount, route: '/(tabs)/orders' },
        { label: 'Due today', value: data.dueToday.length, route: '/(tabs)/orders' },
        { label: 'Late orders', value: data.lateOrders.length, route: '/(tabs)/orders', tone: data.lateOrders.length ? 'warn' : undefined },
        { label: 'Low stock', value: data.lowStock.length, route: '/(tabs)/stock', tone: data.lowStock.length ? 'warn' : undefined },
        { label: 'Custom requests', value: data.newCustomRequests, route: '/custom-requests' },
        { label: 'Unread chats', value: data.unreadChats, route: '/chat' },
      ]
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>{ROLE_LABEL[staff.role]}</Text>
          <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>Today · {staff.name.split(' ')[0]}</Text>
        </View>
        <Pressable onPress={() => router.push('/chat')} style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>💬</Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
      >
        {data?.arrivedCarOrders.map((order) => (
          <Pressable key={order.id} onPress={() => router.push(`/orders/${order.id}`)}>
            <Card style={{ backgroundColor: theme.strong, borderColor: theme.strong }}>
              <Text style={{ color: theme.onStrong, fontWeight: '800', fontSize: 16 }}>🚗 Customer has arrived</Text>
              <Text style={{ color: theme.onStrong, opacity: 0.85, marginTop: 4 }}>
                {order.orderNumber}
                {order.carDetails ? ` · ${order.carDetails.colour} ${order.carDetails.makeModel} (${order.carDetails.plate})` : ''}
              </Text>
              <Text style={{ color: theme.primary, fontWeight: '700', marginTop: 6 }}>Bring it out →</Text>
            </Card>
          </Pressable>
        ))}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {stats.map((stat) => (
            <Pressable key={stat.label} onPress={() => router.push(stat.route as never)} style={{ width: '48%' }}>
              <Card style={{ borderColor: stat.tone === 'warn' ? theme.danger : theme.border }}>
                <Text style={{ color: stat.tone === 'warn' ? theme.danger : theme.text, fontSize: 28, fontWeight: '800' }}>{stat.value}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{stat.label}</Text>
              </Card>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.section, { color: theme.text }]}>Due today</Text>
        {data && data.dueToday.length === 0 ? (
          <EmptyState title="Nothing due today" body="New orders and scheduled bakes will show up here." />
        ) : (
          data?.dueToday.map((order) => (
            <Pressable key={order.id} onPress={() => router.push(`/orders/${order.id}`)}>
              <Card style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.text, fontWeight: '800' }}>{order.orderNumber}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{STATUS_LABEL[order.status]}</Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }} numberOfLines={1}>
                  {order.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                </Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {order.scheduledFor ? formatSchedule(order.scheduledFor) : 'ASAP'} · {order.fulfilment}
                  </Text>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{formatUGX(order.total)}</Text>
                </View>
              </Card>
            </Pressable>
          ))
        )}

        {data && data.lowStock.length > 0 ? (
          <>
            <Text style={[styles.section, { color: theme.text }]}>Low stock alerts</Text>
            {data.lowStock.map((item) => (
              <Pressable key={item.id} onPress={() => router.push(`/stock/${item.id}`)}>
                <Card style={{ marginBottom: 8, borderColor: theme.danger }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>{item.name}</Text>
                    <Text style={{ color: theme.danger, fontWeight: '700' }}>
                      {item.quantityOnHand} {item.unit}
                    </Text>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>Reorder level: {item.reorderLevel} {item.unit}</Text>
                </Card>
              </Pressable>
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  section: { fontSize: 18, fontWeight: '700', marginTop: 6 },
});
