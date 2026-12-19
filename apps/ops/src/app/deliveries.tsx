import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { Delivery, Staff } from '@twin-cakery/domain';
import { formatUGX } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Chip, EmptyState, Field, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

const STATUS_TONE: Record<Delivery['status'], 'neutral' | 'success' | 'danger' | 'gold'> = {
  PENDING: 'gold',
  ASSIGNED: 'neutral',
  IN_TRANSIT: 'neutral',
  DELIVERED: 'success',
  FAILED: 'danger',
};

export default function DeliveriesScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [riders, setRiders] = useState<Staff[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [failId, setFailId] = useState<string | null>(null);
  const [failReason, setFailReason] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'deliveries.view')) {
      setLoaded(true);
      return;
    }
    const [d, s] = await Promise.all([api.ops.deliveries(staff), api.ops.staff()]);
    setDeliveries(d);
    setRiders(s.filter((member) => member.role === 'rider' || member.role === 'admin' || member.role === 'production_manager'));
    setLoaded(true);
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!staff || !can(staff, 'deliveries.view')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Deliveries" />
        <EmptyState title="No delivery access" body="Your role does not include deliveries." />
      </View>
    );
  }

  const manage = can(staff, 'deliveries.manage');
  const visible = staff.role === 'rider' ? deliveries.filter((d) => d.riderId === staff.id) : deliveries;

  const run = async (delivery: Delivery, fn: () => Promise<unknown>, success: string) => {
    setBusyId(delivery.id);
    setMessage('');
    try {
      await fn();
      await load();
      setMessage(success);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={staff.role === 'rider' ? 'My deliveries' : 'Deliveries'} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
      >
        {message ? <Text style={{ color: theme.accentText, fontWeight: '700', marginBottom: 10 }}>{message}</Text> : null}
        {loaded && visible.length === 0 ? (
          <EmptyState title="No deliveries" body="Delivery jobs appear once an order is marked ready for delivery." />
        ) : (
          visible.map((delivery) => (
            <Card key={delivery.id} style={{ marginBottom: 10, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable style={{ flex: 1 }} onPress={() => router.push(`/orders/${delivery.orderId}`)}>
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }}>{delivery.orderNumber}</Text>
                </Pressable>
                <StatusPill label={delivery.status.replace('_', ' ')} tone={STATUS_TONE[delivery.status]} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>{delivery.addressLine}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                Rider: {delivery.riderName ?? 'Unassigned'} · Fee {formatUGX(delivery.fee)}
              </Text>

              {manage && delivery.status !== 'DELIVERED' && delivery.status !== 'IN_TRANSIT' ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {riders.map((rider) => (
                    <Chip
                      key={rider.id}
                      label={rider.name.split(' ')[0] ?? rider.name}
                      selected={delivery.riderId === rider.id}
                      onPress={() => run(delivery, () => api.ops.assignRider(delivery.id, rider.id, staff.id), `Assigned to ${rider.name}.`)}
                    />
                  ))}
                </View>
              ) : null}

              {manage ? (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {(delivery.status === 'ASSIGNED' || delivery.status === 'PENDING') ? (
                    <Btn
                      label="Dispatch"
                      small
                      loading={busyId === delivery.id}
                      disabled={!delivery.riderId}
                      onPress={() => run(delivery, () => api.ops.dispatchDelivery(delivery.id, staff.id), `${delivery.orderNumber} is on the way.`)}
                    />
                  ) : null}
                  {delivery.status === 'IN_TRANSIT' || delivery.status === 'ASSIGNED' ? (
                    <Btn
                      label="Delivered"
                      variant="strong"
                      small
                      loading={busyId === delivery.id}
                      onPress={() => run(delivery, () => api.ops.completeDelivery(delivery.id, staff.id), `${delivery.orderNumber} delivered.`)}
                    />
                  ) : null}
                  {delivery.status !== 'DELIVERED' && delivery.status !== 'FAILED' ? (
                    <Btn label="Failed…" variant="outline" small onPress={() => { setFailId(delivery.id); setFailReason(''); }} />
                  ) : null}
                </View>
              ) : null}

              {failId === delivery.id ? (
                <View style={{ gap: 8 }}>
                  <Field label="Why did it fail?" value={failReason} onChangeText={setFailReason} placeholder="e.g. customer unreachable" />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Btn
                      label="Confirm failed"
                      variant="danger"
                      small
                      loading={busyId === delivery.id}
                      onPress={async () => {
                        await run(delivery, () => api.ops.failDelivery(delivery.id, staff.id, failReason || 'Delivery failed'), 'Returned to ready for delivery.');
                        setFailId(null);
                      }}
                      style={{ flex: 1 }}
                    />
                    <Btn label="Cancel" variant="outline" small onPress={() => setFailId(null)} style={{ flex: 1 }} />
                  </View>
                </View>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
