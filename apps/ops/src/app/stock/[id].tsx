import { useRefreshControl } from '@/lib/refresh';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { InventoryItem } from '@twin-cakery/domain';
import { formatUGX } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Chip, Field } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

const REASONS = ['Delivery received', 'Used in production', 'Wastage', 'Stock count correction'];

export default function StockDetailScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const staff = useStaffAuth((s) => s.staff);
  const [item, setItem] = useState<InventoryItem | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<'receive' | 'deduct'>('receive');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState(REASONS[0]!);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!staff) return;
    const items = await api.ops.inventory(staff);
    setItem(items.find((i) => i.id === String(params.id)) ?? null);
    setLoaded(true);
  }, [params.id, staff]);

  useEffect(() => {
    load();
  }, [load]);

  if (loaded && !item) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Stock item" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Stock item not found.</Text>
      </View>
    );
  }
  if (!item || !staff) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Stock item" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Loading…</Text>
      </View>
    );
  }

  const low = item.quantityOnHand <= item.reorderLevel;
  const adjust = can(staff, 'stock.adjust');

  const submit = async () => {
    const qty = Number(quantity);
    setMessage('');
    setError('');
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter a quantity greater than zero.');
      return;
    }
    setBusy(true);
    try {
      const updated = await api.ops.adjustStock(item.id, mode === 'receive' ? qty : -qty, reason, staff.id);
      setItem(updated);
      setQuantity('');
      setMessage(mode === 'receive' ? 'Stock received and recorded.' : 'Stock deducted and recorded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not adjust stock.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={item.name} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 12 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Card>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.sku} · {item.category.replace('_', ' ')}</Text>
          <Text style={{ color: low ? theme.danger : theme.text, fontSize: 36, fontWeight: '800', marginTop: 4 }}>
            {item.quantityOnHand} <Text style={{ fontSize: 16, fontWeight: '600' }}>{item.unit}</Text>
          </Text>
          <Text style={{ color: low ? theme.danger : theme.textMuted, fontSize: 13 }}>
            {low ? `Low stock — reorder at ${item.reorderLevel} ${item.unit}` : `Reorder level ${item.reorderLevel} ${item.unit}`}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>Unit cost {formatUGX(item.unitCost)}</Text>
        </Card>

        {message ? <Text style={{ color: theme.accentText, fontWeight: '700' }}>{message}</Text> : null}

        {adjust ? (
          <Card style={{ gap: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Adjust stock</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Receive (+)" selected={mode === 'receive'} onPress={() => setMode('receive')} />
              <Chip label="Deduct (−)" selected={mode === 'deduct'} onPress={() => setMode('deduct')} />
            </View>
            <Field label={`Quantity (${item.unit})`} value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" error={error} placeholder="e.g. 10" />
            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '600' }}>Reason</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {REASONS.map((r) => (
                  <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
                ))}
              </View>
            </View>
            <Btn label={mode === 'receive' ? 'Add stock' : 'Deduct stock'} loading={busy} onPress={submit} />
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Adjustments are recorded in the audit log under your name.</Text>
          </Card>
        ) : (
          <Card>
            <Text style={{ color: theme.textMuted }}>Your role can view stock but not adjust it.</Text>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}
