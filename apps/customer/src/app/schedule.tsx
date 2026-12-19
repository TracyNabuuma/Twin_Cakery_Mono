import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { Car, ShoppingBag, Truck } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import {
  availableHours,
  formatSlot,
  fulfilmentLabel,
  maxLeadTimeHours,
  nextDays,
  type Fulfilment,
  type Order,
} from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Chip, Field } from '@/components/ui';
import { useAddresses } from '@/store/addresses';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

const FULFILMENTS: { value: Fulfilment; label: string; Icon: typeof Truck }[] = [
  { value: 'delivery', label: 'Delivery', Icon: Truck },
  { value: 'pickup', label: 'Pickup', Icon: ShoppingBag },
  { value: 'car', label: 'Bring to my car', Icon: Car },
];

export default function ScheduleScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const cart = useCart();
  const addresses = useAddresses((s) => s.items);
  const setAddresses = useAddresses((s) => s.setItems);

  const [mode, setMode] = useState<'now' | 'schedule'>(cart.scheduledFor ? 'schedule' : 'now');
  const [leadHours, setLeadHours] = useState(0);
  const [dateKey, setDateKey] = useState(nextDays(1)[0]?.date ?? '');
  const [hour, setHour] = useState<number | null>(null);
  const [carMake, setCarMake] = useState(cart.carDetails?.makeModel ?? '');
  const [carColour, setCarColour] = useState(cart.carDetails?.colour ?? '');
  const [carPlate, setCarPlate] = useState(cart.carDetails?.plate ?? '');
  const [error, setError] = useState('');

  const days = useMemo(() => nextDays(14), []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const products = await api.catalogue.list();
        const byId = new Map(products.map((p) => [p.id, p]));
        const lines = cart.lines.map((line) => byId.get(line.productId)).filter((p): p is NonNullable<typeof p> => Boolean(p));
        const lead = maxLeadTimeHours(lines.map((p) => ({ fulfilment: p.fulfilment, leadTimeHours: p.leadTimeHours })));
        if (!cancelled) setLeadHours(lead);
        if (session?.user.id) {
          const list = await api.addresses.list(session.user.id);
          if (!cancelled) setAddresses(list);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [cart.lines, session?.user.id, setAddresses]),
  );

  const hours = useMemo(() => availableHours(dateKey, leadHours), [dateKey, leadHours]);
  const earliestHour = hours[0] ?? null;

  const save = () => {
    setError('');
    if (cart.fulfilment === 'delivery' && addresses.length > 0 && !cart.addressId) {
      cart.setAddressId(addresses[0]!.id);
    }
    if (cart.fulfilment === 'car') {
      if (!carMake.trim() || !carPlate.trim()) {
        setError('Add your car make and number plate so we can find you.');
        return;
      }
      cart.setCarDetails({ makeModel: carMake.trim(), colour: carColour.trim(), plate: carPlate.trim().toUpperCase() });
    }
    if (mode === 'schedule') {
      const chosenHour = hour ?? earliestHour;
      if (chosenHour === null) {
        setError('Pick a day and time for your order.');
        return;
      }
      const [y, m, d] = dateKey.split('-').map(Number);
      const when = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, chosenHour, 0, 0).toISOString();
      cart.setScheduledFor(when);
    } else {
      cart.setScheduledFor(null);
    }
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="When & how" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110, gap: 18 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <View>
          <Text style={[styles.section, { color: theme.text }]}>Service type</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {FULFILMENTS.map(({ value, label, Icon }) => {
              const active = cart.fulfilment === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => cart.setFulfilment(value)}
                  style={[styles.option, { borderColor: active ? theme.primary : theme.border, backgroundColor: active ? theme.header : theme.surface }]}
                >
                  <Icon size={16} color={active ? theme.accentText : theme.textMuted} />
                  <Text style={{ color: theme.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {cart.fulfilment === 'delivery' ? (
          <View>
            <Text style={[styles.section, { color: theme.text }]}>Delivery address</Text>
            <View style={{ gap: 8, marginTop: 8 }}>
              {addresses.map((address) => {
                const active = (cart.addressId ?? addresses[0]?.id) === address.id;
                return (
                  <Pressable
                    key={address.id}
                    onPress={() => cart.setAddressId(address.id)}
                    style={[styles.address, { borderColor: active ? theme.primary : theme.border, backgroundColor: theme.surface }]}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700', textTransform: 'capitalize' }}>
                      {address.labelText ?? address.label}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{address.line}</Text>
                  </Pressable>
                );
              })}
              <Pressable onPress={() => router.push('/addresses/edit')} style={[styles.addAddress, { borderColor: theme.border }]}>
                <Text style={{ color: theme.accentText, fontWeight: '700' }}>+ Add a new address</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {cart.fulfilment === 'pickup' ? (
          <View style={[styles.noteBox, { backgroundColor: theme.header }]}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Pickup at Twin Cakery</Text>
            <Text style={{ color: theme.textMuted, marginTop: 4 }}>Kampala, Uganda · We will message you when your order is ready to collect.</Text>
          </View>
        ) : null}

        {cart.fulfilment === 'car' ? (
          <View style={{ gap: 10 }}>
            <Text style={[styles.section, { color: theme.text }]}>Car details</Text>
            <Field label="Car make & model" value={carMake} onChangeText={setCarMake} placeholder="e.g. Toyota RAV4" />
            <Field label="Colour" value={carColour} onChangeText={setCarColour} placeholder="e.g. Silver" />
            <Field label="Number plate" value={carPlate} onChangeText={setCarPlate} placeholder="e.g. UBA 123A" autoCapitalize="characters" />
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              When you arrive, tap &quot;I&apos;ve arrived&quot; on your order and we will bring your order to your car.
            </Text>
          </View>
        ) : null}

        <View>
          <Text style={[styles.section, { color: theme.text }]}>When would you like it?</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Chip label="Order now" selected={mode === 'now'} onPress={() => setMode('now')} />
            <Chip label="Schedule order" selected={mode === 'schedule'} onPress={() => setMode('schedule')} />
          </View>
          {mode === 'now' && leadHours > 0 ? (
            <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 8 }}>
              This order has made-to-order items, so we will start baking right after payment. Earliest ready about {leadHours}h from now.
            </Text>
          ) : null}
        </View>

        {mode === 'schedule' ? (
          <View style={{ gap: 12 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {days.map((day) => (
                <Pressable
                  key={day.date}
                  onPress={() => {
                    setDateKey(day.date);
                    setHour(null);
                  }}
                  style={[styles.day, { borderColor: dateKey === day.date ? theme.primary : theme.border, backgroundColor: dateKey === day.date ? theme.header : theme.surface }]}
                >
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>{day.weekday}</Text>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{day.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {hours.length === 0 ? (
                <Text style={{ color: theme.textMuted }}>No slots left on this day. Pick another day.</Text>
              ) : (
                hours.map((h) => (
                  <Chip
                    key={h}
                    label={formatSlot(dateKey, h).split(', ').slice(-1)[0] ?? `${h}:00`}
                    selected={(hour ?? earliestHour) === h}
                    onPress={() => setHour(h)}
                  />
                ))
              )}
            </View>
            {leadHours > 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                Lead time: made-to-order items need at least {leadHours} hours.
              </Text>
            ) : null}
          </View>
        ) : null}

        {error ? <Text style={{ color: theme.danger }}>{error}</Text> : null}
      </ScrollView>
      <View style={[styles.sticky, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + 10 }]}>
        <Btn label={`Save · ${fulfilmentLabel(cart.fulfilment)}`} variant="strong" onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '700' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  address: { borderWidth: 1.5, borderRadius: 14, padding: 12 },
  addAddress: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, padding: 12, alignItems: 'center' },
  noteBox: { borderRadius: 14, padding: 14 },
  day: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', minWidth: 78 },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
});
