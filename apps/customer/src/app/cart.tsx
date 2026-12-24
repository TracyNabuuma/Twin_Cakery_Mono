import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { Pencil, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { formatUGX, formatSchedule, fulfilmentLabel, type Product } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { stockLabel } from '@/components/ProductCard';
import { Btn, EmptyState, ProductImage, Stepper } from '@/components/ui';
import { useAddresses } from '@/store/addresses';
import { linesToInputs, useCart } from '@/store/cart';
import { useSession } from '@/store/session';
import type { PlaceOrderInput, QuoteResult } from '@twin-cakery/api-client';

export function useCartQuote() {
  const cart = useCart();
  const session = useSession((s) => s.session);
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [error, setError] = useState('');

  const buildInput = useCallback(
    (overrides?: Partial<PlaceOrderInput>): PlaceOrderInput => {
      const customerId = session?.user.id ?? null;
      return {
        customerId: customerId && customerId !== 'cust-guest' ? customerId : null,
        fulfilment: cart.fulfilment,
        lines: linesToInputs(cart.lines),
        promoCode: cart.promoCode || undefined,
        giftCardCode: cart.giftCardCode || undefined,
        redeemPoints: cart.redeemPoints || undefined,
        scheduledFor: cart.scheduledFor,
        addressId: cart.addressId,
        carDetails: cart.carDetails,
        note: cart.note || undefined,
        ...overrides,
      };
    },
    [cart, session?.user.id],
  );

  const refresh = useCallback(async () => {
    if (cart.lines.length === 0) {
      setQuote(null);
      setError('');
      return;
    }
    try {
      const result = await api.orders.quote(buildInput());
      setQuote(result);
      setError('');
    } catch (err) {
      setQuote(null);
      setError(err instanceof Error ? err.message : 'Could not price your order.');
    }
  }, [buildInput, cart.lines.length]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { quote, error, refresh, buildInput };
}

function isItemUnavailableError(error: string): boolean {
  return (
    error.includes('no longer available') ||
    error.includes('product_unavailable') ||
    error.includes('was removed') ||
    error.includes('not found')
  );
}

export default function CartScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const addresses = useAddresses((s) => s.items);
  const setAddresses = useAddresses((s) => s.setItems);
  const session = useSession((s) => s.session);
  const { quote, error, refresh } = useCartQuote();
  const removeLine = useCart((s) => s.remove);
  const [products, setProducts] = useState<Product[]>([]);
  const [noteOpen, setNoteOpen] = useState(Boolean(cart.note));
  const [noteDraft, setNoteDraft] = useState(cart.note);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const list = await api.catalogue.list();
        if (!cancelled) setProducts(list);
        if (session?.user.id && session.user.id !== 'cust-guest') {
          const addrs = await api.addresses.list(session.user.id);
          if (!cancelled) setAddresses(addrs);
        }
        refresh();
      })();
      return () => {
        cancelled = true;
      };
    }, [refresh, session?.user.id, setAddresses]),
  );

  // Drop saved cart lines whose product is no longer in the catalogue, so the badge
  // and the cart screen never show items that cannot be ordered.
  useEffect(() => {
    if (products.length === 0) return;
    const known = new Set(products.map((p) => p.id));
    for (const line of cart.lines) {
      if (!known.has(line.productId)) removeLine(line.key);
    }
  }, [products, cart.lines, removeLine]);

  const address = addresses.find((a) => a.id === cart.addressId) ?? addresses[0] ?? null;
  const inCart = useMemo(() => new Set(cart.lines.map((l) => l.productId)), [cart.lines]);
  const upsell = useMemo(() => products.filter((p) => !inCart.has(p.id) && p.active && p.catalogueVisible).slice(0, 6), [products, inCart]);

  if (cart.lines.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Your order" />
        <EmptyState
          title="Your order is empty"
          body="Browse the menu and add something sweet."
          actionLabel="Browse menu"
          onAction={() => router.replace('/menu')}
        />
      </View>
    );
  }

  const fulfilmentText =
    cart.fulfilment === 'pickup'
      ? 'Pickup at Twin Cakery'
      : cart.fulfilment === 'car'
        ? `Bring to my car${cart.carDetails ? ` · ${cart.carDetails.plate}` : ''}`
        : `Delivery to ${address ? (address.labelText ?? address.label) : 'your address'}`;

  const scheduledText = cart.scheduledFor ? formatSchedule(cart.scheduledFor) : 'Today, ASAP';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Verify order" />
      <ScrollView contentContainerStyle={{ paddingBottom: 130, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Pressable
          onPress={() => router.push('/schedule')}
          style={[styles.fulfilRow, { backgroundColor: theme.header, borderColor: theme.border }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{fulfilmentText}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{scheduledText} · {fulfilmentLabel(cart.fulfilment)}</Text>
          </View>
          <Text style={{ color: theme.accentText, fontWeight: '700' }}>Change</Text>
        </Pressable>

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: theme.surface, borderColor: theme.danger }]}>
            <Text style={{ color: theme.danger, fontWeight: '700' }}>
              {isItemUnavailableError(error)
                ? 'One of the items in your order is no longer available.'
                : error}
            </Text>
            {isItemUnavailableError(error) ? (
              <>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
                  It may have been removed from the menu or sold out.
                </Text>
                <Pressable onPress={() => router.replace('/menu')} style={[styles.errorAction, { marginTop: 8 }]}>
                  <Text style={{ color: theme.primary, fontWeight: '700' }}>Keep order and browse menu</Text>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={refresh} style={[styles.errorAction, { marginTop: 8 }]}>
                <Text style={{ color: theme.primary, fontWeight: '700' }}>Try again</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {!error && cart.lines.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Your order is empty</Text>
            
            <Pressable onPress={() => router.replace('/menu')} style={[styles.errorAction, { marginTop: 8 }]}>
              <Text style={{ color: theme.primary, fontWeight: '700' }}>Browse menu</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={[styles.section, { color: theme.text }]}></Text>

        {cart.lines.map((cartLine) => {
          const line = quote?.lines.find((l) => l.key === cartLine.key);
          const product = products.find((p) => p.id === cartLine.productId);
          const productName = line?.productName ?? product?.name ?? cartLine.productId;
          const optionLabels = line?.optionLabels ?? [];
          const image = line?.image ?? product?.image ?? null;
          return (
            <View key={cartLine.key} style={[styles.itemCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 72 }}>
                  <ProductImage image={image} label={productName} height={72} rounded={12} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{productName}</Text>
                  {optionLabels.length > 0 ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                      {optionLabels.join(' · ')}
                    </Text>
                  ) : null}
                  {line ? (
                    <Text style={{ color: theme.accentText, fontWeight: '700', marginTop: 6 }}>{formatUGX(line.lineTotal)}</Text>
                  ) : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                <Pressable
                  onPress={() => cart.remove(cartLine.key)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                  accessibilityLabel="Remove item"
                >
                  <Trash2 size={16} color={theme.textMuted} />
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>Remove</Text>
                </Pressable>
                <Stepper value={cartLine.quantity} onChange={(next) => cart.setQuantity(cartLine.key, next)} />
              </View>
            </View>
          );
        })}

        <Pressable
          onPress={() => setNoteOpen((v) => !v)}
          style={[styles.noteRow, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Pencil size={16} color={theme.accentText} />
          <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }}>
            {cart.note ? cart.note : 'Add a note or message on the cake'}
          </Text>
          <Text style={{ color: theme.accentText, fontWeight: '700' }}>{noteOpen ? 'Close' : 'Add'}</Text>
        </Pressable>
        {noteOpen ? (
          <TextInput
            value={noteDraft}
            onChangeText={setNoteDraft}
            onBlur={() => cart.setOrderNote(noteDraft)}
            placeholder="e.g. Happy Birthday Amina! Write it on the cake…"
            placeholderTextColor={theme.textMuted}
            multiline
            style={[styles.noteInput, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
          />
        ) : null}
        {noteOpen && noteDraft !== cart.note ? (
          <Pressable onPress={() => cart.setOrderNote(noteDraft)} style={{ alignSelf: 'flex-end', marginTop: 6 }}>
            <Text style={{ color: theme.accentText, fontWeight: '700' }}>Save note</Text>
          </Pressable>
        ) : null}

        <Text style={[styles.section, { color: theme.text, marginTop: 22 }]}>Goes well with</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
          {upsell.map((product) => {
            const soldOut = product.fulfilment === 'stock' && product.stock !== null && product.stock <= 0;
            const requiresOptions = product.optionGroups.some((g) => g.mandatory);
            return (
              <Pressable
                key={product.id}
                onPress={() => router.push(`/product/${product.id}`)}
                style={[styles.upsellCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <ProductImage image={product.image} label={product.name} height={80} rounded={12} />
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700', marginTop: 6 }} numberOfLines={2}>
                  {product.name}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 10, marginTop: 2 }}>{stockLabel(product)}</Text>
                <Text style={{ color: theme.accentText, fontWeight: '700', fontSize: 12, marginTop: 2 }}>{formatUGX(product.basePrice)}</Text>
                <Pressable
                  disabled={soldOut}
                  onPress={(event) => {
                    event.stopPropagation?.();
                    if (requiresOptions) router.push(`/product/${product.id}`);
                    else cart.add(product.id, [], 1);
                  }}
                  style={[
                    styles.upsellAdd,
                    { backgroundColor: soldOut ? theme.border : theme.primary, opacity: soldOut ? 0.7 : 1 },
                  ]}
                >
                  <Text style={{ color: soldOut ? theme.textMuted : theme.onPrimary, fontSize: 11, fontWeight: '700' }}>
                    {soldOut ? 'Sold out' : requiresOptions ? 'Choose options' : '+ Add'}
                  </Text>
                </Pressable>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={[styles.totalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TotalRow label="Subtotal" value={formatUGX(quote?.subtotal ?? 0)} />
          {quote && quote.discount > 0 ? <TotalRow label="Discount" value={`− ${formatUGX(quote.discount)}`} tone="success" /> : null}
          {quote && quote.giftCardApplied > 0 ? <TotalRow label="Gift card" value={`− ${formatUGX(quote.giftCardApplied)}`} tone="success" /> : null}
          {quote && quote.pointsDiscount > 0 ? <TotalRow label="Points" value={`− ${formatUGX(quote.pointsDiscount)}`} tone="success" /> : null}
          <TotalRow
            label="Delivery fee"
            value={cart.fulfilment === 'pickup' ? 'Free' : formatUGX(quote?.deliveryFee ?? 0)}
          />
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />
          <TotalRow label="Total" value={formatUGX(quote?.total ?? 0)} bold />
        </View>
      </ScrollView>

      <View style={[styles.sticky, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Total</Text>
          <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>{formatUGX(quote?.total ?? 0)}</Text>
        </View>
        <Btn
          label="Checkout  →"
          variant="strong"
          disabled={!quote}
          onPress={() => router.push('/checkout')}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

function TotalRow({ label, value, bold, tone }: { label: string; value: string; bold?: boolean; tone?: 'success' }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: bold ? theme.text : theme.textMuted, fontWeight: bold ? '800' : '500', fontSize: bold ? 17 : 14 }}>{label}</Text>
      <Text style={{ color: tone === 'success' ? theme.success : theme.text, fontWeight: bold ? '800' : '600', fontSize: bold ? 17 : 14 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fulfilRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1, padding: 14, marginTop: 4, marginBottom: 12 },
  errorBox: { borderRadius: 14, borderWidth: 1, padding: 12, marginBottom: 12 },
  errorAction: { alignSelf: 'flex-start' },
  emptyBox: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 12 },
  section: { fontSize: 17, fontWeight: '700', marginBottom: 10, marginTop: 6 },
  itemCard: { borderRadius: 16, borderWidth: 1, padding: 12, marginBottom: 10 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, padding: 14, marginTop: 4 },
  noteInput: { borderRadius: 14, borderWidth: 1, padding: 12, marginTop: 8, minHeight: 80, textAlignVertical: 'top' },
  upsellCard: { width: 132, borderRadius: 16, borderWidth: 1, padding: 8 },
  upsellAdd: { marginTop: 6, borderRadius: 999, paddingVertical: 6, alignItems: 'center' },
  totalCard: { borderRadius: 16, borderWidth: 1, padding: 14, marginTop: 18 },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
});
