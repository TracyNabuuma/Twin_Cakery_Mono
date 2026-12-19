import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { CartLineInput, Product } from '@twin-cakery/domain';
import { formatUGX } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, EmptyState, Field } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

type Line = { product: Product; quantity: number };

export default function WalkInScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      api.catalogue.list().then(setProducts).catch(() => {});
    }, []),
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.subcategory.toLowerCase().includes(q));
  }, [products, search]);

  if (!staff || !can(staff, 'orders.create')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Walk-in order" />
        <EmptyState title="No order-taking access" body="Your role does not include creating orders." />
      </View>
    );
  }

  const cartLines: CartLineInput[] = lines.map(({ product, quantity }) => ({
    productId: product.id,
    optionIds: product.optionGroups.filter((g) => g.mandatory).map((g) => g.choices[0]?.id).filter((id): id is string => Boolean(id)),
    quantity,
  }));

  const add = (product: Product) => {
    setMessage('');
    setError('');
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { product, quantity: 1 }];
    });
  };

  const changeQty = (productId: string, delta: number) => {
    setLines((prev) =>
      prev
        .map((l) => (l.product.id === productId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const create = async (accept: boolean) => {
    setMessage('');
    setError('');
    if (lines.length === 0) {
      setError('Add at least one product.');
      return;
    }
    if (customerPhone.trim() && !customerName.trim()) {
      setError('Add the customer name with their phone number.');
      return;
    }
    setBusy(true);
    try {
      const order = await api.ops.createWalkIn(
        {
          customerId: null,
          fulfilment: 'pickup',
          lines: cartLines,
          scheduledFor: null,
          note: note.trim() || undefined,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
        },
        staff.id,
      );
      if (accept) {
        await api.ops.confirm(order.id, staff.id);
      }
      setLines([]);
      setCustomerName('');
      setCustomerPhone('');
      setNote('');
      setMessage(`${order.orderNumber} created${accept ? ' and accepted' : ''} for pickup.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Walk-in / phone order" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 12 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        {message ? (
          <Card style={{ borderColor: theme.primary }}>
            <Text style={{ color: theme.accentText, fontWeight: '700' }}>{message}</Text>
            <Btn label="Open orders list" variant="outline" small onPress={() => router.replace('/(tabs)/orders')} style={{ marginTop: 10 }} />
          </Card>
        ) : null}

        <Card style={{ gap: 10 }}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Customer (optional)</Text>
          <Field label="Name" value={customerName} onChangeText={setCustomerName} placeholder="e.g. Sarah K." />
          <Field label="Phone" value={customerPhone} onChangeText={setCustomerPhone} keyboardType="phone-pad" placeholder="+256…" />
          <Field label="Order note" value={note} onChangeText={setNote} placeholder="e.g. message on cake" />
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Walk-in and phone orders are created as pickup orders. Gift-card and points redemption at the counter are not yet on this screen.
          </Text>
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Order ({lines.reduce((sum, l) => sum + l.quantity, 0)})</Text>
          {lines.length === 0 ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>No items yet. Add products from the catalogue below.</Text>
          ) : (
            lines.map(({ product, quantity }) => (
              <View key={product.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: theme.text, flex: 1, fontSize: 13 }} numberOfLines={2}>{product.name}</Text>
                <Btn label="−" variant="outline" small onPress={() => changeQty(product.id, -1)} />
                <Text style={{ color: theme.text, fontWeight: '700', width: 22, textAlign: 'center' }}>{quantity}</Text>
                <Btn label="+" variant="outline" small onPress={() => changeQty(product.id, 1)} />
              </View>
            ))
          )}
          {error ? <Text style={{ color: theme.danger, fontWeight: '600' }}>{error}</Text> : null}
          <Btn label="Create order" variant="strong" loading={busy} onPress={() => create(false)} />
          <Btn label="Create & accept order" loading={busy} onPress={() => create(true)} />
        </Card>

        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>Add products</Text>
        <Field value={search} onChangeText={setSearch} placeholder="Search cakes, snacks, drinks…" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {filtered.map((product) => (
            <Pressable key={product.id} onPress={() => add(product)} style={{ width: '48%' }}>
              <Card style={{ padding: 10 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }} numberOfLines={2}>{product.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{formatUGX(product.basePrice)}</Text>
                <Text style={{ color: theme.accentText, fontSize: 12, fontWeight: '700', marginTop: 4 }}>+ Add</Text>
              </Card>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

