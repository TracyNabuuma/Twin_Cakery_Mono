import { useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { Car, ShoppingBag, Truck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Fulfilment } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn } from '@/components/ui';
import { useSession } from '@/store/session';
import { useCart } from '@/store/cart';

const OPTIONS: { value: Fulfilment; title: string; body: string; Icon: typeof Truck }[] = [
  { value: 'delivery', title: 'Delivery', body: 'We bring your order to your door.', Icon: Truck },
  { value: 'pickup', title: 'Pickup', body: 'Collect from our bakery when it is ready.', Icon: ShoppingBag },
  { value: 'car', title: 'Bring to my car', body: 'Pull up outside and we will bring it to you.', Icon: Car },
];

export default function ServiceTypeScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const completeOnboarding = useSession((s) => s.completeOnboarding);
  const setFulfilment = useCart((s) => s.setFulfilment);
  const [selected, setSelected] = useState<Fulfilment>('delivery');

  const finish = (value: Fulfilment | null) => {
    if (value) setFulfilment(value);
    completeOnboarding(value);
    router.replace('/(tabs)/home');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24, paddingHorizontal: 20 }}
    
      refreshControl={refreshControl}
    >
      <Text style={[styles.title, { color: theme.text }]}>Select service type</Text>
      <Text style={{ color: theme.textMuted, marginTop: 6, marginBottom: 22 }}>How would you like to get your order?</Text>

      <View style={{ gap: 12 }}>
        {OPTIONS.map(({ value, title, body, Icon }) => {
          const active = selected === value;
          return (
            <Pressable
              key={value}
              onPress={() => setSelected(value)}
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                  borderWidth: active ? 2 : 1,
                },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: theme.header }]}>
                <Icon size={22} color={theme.accentText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{title}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>{body}</Text>
              </View>
              <View style={[styles.radio, { borderColor: active ? theme.primary : theme.border }]}>
                {active ? <View style={[styles.radioDot, { backgroundColor: theme.primary }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 28, gap: 10 }}>
        <Btn label="Continue" onPress={() => finish(selected)} />
        <Pressable onPress={() => finish(null)} style={{ alignSelf: 'center', padding: 10 }}>
          <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Skip for now</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, padding: 16 },
  iconWrap: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
});
