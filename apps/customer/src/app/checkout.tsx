import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { formatSchedule, formatUGX, type PayMethod } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, Chip, Field, Toast } from '@/components/ui';
import { linesToInputs, useCart } from '@/store/cart';
import { useSession } from '@/store/session';
import { useCartQuote } from './cart';

const METHODS: { value: PayMethod; label: string; note: string }[] = [
  { value: 'mtn_momo', label: 'MTN MoMo', note: 'Approve the prompt on your phone' },
  { value: 'airtel_money', label: 'Airtel Money', note: 'Approve the prompt on your phone' },
  { value: 'visa', label: 'Visa card', note: 'Pay on Pesapal (test simulator)' },
  { value: 'cash', label: 'Cash on delivery', note: 'Ready-stock orders only' },
];

export default function CheckoutScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const session = useSession((s) => s.session);
  const { quote, error, buildInput } = useCartQuote();

  const [promoDraft, setPromoDraft] = useState(cart.promoCode);
  const [giftDraft, setGiftDraft] = useState(cart.giftCardCode);
  const [pointsDraft, setPointsDraft] = useState(String(cart.redeemPoints || ''));
  const [method, setMethod] = useState<PayMethod>('mtn_momo');
  const [kind, setKind] = useState<'full' | 'deposit'>('full');
  const [paying, setPaying] = useState(false);
  const [status, setStatus] = useState('');
  const [formError, setFormError] = useState('');
  const [placed, setPlaced] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setStatus(''), 4000);
    return () => clearTimeout(timer);
  }, [status]);

  useFocusEffect(
    useCallback(() => {
      if (cart.lines.length === 0 && !placed) router.replace('/cart');
    }, [cart.lines.length, placed]),
  );
  useFocusEffect(
    useCallback(() => {
      if (cart.lines.length === 0 && !placed) router.replace('/cart');
    }, [cart.lines.length, placed]),
  );

  const applyPromo = () => cart.setPromoCode(promoDraft.trim());
  const applyGift = async () => {
    const code = giftDraft.trim();
    if (!code) {
      cart.setGiftCardCode('');
      return;
    }
    const card = await api.rewards.checkGiftCard(code);
    if (!card) {
      setFormError('That gift card code is not valid or has no balance.');
      return;
    }
    setFormError('');
    cart.setGiftCardCode(card.code);
  };
  const applyPoints = () => {
    const n = Number(pointsDraft.replace(/\D/g, ''));
    cart.setRedeemPoints(Number.isFinite(n) && n >= 100 ? n : 0);
  };

  const pay = async () => {
    if (!quote) return;
    setFormError('');
    if (cart.fulfilment === 'delivery' && !cart.addressId) {
      setFormError('Choose a delivery address first (Change next to Delivery).');
      return;
    }
    if (method === 'cash' && (!quote.allowsCashOnDelivery || cart.fulfilment === 'pickup')) {
      setFormError('Cash on delivery is only available when every item is ready stock.');
      return;
    }
    if (kind === 'deposit' && !quote.allowsDeposit) {
      setFormError('Ready-stock orders are paid in full.');
      return;
    }

    setPaying(true);
    try {
      const input = buildInput();
      const idempotency = `order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setStatus('Placing your order…');
      const order = await api.orders.place(input, idempotency);
      if (!order) {
        setFormError('Could not place your order right now.');
        setStatus('');
        setPaying(false);
        return;
      }

      if (method === 'cash') {
        await api.payments.start(order.id, { method: 'cash', kind: 'full' }, `pay-${order.id}`);
        cart.clear();
        setPlaced(true);
        router.replace({ pathname: '/orders/[id]', params: { id: order.id, placed: '1' } });
        return;
      }

      setStatus('Starting payment…');
      const intent = await api.payments.start(
        order.id,
        { method, kind: kind === 'deposit' ? 'deposit' : 'full' },
        `pay-${order.id}-${kind}`,
      );
      setStatus('Waiting for payment confirmation…');
      for (let attempt = 0; attempt < 25; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        const polled = await api.payments.poll(intent.id);
        if (polled.status === 'paid') {
          cart.clear();
          setPlaced(true);
          router.replace({ pathname: '/orders/[id]', params: { id: order.id, placed: '1' } });
          return;
        }
        if (polled.status === 'failed') throw new Error(polled.failureReason ?? 'Payment failed.');
      }
      throw new Error('Payment is still pending. Check the order in your Reorder tab.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not place your order.');
      setStatus('');
    } finally {
      setPaying(false);
    }
  };

  if (!quote) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, padding: 24, justifyContent: 'center' }}>
        <Text style={{ color: theme.text, textAlign: 'center' }}>{error || 'Loading your order…'}</Text>
        <Btn label="Back to order" onPress={() => router.back()} style={{ marginTop: 16 }} />
      </View>
    );
  }
  useEffect(() => {
    if (placed) {
      router.replace({ pathname: '/orders/[id]', params: { id: cart.lines[0]?.productId ?? '', placed: '1' } });
    }
  }, [placed, cart.lines]);

  const payLabel = method === 'cash'
    ? 'Place order · Pay cash on delivery'
    : `Pay ${formatUGX(kind === 'deposit' ? quote.depositDue : quote.total)}`;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 130, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Text style={{ color: theme.text, fontSize: 26, fontWeight: '800' }}>Confirm & Pay</Text>
        <Text style={{ color: theme.textMuted, marginTop: 4, marginBottom: 14 }}>Review your details before paying.</Text>

        <Card style={{ marginBottom: 12 }}>
          <Row label={cart.fulfilment === 'pickup' ? 'Pickup' : cart.fulfilment === 'car' ? 'Bring to my car' : 'Delivery'} value={cart.scheduledFor ? formatSchedule(cart.scheduledFor) : 'Today, ASAP'} onChange={() => router.push('/schedule')} />
        </Card>

        <Card style={{ marginBottom: 12 }}>
          {quote.lines.map((line) => (
            <View key={line.key} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>{line.quantity} × {line.productName}</Text>
                {line.optionLabels.length > 0 ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>{line.optionLabels.join(' · ')}</Text> : null}
              </View>
              <Text style={{ color: theme.text, fontWeight: '600' }}>{formatUGX(line.lineTotal)}</Text>
            </View>
          ))}
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />
          <Line label="Subtotal" value={formatUGX(quote.subtotal)} />
          {quote.discount > 0 ? <Line label="Promo discount" value={`− ${formatUGX(quote.discount)}`} /> : null}
          {quote.giftCardApplied > 0 ? <Line label="Gift card" value={`− ${formatUGX(quote.giftCardApplied)}`} /> : null}
          {quote.pointsDiscount > 0 ? <Line label="Points" value={`− ${formatUGX(quote.pointsDiscount)}`} /> : null}
          <Line label="Delivery" value={cart.fulfilment === 'pickup' ? 'Free' : formatUGX(quote.deliveryFee)} />
          <Line label="Total" value={formatUGX(quote.total)} bold />
        </Card>

        <Card style={{ marginBottom: 12, gap: 10 }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>Promo & rewards</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label="Promo code" value={promoDraft} onChangeText={setPromoDraft} placeholder="SWEET10" autoCapitalize="characters" />
            </View>
            <Btn label="Apply" variant="outline" small onPress={applyPromo} />
          </View>
          {cart.promoCode ? (
            <Text style={{ color: quote.promoValid ? theme.success : theme.danger, fontSize: 12 }}>
              {quote.promoMessage ?? (quote.promoValid ? 'Promo applied' : 'Promo not valid')}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label="Gift card code" value={giftDraft} onChangeText={setGiftDraft} placeholder="TC-GIFT-50K" autoCapitalize="characters" />
            </View>
            <Btn label="Apply" variant="outline" small onPress={applyGift} />
          </View>
          {session && session.user.id !== 'cust-guest' ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field label={`Redeem points (balance ${session.user.points ?? 0})`} value={pointsDraft} onChangeText={setPointsDraft} keyboardType="number-pad" placeholder="Min 100 points" />
              </View>
              <Btn label="Apply" variant="outline" small onPress={applyPoints} />
            </View>
          ) : null}
        </Card>

        <Card style={{ marginBottom: 12, gap: 8 }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>Payment method</Text>
          {METHODS.map((option) => {
            const disabled = option.value === 'cash' && !quote.allowsCashOnDelivery;
            const active = method === option.value;
            return (
              <Pressable
                key={option.value}
                disabled={disabled}
                onPress={() => setMethod(option.value)}
                style={[
                  styles.method,
                  { borderColor: active ? theme.primary : theme.border, backgroundColor: active ? theme.header : theme.surface, opacity: disabled ? 0.45 : 1 },
                ]}
              >
                <View style={[styles.radio, { borderColor: active ? theme.primary : theme.border }]}>
                  {active ? <View style={[styles.radioDot, { backgroundColor: theme.primary }]} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{option.label}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {option.value === 'cash' && !quote.allowsCashOnDelivery ? 'Unavailable: your order has made-to-order items' : option.note}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          {quote.allowsDeposit && method !== 'cash' ? (
            <View style={{ marginTop: 4 }}>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 6 }}>
                Custom and large cakes can take a deposit (min 30%, at least UGX 20,000). The balance is due before dispatch.
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip label={`Pay in full · ${formatUGX(quote.total)}`} selected={kind === 'full'} onPress={() => setKind('full')} />
                <Chip label={`Deposit · ${formatUGX(quote.depositDue)}`} selected={kind === 'deposit'} onPress={() => setKind('deposit')} />
              </View>
            </View>
          ) : null}
        </Card>

        <Card style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 4 }}>Cancellation policy</Text>
          <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 19 }}>
            You can cancel for free any time before baking starts. Once we start baking, a manager reviews cancellation requests and deposits may not be refundable.
          </Text>
        </Card>

        {formError ? <Text style={{ color: theme.danger, marginBottom: 8 }}>{formError}</Text> : null}
      </ScrollView>

      <View style={[styles.sticky, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + 10 }]}>
        {status && paying ? <Text style={{ color: theme.textMuted, marginBottom: 6, textAlign: 'center' }}>{status}</Text> : null}
        <Btn label={payLabel} variant="strong" loading={paying} onPress={pay} />
      </View>
    </View>
  );
}

function Row({ label, value, onChange }: { label: string; value: string; onChange: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>{label}</Text>
        <Text style={{ color: theme.text, fontWeight: '700' }}>{value}</Text>
      </View>
      <Pressable onPress={onChange}>
        <Text style={{ color: theme.accentText, fontWeight: '700' }}>Change</Text>
      </Pressable>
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
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, padding: 12 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
});
