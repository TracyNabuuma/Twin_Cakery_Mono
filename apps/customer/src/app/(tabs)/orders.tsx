import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useState } from 'react';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { STATUS_LABEL, formatSchedule, formatUGX, isTerminal, type Order } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { CartButton } from '@/components/Header';
import { Btn, Card, EmptyState } from '@/components/ui';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

export default function OrdersTab() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const addOrderItems = useCart((s) => s.addOrderItems);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const customerId = useSession.getState().session?.user.id;
      if (!customerId) {
        setOrders([]);
        setLoaded(true);
        return;
      }
      api.orders.list(customerId).then((list) => {
        if (!cancelled) {
          setOrders(list);
          setLoaded(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const active = orders.filter((o) => !isTerminal(o.status));
  const past = orders.filter((o) => isTerminal(o.status));

  const reorder = (order: Order) => {
    addOrderItems(order);
    router.push('/cart');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', flex: 1 }}>Reorder</Text>
        <CartButton />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }} refreshControl={refreshControl}>
        {!loaded ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 30 }}>Loading your orders…</Text>
        ) : orders.length === 0 ? (
          <EmptyState
            title="No orders yet"
            body={status === 'guest' ? 'Sign in to save your orders and reorder in one tap.' : 'When you place an order, it will show up here for easy reordering.'}
            actionLabel="Browse all cakes"
            onAction={() => router.push('/menu')}
          />
        ) : (
          <>
            {active.length > 0 ? (
              <>
                <Text style={[styles.section, { color: theme.text }]}>Active</Text>
                {active.map((order) => (
                  <OrderCard key={order.id} order={order} onView={() => router.push(`/orders/${order.id}`)} onReorder={() => reorder(order)} />
                ))}
              </>
            ) : null}
            {past.length > 0 ? (
              <>
                <Text style={[styles.section, { color: theme.text, marginTop: active.length > 0 ? 18 : 0 }]}>Past orders</Text>
                {past.map((order) => (
                  <OrderCard key={order.id} order={order} onView={() => router.push(`/orders/${order.id}`)} onReorder={() => reorder(order)} />
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function OrderCard({ order, onView, onReorder }: { order: Order; onView: () => void; onReorder: () => void }) {
  const { theme } = useTheme();
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: theme.text, fontWeight: '800' }}>{order.orderNumber}</Text>
        <View style={[styles.statusPill, { backgroundColor: theme.header }]}>
          <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700' }}>{STATUS_LABEL[order.status]}</Text>
        </View>
      </View>
      <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
        {new Date(order.createdAt).toLocaleDateString('en-UG', { day: 'numeric', month: 'short' })} · {order.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
      </Text>
      <Text style={{ color: theme.text, fontWeight: '700', marginTop: 6 }}>{formatUGX(order.total)}</Text>
      {order.scheduledFor ? (
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>For {formatSchedule(order.scheduledFor)}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <Btn label="View" variant="outline" small onPress={onView} style={{ flex: 1 }} />
        <Btn label="Reorder" variant="primary" small onPress={onReorder} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  section: { fontSize: 17, fontWeight: '700', marginBottom: 10 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
