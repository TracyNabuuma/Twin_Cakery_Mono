import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { Address } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, EmptyState } from '@/components/ui';
import { useAddresses } from '@/store/addresses';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

export default function AddressesScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const status = useSession((s) => s.status);
  const items = useAddresses((s) => s.items);
  const setItems = useAddresses((s) => s.setItems);
  const removeLocal = useAddresses((s) => s.remove);
  const addressId = useCart((s) => s.addressId);
  const setAddressId = useCart((s) => s.setAddressId);
  const [loaded, setLoaded] = useState(false);

  const customerId = session?.user.id;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        if (customerId && customerId !== 'cust-guest') {
          const list = await api.addresses.list(customerId);
          if (!cancelled) {
            setItems(list);
            if (!useCart.getState().addressId && list[0]) setAddressId(list[0].id);
          }
        }
        if (!cancelled) setLoaded(true);
      })();
      return () => {
        cancelled = true;
      };
    }, [customerId, setItems, setAddressId]),
  );

  const remove = async (address: Address) => {
    if (!customerId) return;
    await api.addresses.remove(customerId, address.id);
    removeLocal(address.id);
  };

  const canSave = Boolean(customerId && customerId !== 'cust-guest');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Address book" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110 }} refreshControl={refreshControl}>
        {!canSave ? (
          <Card style={{ marginBottom: 14 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>Sign in to save addresses</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4, marginBottom: 10 }}>
              You can still add an address at checkout as a guest.
            </Text>
            <Btn label="Sign in" onPress={() => router.push('/phone')} />
          </Card>
        ) : null}

        {loaded && items.length === 0 ? (
          <EmptyState title="No addresses yet" body="Add Home, Work or another place so checkout is quicker." />
        ) : (
          items.map((address) => {
            const active = addressId === address.id;
            return (
              <Card key={address.id} style={{ marginBottom: 12, borderColor: active ? theme.primary : theme.border }}>
                <Pressable onPress={() => setAddressId(address.id)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <MapPin size={16} color={theme.accentText} />
                    <Text style={{ color: theme.text, fontWeight: '700', textTransform: 'capitalize', flex: 1 }}>
                      {address.labelText ?? address.label}
                    </Text>
                    {active ? <Text style={{ color: theme.accentText, fontSize: 12, fontWeight: '700' }}>Selected</Text> : null}
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>{address.line}</Text>
                  {address.building || address.landmark ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                      {[address.plot, address.building, address.landmark].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
                    Drop-off: {address.dropOffPreference.replace(/_/g, ' ')}
                    {address.lat !== null ? ' · Pin set' : ''}
                  </Text>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                  <Btn label="Edit" variant="outline" small onPress={() => router.push({ pathname: '/addresses/edit', params: { id: address.id } })} style={{ flex: 1 }} />
                  <Pressable onPress={() => remove(address)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10 }}>
                    <Trash2 size={16} color={theme.textMuted} />
                    <Text style={{ color: theme.textMuted }}>Remove</Text>
                  </Pressable>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 20 }}>
        <Btn label="+ Add a new address" variant="strong" onPress={() => router.push('/addresses/edit')} />
      </View>
    </View>
  );
}
