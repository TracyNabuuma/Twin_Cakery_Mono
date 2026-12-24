import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { formatUGX, optionPrice, type Product } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { stockLabel } from '@/components/ProductCard';
import { ProductGallery } from '@/components/ProductGallery';
import { Btn, Chip, EmptyState, Stepper, Toast } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useCart } from '@/store/cart';
import { getCachedProduct, setCachedProduct } from '@/lib/catalogueCache';

export default function ProductScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const add = useCart((s) => s.add);
  const [product, setProduct] = useState<Product | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [toast, setToast] = useState(false);

  const load = useCallback(async (_opts?: { silent?: boolean }) => {
    if (!product) {
      const cached = await getCachedProduct(String(params.id));
      if (cached) {
        setProduct((prev) => {
          if (prev) return prev;
          const defaults: Record<string, string[]> = {};
          for (const group of cached.optionGroups) {
            if (group.mandatory && group.kind === 'single' && group.choices[0]) defaults[group.id] = [group.choices[0].id];
            else defaults[group.id] = [];
          }
          setSelected(defaults);
          return cached;
        });
        setLoaded(true);
      }
    }
    const p = await api.catalogue.get(String(params.id));
    setProduct((prev) => {
      // Set default option selections only on first load for this product.
      if (p && prev?.id !== p.id) {
        const defaults: Record<string, string[]> = {};
        for (const group of p.optionGroups) {
          if (group.mandatory && group.kind === 'single' && group.choices[0]) defaults[group.id] = [group.choices[0].id];
          else defaults[group.id] = [];
        }
        setSelected(defaults);
      }
      return p;
    });
    setLoaded(true);
    if (p) void setCachedProduct(p);
  }, [params.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Real-time: refresh this product when catalogue data changes.
  useEffect(() => {
    const channel = supabase
      ? supabase
          .channel(`catalogue-product-${String(params.id)}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => { void load({ silent: true }); })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'option_groups' }, () => { void load({ silent: true }); })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'option_choices' }, () => { void load({ silent: true }); })
          .subscribe()
      : null;
    const poll = setInterval(() => { void load({ silent: true }); }, 5000);
    return () => {
      if (channel) supabase?.removeChannel(channel);
      clearInterval(poll);
    };
  }, [load, params.id]);

  const optionIds = useMemo(() => Object.values(selected).flat(), [selected]);
  const unitPrice = useMemo(() => (product ? optionPrice(product, optionIds).unitPrice : 0), [product, optionIds]);
  const missingMandatory = useMemo(
    () => (product ? product.optionGroups.some((g) => g.mandatory && (selected[g.id]?.length ?? 0) === 0) : false),
    [product, selected],
  );

  if (loaded && !product) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Product" />
        <EmptyState title="Product not found" body="It may have been removed from the menu." actionLabel="Back to menu" onAction={() => router.replace('/menu')} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Product" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Loading…</Text>
      </View>
    );
  }

  const soldOut = product.fulfilment === 'stock' && product.stock !== null && product.stock <= 0;

  const toggleChoice = (groupId: string, choiceId: string, kind: 'single' | 'multi') => {
    setSelected((prev) => {
      const current = prev[groupId] ?? [];
      if (kind === 'single') return { ...prev, [groupId]: [choiceId] };
      return {
        ...prev,
        [groupId]: current.includes(choiceId) ? current.filter((id) => id !== choiceId) : [...current, choiceId],
      };
    });
  };

  const onAdd = () => {
    add(product.id, optionIds, quantity);
    setToast(true);
    setTimeout(() => setToast(false), 1500);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={product.name} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 140 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <ProductGallery images={[product.image, ...(product.images ?? [])]} label={product.name} height={220} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Menu / {product.subcategory}
          </Text>
        </View>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginTop: 6 }}>{product.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <Text style={{ color: theme.accentText, fontSize: 20, fontWeight: '800' }}>{formatUGX(unitPrice)}</Text>
          <View style={[styles.stockPill, { backgroundColor: theme.header }]}>
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>{stockLabel(product)}</Text>
          </View>
        </View>
        <Text style={{ color: theme.textMuted, marginTop: 10, lineHeight: 20 }}>{product.description}</Text>

        {product.optionGroups.map((group) => (
          <View key={group.id} style={{ marginTop: 20 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, marginBottom: 8 }}>
              {group.name}{group.mandatory ? ' *' : ' (optional)'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {group.choices.map((choice) => {
                const active = (selected[group.id] ?? []).includes(choice.id);
                const delta = choice.price ?? choice.priceDelta;
                return (
                  <Chip
                    key={choice.id}
                    label={delta ? `${choice.label} (+${formatUGX(delta)})` : choice.label}
                    selected={active}
                    onPress={() => toggleChoice(group.id, choice.id, group.kind)}
                  />
                );
              })}
            </View>
          </View>
        ))}

        <View style={{ marginTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>Quantity</Text>
          <Stepper value={quantity} onChange={setQuantity} />
        </View>
      </ScrollView>

      <View style={[styles.stickyBar, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: insets.bottom + 14 }]}>
        <Btn
          label={soldOut ? 'Sold out' : missingMandatory ? 'Choose required options' : `Add to order · ${formatUGX(unitPrice * quantity)}`}
          variant="strong"
          disabled={soldOut || missingMandatory}
          onPress={onAdd}
        />
      </View>
      {toast ? (
        <View style={{ position: 'absolute', top: 90, left: 20, right: 20, alignItems: 'center' }}>
          <Toast message="Added to your order" />
          <Pressable onPress={() => router.push('/cart')} style={{ marginTop: 8 }}>
            <Text style={{ color: theme.accentText, fontWeight: '700' }}>View order →</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stockPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  stickyBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 14, borderTopWidth: 1 },
});
