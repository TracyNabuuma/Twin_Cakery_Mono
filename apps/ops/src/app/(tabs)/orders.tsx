import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { STATUS_LABEL, formatSchedule, formatUGX, isTerminal, type Order } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, Chip, EmptyState, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

type Filter = 'new' | 'active' | 'done' | 'all';

function toneFor(order: Order): 'neutral' | 'success' | 'danger' | 'gold' {
  if (order.status === 'CANCELLED') return 'danger';
  if (order.status === 'AWAITING_CONFIRMATION') return 'gold';
  if (isTerminal(order.status)) return 'success';
  return 'neutral';
}

export default function OpsOrdersScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'orders.view')) {
      setLoaded(true);
      return;
    }
    setOrders(await api.ops.orders(staff));
    setLoaded(true);
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      if (filter === 'new') return order.status === 'AWAITING_CONFIRMATION';
      if (filter === 'active') return !isTerminal(order.status) && order.status !== 'AWAITING_CONFIRMATION';
      if (filter === 'done') return isTerminal(order.status);
      return true;
    });
  }, [orders, filter]);

  const confirm = async (order: Order) => {
    if (!staff) return;
    setBusyId(order.id);
    try {
      await api.ops.confirm(order.id, staff.id);
      await load();
    } finally {
      setBusyId(null);
    }
  };

  if (!staff || !can(staff, 'orders.view')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
          <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>Orders</Text>
        </View>
        <EmptyState title="No order access" body="Your role does not include viewing orders." />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', flex: 1 }}>Orders</Text>
        {can(staff, 'orders.create') ? (
          <Btn label="+ Walk-in" small onPress={() => router.push('/walk-in')} />
        ) : null}
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
          {([
            ['all', 'All'],
            ['new', 'New'],
            ['active', 'In progress'],
            ['done', 'Done'],
          ] as [Filter, string][]).map(([value, label]) => (
            <Chip key={value} label={label} selected={filter === value} onPress={() => setFilter(value)} />
          ))}
        </ScrollView>

        {loaded && filtered.length === 0 ? (
          <EmptyState title="No orders here" body="Orders from the app, website, phone and walk-ins land in this list." />
        ) : (
          filtered.map((order) => (
            <Pressable key={order.id} onPress={() => router.push(`/orders/${order.id}`)}>
              <Card style={{ marginBottom: 10, borderColor: order.arrivedAt && isTerminal(order.status) === false ? theme.primary : theme.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16, flex: 1 }}>{order.orderNumber}</Text>
                  <StatusPill label={STATUS_LABEL[order.status]} tone={toneFor(order)} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }} numberOfLines={1}>
                  {order.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                </Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {order.fulfilment === 'pickup' ? 'Pickup' : order.fulfilment === 'car' ? 'Bring to car' : 'Delivery'}
                    {' · '}
                    {order.scheduledFor ? formatSchedule(order.scheduledFor) : 'ASAP'}
                    {order.source !== 'app' ? ` · ${order.source}` : ''}
                  </Text>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{formatUGX(order.total)}</Text>
                </View>
                {order.paymentStatus !== 'PAID' ? (
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                    Payment: {order.paymentStatus.replace('_', ' ').toLowerCase()} · balance {formatUGX(order.balanceDue)}
                  </Text>
                ) : null}
                {order.arrivedAt && !isTerminal(order.status) ? (
                  <Text style={{ color: theme.accentText, fontWeight: '700', fontSize: 12, marginTop: 4 }}>
                    🚗 Customer has arrived{order.carDetails ? ` · ${order.carDetails.plate}` : ''}
                  </Text>
                ) : null}
                {order.status === 'AWAITING_CONFIRMATION' && can(staff, 'orders.confirm') ? (
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                    <Btn
                      label={order.items.some((i) => i.fulfilment === 'made_to_order') ? 'Accept order' : 'Accept · mark ready'}
                      small
                      loading={busyId === order.id}
                      onPress={() => confirm(order)}
                      style={{ flex: 1 }}
                    />
                    <Btn label="Details" variant="outline" small onPress={() => router.push(`/orders/${order.id}`)} style={{ flex: 1 }} />
                  </View>
                ) : null}
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
});
