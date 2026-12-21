import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import {
  CUSTOMER_TRACKING_STEPS,
  STATUS_LABEL,
  canCustomerCancel,
  currentStepIndex,
  formatSchedule,
  formatUGX,
  type Order,
} from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, ProductImage, Toast } from '@/components/ui';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

export default function OrderTrackingScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; placed?: string }>();
  const addOrderItems = useCart((s) => s.addOrderItems);
  const session = useSession((s) => s.session);
  const [order, setOrder] = useState<Order | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(params.placed ? 'Order placed! We will confirm it shortly.' : '');
  const [rating, setRating] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      api.orders.get(String(params.id)).then((o) => {
        if (!cancelled) {
          setOrder(o);
          setLoaded(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [params.id]),
  );

  if (loaded && !order) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Order" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Order not found.</Text>
      </View>
    );
  }
  if (!order) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Order" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Loading…</Text>
      </View>
    );
  }

  const stepIndex = currentStepIndex(order.status);
  const cancelled = order.status === 'CANCELLED';
  const refresh = async () => {
    const next = await api.orders.get(order.id);
    if (next) setOrder(next);
  };

  const cancel = async () => {
    if (!order.customerId) return;
    setBusy(true);
    try {
      const next = await api.orders.cancel(order.id, order.customerId);
      setOrder(next);
      setMessage('Order cancelled.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not cancel the order.');
    } finally {
      setBusy(false);
    }
  };

  const arrive = async () => {
    setBusy(true);
    try {
      const next = await api.orders.arrive(order.id);
      setOrder(next);
      setMessage('We let the team know you have arrived.');
    } finally {
      setBusy(false);
    }
  };

  const reorder = () => {
    addOrderItems(order);
    router.push('/cart');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={`Order ${order.orderNumber}`} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        {message ? (
          <View style={{ marginBottom: 12 }}>
            <Toast message={message} tone={cancelled ? 'danger' : 'success'} />
          </View>
        ) : null}

        <Card style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Status</Text>
          <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800', marginTop: 2 }}>{STATUS_LABEL[order.status]}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
            {order.fulfilment === 'pickup' ? 'Pickup' : order.fulfilment === 'car' ? 'Bring to my car' : 'Delivery'}
            {order.address ? ` · ${order.address.line}` : ''} · {order.scheduledFor ? formatSchedule(order.scheduledFor) : 'ASAP'}
          </Text>
        </Card>

        {cancelled ? null : (
          <Card style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 10 }}>Progress</Text>
            {CUSTOMER_TRACKING_STEPS.map((step, index) => {
              const done = index < stepIndex;
              const active = index === stepIndex;
              const reached = index <= stepIndex;
              if (step.key === 'on_the_way' && order.fulfilment === 'pickup') return null;
              return (
                <View key={step.key} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                  <View style={{ alignItems: 'center' }}>
                    <View style={[styles.dot, { backgroundColor: reached ? theme.primary : theme.border }]}>
                      {done ? <Text style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '800' }}>✓</Text> : null}
                    </View>
                    {index < CUSTOMER_TRACKING_STEPS.length - 1 ? (
                      <View style={[styles.line, { backgroundColor: done ? theme.primary : theme.border }]} />
                    ) : null}
                  </View>
                  <Text style={{ color: active || done ? theme.text : theme.textMuted, fontWeight: active ? '800' : '500', paddingBottom: 16 }}>
                    {step.label}
                  </Text>
                </View>
              );
            })}
          </Card>
        )}

        <Card style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>Items</Text>
          {order.items.map((item) => (
            <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <View style={{ width: 44 }}>
                <ProductImage image={item.image} label={item.productName} height={44} rounded={10} />
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>{item.quantity} × {item.productName}</Text>
                {item.optionLabels.length > 0 ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.optionLabels.join(' · ')}</Text> : null}
                {item.note ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>Note: {item.note}</Text> : null}
              </View>
              <Text style={{ color: theme.text }}>{formatUGX(item.lineTotal)}</Text>
            </View>
          ))}
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />
          <Line label="Subtotal" value={formatUGX(order.subtotal)} />
          {order.discount > 0 ? <Line label="Discount" value={`− ${formatUGX(order.discount)}`} /> : null}
          {order.giftCardApplied ? <Line label="Gift card" value={`− ${formatUGX(order.giftCardApplied)}`} /> : null}
          <Line label="Delivery" value={order.deliveryFee ? formatUGX(order.deliveryFee) : 'Free'} />
          <Line label="Total" value={formatUGX(order.total)} bold />
          <Line label="Paid" value={formatUGX(order.amountPaid)} />
          {order.balanceDue > 0 ? <Line label="Balance due" value={formatUGX(order.balanceDue)} /> : null}
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>
            Payment: {order.paymentStatus.replace('_', ' ').toLowerCase()} · {order.source}
          </Text>
        </Card>

        {order.fulfilment === 'car' && !cancelled && order.status !== 'COMPLETED_DELIVERED' ? (
          <Card style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Parked outside?</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4, marginBottom: 10 }}>
              {order.carDetails ? `${order.carDetails.colour} ${order.carDetails.makeModel} · ${order.carDetails.plate}` : 'Tap below when you arrive and we will bring your order out.'}
            </Text>
            {order.arrivedAt ? (
              <Text style={{ color: theme.success, fontWeight: '700' }}>Staff notified — we are on our way out.</Text>
            ) : (
              <Btn label="I've arrived" variant="primary" loading={busy} onPress={arrive} />
            )}
          </Card>
        ) : null}

        {order.status === 'COMPLETED_DELIVERED' ? (
          <Card style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>How was it?</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>Tap a star to rate your order.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Pressable key={star} onPress={() => setRating(star)}>
                  <Text style={{ fontSize: 28, opacity: star <= rating ? 1 : 0.25 }}>⭐</Text>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}

        <View style={{ gap: 10 }}>
          {order.customerId && canCustomerCancel(order.status) ? (
            <Btn label="Cancel order" variant="outline" loading={busy} onPress={cancel} />
          ) : null}
          <Btn
            label="Chat with us"
            variant="outline"
            onPress={() => router.push({ pathname: '/chat', params: { orderId: order.id, orderNumber: order.orderNumber } })}
          />
          {order.status === 'COMPLETED_DELIVERED' || order.status === 'CANCELLED' ? (
            <Btn label="Reorder" variant="primary" onPress={reorder} />
          ) : null}
          <Btn label="Back to home" variant="ghost" onPress={() => router.replace('/(tabs)/home')} />
        </View>
      </ScrollView>
    </View>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
      <Text style={{ color: bold ? theme.text : theme.textMuted, fontWeight: bold ? '800' : '400', fontSize: bold ? 16 : 13 }}>{label}</Text>
      <Text style={{ color: theme.text, fontWeight: bold ? '800' : '600', fontSize: bold ? 16 : 13 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, height: 18, marginVertical: 2 },
});
