import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatUGX, type Product } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { PlaceholderImage } from './ui';
import { useCart } from '@/store/cart';

export function stockLabel(product: Product): string {
  if (product.fulfilment === 'made_to_order') return `Ready in ${product.leadTimeHours} hours`;
  if (product.stock === null) return 'In stock';
  if (product.stock <= 0) return 'Out of stock';
  if (product.stock <= 3) return `Only ${product.stock} left`;
  return 'In stock';
}

export function ProductCard({ product, width = 170 }: { product: Product; width?: number }) {
  const { theme } = useTheme();
  const add = useCart((s) => s.add);
  const soldOut = product.fulfilment === 'stock' && product.stock !== null && product.stock <= 0;
  const requiresOptions = product.optionGroups.some((g) => g.mandatory);
  const discountBadge = product.tags.includes('bestseller');

  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      style={[styles.card, { width, backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <View>
        <PlaceholderImage label={product.name} height={110} />
        {discountBadge ? (
          <View style={[styles.badge, { backgroundColor: theme.primary }]}>
            <Text style={{ color: theme.onPrimary, fontSize: 10, fontWeight: '800' }}>Bestseller</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14, marginTop: 8 }} numberOfLines={2}>
        {product.name}
      </Text>
      <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>{stockLabel(product)}</Text>
      <Text style={{ color: theme.accentText, fontWeight: '700', fontSize: 14, marginTop: 4 }}>
        {formatUGX(product.basePrice)}
      </Text>
      <Pressable
        disabled={soldOut}
        onPress={(event) => {
          event.stopPropagation?.();
          if (requiresOptions) router.push(`/product/${product.id}`);
          else add(product.id, [], 1);
        }}
        style={[
          styles.addBtn,
          { backgroundColor: soldOut ? theme.border : theme.primary, opacity: soldOut ? 0.7 : 1 },
        ]}
      >
        <Text style={{ color: soldOut ? theme.textMuted : theme.onPrimary, fontWeight: '700', fontSize: 13 }}>
          {soldOut ? 'Sold out' : requiresOptions ? 'Choose options' : '+ Add'}
        </Text>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 10 },
  badge: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  addBtn: { marginTop: 8, borderRadius: 999, paddingVertical: 9, alignItems: 'center' },
});
