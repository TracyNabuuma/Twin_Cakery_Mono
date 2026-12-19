import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { InventoryItem } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Card, Chip, EmptyState, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

type Filter = 'all' | 'ingredient' | 'packaging' | 'finished_good';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'ingredient', label: 'Ingredients' },
  { value: 'packaging', label: 'Packaging' },
  { value: 'finished_good', label: 'Finished goods' },
];

export default function StockScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'stock.view')) {
      setLoaded(true);
      return;
    }
    setItems(await api.ops.inventory(staff));
    setLoaded(true);
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(
    () => items.filter((item) => (filter === 'all' ? true : item.category === filter)),
    [items, filter],
  );

  if (!staff || !can(staff, 'stock.view')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
          <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>Stock</Text>
        </View>
        <EmptyState title="No stock access" body="Your role does not include stock." />
      </View>
    );
  }

  const lowCount = items.filter((i) => i.quantityOnHand <= i.reorderLevel).length;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', flex: 1 }}>Stock</Text>
        {lowCount > 0 ? <StatusPill label={`${lowCount} low`} tone="danger" /> : null}
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
          {FILTERS.map((option) => (
            <Chip key={option.value} label={option.label} selected={filter === option.value} onPress={() => setFilter(option.value)} />
          ))}
        </ScrollView>

        {loaded && filtered.length === 0 ? (
          <EmptyState title="Nothing in this category" body="Stock items appear here as they are added in the operations center." />
        ) : (
          filtered.map((item) => {
            const low = item.quantityOnHand <= item.reorderLevel;
            return (
              <Pressable key={item.id} onPress={() => router.push(`/stock/${item.id}`)}>
                <Card style={{ marginBottom: 10, borderColor: low ? theme.danger : theme.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '700' }}>{item.name}</Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                        {item.sku} · {item.category.replace('_', ' ')} · reorder at {item.reorderLevel} {item.unit}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: low ? theme.danger : theme.text, fontWeight: '800', fontSize: 18 }}>
                        {item.quantityOnHand}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>{item.unit}</Text>
                    </View>
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
});
