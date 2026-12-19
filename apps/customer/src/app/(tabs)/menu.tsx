import { Search } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { formatUGX, type Category, type Product } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { CartButton } from '@/components/Header';
import { ProductCard } from '@/components/ProductCard';
import { Chip, EmptyState } from '@/components/ui';
import { useFocusEffect, useRefreshControl } from '@/lib/refresh';

export default function MenuScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [subcategory, setSubcategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const [cats, list] = await Promise.all([api.catalogue.categories(), api.catalogue.list()]);
        if (cancelled) return;
        setCategories(cats);
        setProducts(list);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const activeCategory = categories.find((c) => c.id === categoryId) ?? null;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products
      .filter((p) => (categoryId ? p.categoryId === categoryId : true))
      .filter((p) => (subcategory ? p.subcategory === subcategory : true))
      .filter((p) =>
        term
          ? p.name.toLowerCase().includes(term) || p.description.toLowerCase().includes(term) || p.subcategory.toLowerCase().includes(term)
          : true,
      );
  }, [products, categoryId, subcategory, search]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', flex: 1 }}>Products</Text>
        <CartButton />
      </View>
      <FlatListLike refreshControl={refreshControl}>
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Search size={18} color={theme.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search the menu"
              placeholderTextColor={theme.textMuted}
              style={{ flex: 1, color: theme.text }}
            />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingTop: 14 }}>
          <Chip label="All" selected={!categoryId} onPress={() => { setCategoryId(null); setSubcategory(null); }} />
          {categories
            .filter((c) => c.id !== 'cat-custom')
            .map((category) => (
              <Chip
                key={category.id}
                label={category.name}
                selected={categoryId === category.id}
                onPress={() => {
                  setCategoryId(category.id);
                  setSubcategory(null);
                }}
              />
            ))}
        </ScrollView>

        {activeCategory && activeCategory.subcategories.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingTop: 10 }}>
            <Chip label="All" selected={!subcategory} onPress={() => setSubcategory(null)} />
            {activeCategory.subcategories.map((sub) => (
              <Chip key={sub} label={sub} selected={subcategory === sub} onPress={() => setSubcategory(sub)} />
            ))}
          </ScrollView>
        ) : null}

        {activeCategory ? (
          <Text style={{ color: theme.textMuted, paddingHorizontal: 16, paddingTop: 14, fontSize: 13 }}>
            {activeCategory.description}
          </Text>
        ) : null}

        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 28 }}>
          {filtered.length === 0 ? (
            <EmptyState title="Nothing on the shelf" body="Try a different search or category." />
          ) : (
            <View style={{ gap: 12 }}>
              {filtered.map((product) => (
                <View key={product.id} style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={{ width: 150 }}>
                    <ProductCard product={product} width={150} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{product.name}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }} numberOfLines={2}>{product.description}</Text>
                    <Text style={{ color: theme.accentText, fontWeight: '700', marginTop: 2 }}>{formatUGX(product.basePrice)}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                      {product.fulfilment === 'made_to_order' ? `Made to order · ${product.leadTimeHours}h lead time` : product.stock && product.stock > 0 ? `On the shelf · ${product.stock} left` : 'Out of stock'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </FlatListLike>
    </View>
  );
}

function FlatListLike({ children, refreshControl }: { children: React.ReactNode; refreshControl: React.ReactElement }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 46 },
  row: { flexDirection: 'row', gap: 12, borderRadius: 16, borderWidth: 1, padding: 10 },
});
