import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { STATUS_LABEL, formatSchedule, formatUGX, isTerminal, nextStatus, type Order } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Field, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

export default function OpsOrderDetail() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const staff = useStaffAuth((s) => s.staff);
  const [order, setOrder] = useState<Order | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [feeDraft, setFeeDraft] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancel, setShowCancel] = useState(false);

  const load = useCallback(async () => {
    const next = await api.orders.get(String(params.id));
    setOrder(next);
    setLoaded(true);
    if (next) setFeeDraft(String(next.deliveryFee));
  }, [params.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loaded && !order) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Order" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Order not found.</Text>
      </View>
    );
  }
  if (!order || !staff) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Order" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Loading…</Text>
      </View>
    );
  }

  const run = async (fn: () => Promise<Order>, success: string) => {
    setBusy(true);
    setMessage('');
    try {
      const updated = await fn();
      setOrder(updated);
      setFeeDraft(String(updated.deliveryFee));
      setMessage(success);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => run(() => api.ops.confirm(order.id, staff.id), 'Order accepted.');
  const advance = async () => {
    const next = nextStatus(order, order.status);
    if (!next) return;
    setBusy(true);
    setMessage('');
    try {
      const updated = await api.ops.advance(order.id, staff);
      setOrder(updated);
      setMessage(`Moved to ${STATUS_LABEL[updated.status]}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not advance the order.');
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    await run(() => api.ops.cancelOrder(order.id, staff.id, cancelReason || 'Cancelled by staff'), 'Order cancelled.');
    setShowCancel(false);
  };
  const overrideFee = async () => {
    const fee = Number(feeDraft.replace(/[^\d]/g, ''));
    await run(() => api.ops.overrideFee(order.id, fee, staff.id), 'Delivery fee updated and audit-logged.');
  };

  const next = nextStatus(order, order.status);
  const advanceLabel =
    order.status === 'AWAITING_CONFIRMATION'
      ? order.items.some((i) => i.fulfilment === 'made_to_order') ? 'Accept order' : 'Accept · mark ready'
      : next
        ? `Mark ${STATUS_LABEL[next]}`
        : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={order.orderNumber} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 12 }} refreshControl={refreshControl}>
        {message ? (
          <Card style={{ borderColor: theme.primary }}>
            <Text style={{ color: theme.accentText, fontWeight: '700' }}>{message}</Text>
          </Card>
        ) : null}

        {order.fulfilment === 'car' && order.arrivedAt && !isTerminal(order.status) ? (
          <Card style={{ backgroundColor: theme.strong, borderColor: theme.strong }}>
            <Text style={{ color: theme.onStrong, fontWeight: '800', fontSize: 16 }}>🚗 Customer has arrived</Text>
            <Text style={{ color: theme.onStrong, opacity: 0.9, marginTop: 4 }}>
              {order.carDetails ? `${order.carDetails.colour} ${order.carDetails.makeModel} · ${order.carDetails.plate}` : 'Waiting outside'}
            </Text>
            <Text style={{ color: theme.primary, fontWeight: '700', marginTop: 6 }}>Hand the order over, then mark it handed over below.</Text>
          </Card>
        ) : null}

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }}>{STATUS_LABEL[order.status]}</Text>
            <StatusPill label={order.source} />
          </View>
          <Text style={{ color: theme.textMuted, marginTop: 6 }}>
            {order.fulfilment === 'pickup' ? 'Pickup at bakery' : order.fulfilment === 'car' ? 'Bring to my car' : 'Delivery'}
            {' · '}{order.scheduledFor ? formatSchedule(order.scheduledFor) : 'ASAP'}
          </Text>
          {order.address ? (
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
              {order.address.line} · {order.address.label}
              {order.address.landmark ? ` · ${order.address.landmark}` : ''}
              {order.address.directions ? `\nDirections: ${order.address.directions}` : ''}
            </Text>
          ) : null}
          {order.carDetails ? (
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
              Car: {order.carDetails.colour} {order.carDetails.makeModel} ({order.carDetails.plate})
            </Text>
          ) : null}
          {order.note ? <Text style={{ color: theme.text, marginTop: 6 }}>Note: {order.note}</Text> : null}
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>
            Customer: {order.customerId ?? 'guest'} · Payment: {order.paymentStatus.replace('_', ' ').toLowerCase()} · Paid {formatUGX(order.amountPaid)}
          </Text>
          {order.customerId && can(staff, 'chat.use') ? (
            <Pressable
              onPress={() => router.push(`/chat/${order.customerId}?name=${encodeURIComponent(order.orderNumber)}&orderId=${order.id}`)}
              style={{ marginTop: 8 }}
            >
              <Text style={{ color: theme.accentText, fontWeight: '700' }}>💬 Message the customer about this order</Text>
            </Pressable>
          ) : null}
        </Card>

        <Card>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>Items</Text>
          {order.items.map((item) => (
            <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>{item.quantity}× {item.productName}</Text>
                {item.optionLabels.length > 0 ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.optionLabels.join(' · ')}</Text> : null}
                {item.note ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>Note: {item.note}</Text> : null}
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{item.fulfilment === 'made_to_order' ? 'Made to order' : 'Shelf stock'}</Text>
              </View>
              <Text style={{ color: theme.text }}>{formatUGX(item.lineTotal)}</Text>
            </View>
          ))}
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />
          <Line label="Subtotal" value={formatUGX(order.subtotal)} />
          {order.discount > 0 ? <Line label={`Discount${order.promoCode ? ` (${order.promoCode})` : ''}`} value={`− ${formatUGX(order.discount)}`} /> : null}
          {order.giftCardApplied ? <Line label="Gift card" value={`− ${formatUGX(order.giftCardApplied)}`} /> : null}
          <Line label="Delivery fee" value={order.deliveryFee ? formatUGX(order.deliveryFee) : 'Free'} />
          <Line label="Total" value={formatUGX(order.total)} bold />
          <Line label="Balance due" value={formatUGX(order.balanceDue)} />
        </Card>

        {order.fulfilment !== 'pickup' && can(staff, 'deliveries.manage') && !isTerminal(order.status) ? (
          <Card style={{ gap: 10 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Delivery fee override</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Zone fee is UGX {order.deliveryFee.toLocaleString('en-US')}. Overriding the fee on this order is audit-logged.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field label="Fee (UGX)" value={feeDraft} onChangeText={setFeeDraft} keyboardType="number-pad" />
              </View>
              <Btn label="Override" variant="outline" small loading={busy} onPress={overrideFee} />
            </View>
          </Card>
        ) : null}

        {order.history.length > 0 ? (
          <Card>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 8 }}>History</Text>
            {order.history.map((entry, index) => (
              <Text key={`${entry.status}-${index}`} style={{ color: theme.textMuted, fontSize: 12, marginBottom: 4 }}>
                {new Date(entry.at).toLocaleString('en-UG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {STATUS_LABEL[entry.status]} · {entry.changedBy}
                {entry.reason ? ` (${entry.reason})` : ''}
              </Text>
            ))}
          </Card>
        ) : null}

        <View style={{ gap: 10 }}>
          {order.status === 'AWAITING_CONFIRMATION' && can(staff, 'orders.confirm') && advanceLabel ? (
            <Btn label={advanceLabel} variant="strong" loading={busy} onPress={confirm} />
          ) : null}
          {order.status !== 'AWAITING_CONFIRMATION' && next && advanceLabel && can(staff, 'orders.confirm') ? (
            <Btn label={advanceLabel} variant="strong" loading={busy} onPress={advance} />
          ) : null}
          {!isTerminal(order.status) && can(staff, 'orders.confirm') ? (
            showCancel ? (
              <Card style={{ gap: 10 }}>
                <Field label="Cancellation reason" value={cancelReason} onChangeText={setCancelReason} placeholder="e.g. customer asked to cancel" />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Btn label="Confirm cancel" variant="danger" small loading={busy} onPress={cancel} style={{ flex: 1 }} />
                  <Btn label="Keep order" variant="outline" small onPress={() => setShowCancel(false)} style={{ flex: 1 }} />
                </View>
              </Card>
            ) : (
              <Btn label="Cancel order…" variant="outline" onPress={() => setShowCancel(true)} />
            )
          ) : null}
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

const styles = StyleSheet.create({});
