import { useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { validateAddress, type Address, type AddressLabel, type DeliveryZone } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Chip, Field } from '@/components/ui';
import { useAddresses } from '@/store/addresses';
import { useCart } from '@/store/cart';
import { useSession } from '@/store/session';

const LABELS: { value: AddressLabel; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'work', label: 'Work' },
  { value: 'other', label: 'Other' },
];

const PREFERENCES: { value: Address['dropOffPreference']; label: string }[] = [
  { value: 'hand_to_me', label: 'Hand it to me' },
  { value: 'leave_at_door', label: 'Leave at the door' },
  { value: 'call_on_arrival', label: 'Call on arrival' },
];

export default function EditAddressScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const session = useSession((s) => s.session);
  const items = useAddresses((s) => s.items);
  const upsert = useAddresses((s) => s.upsert);
  const setAddressId = useCart((s) => s.setAddressId);

  const existing = params.id ? items.find((a) => a.id === params.id) : null;
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [label, setLabel] = useState<AddressLabel>(existing?.label ?? 'home');
  const [labelText, setLabelText] = useState(existing?.labelText ?? '');
  const [line, setLine] = useState(existing?.line ?? '');
  const [plot, setPlot] = useState(existing?.plot ?? '');
  const [building, setBuilding] = useState(existing?.building ?? '');
  const [landmark, setLandmark] = useState(existing?.landmark ?? '');
  const [directions, setDirections] = useState(existing?.directions ?? '');
  const [zoneId, setZoneId] = useState(existing?.zoneId ?? '');
  const [lat, setLat] = useState<number | null>(existing?.lat ?? null);
  const [lng, setLng] = useState<number | null>(existing?.lng ?? null);
  const [preference, setPreference] = useState<Address['dropOffPreference']>(existing?.dropOffPreference ?? 'hand_to_me');
  const [note, setNote] = useState(existing?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.addresses.zones().then((list) => {
      setZones(list);
      if (!existing && list[0]) setZoneId((current) => current || list[0]!.id);
    });
  }, [existing]);

  const pin = () => {
    // Placeholder map pin: in phase 7 this asks for device location and reverse-geocodes it.
    setLat(0.3476 + (Math.random() - 0.5) * 0.05);
    setLng(32.5825 + (Math.random() - 0.5) * 0.05);
  };

  const save = async () => {
    const nextErrors = validateAddress({ line, zoneId });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const customerId = session?.user.id;
    if (!customerId) {
      setErrors({ form: 'Sign in to save an address.' });
      return;
    }
    setSaving(true);
    try {
      const saved = await api.addresses.save(customerId, {
        id: existing?.id,
        label,
        labelText: label === 'other' ? labelText.trim() || 'Other' : undefined,
        line: line.trim(),
        plot: plot.trim() || undefined,
        building: building.trim() || undefined,
        landmark: landmark.trim() || undefined,
        directions: directions.trim() || undefined,
        lat,
        lng,
        zoneId,
        dropOffPreference: preference,
        note: note.trim() || undefined,
      });
      upsert(saved);
      setAddressId(saved.id);
      router.back();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not save the address.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={existing ? 'Edit address' : 'New address'} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110, gap: 12 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>Save as</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {LABELS.map((option) => (
            <Chip key={option.value} label={option.label} selected={label === option.value} onPress={() => setLabel(option.value)} />
          ))}
        </View>
        {label === 'other' ? <Field label="Label name" value={labelText} onChangeText={setLabelText} placeholder="e.g. Mum's place" /> : null}

        <Pressable
          onPress={pin}
          style={[styles.mapBox, { backgroundColor: theme.header, borderColor: theme.border }]}
        >
          <Text style={{ fontSize: 28 }}>📍</Text>
          <Text style={{ color: theme.text, fontWeight: '700', marginTop: 6 }}>
            {lat !== null && lng !== null ? `Pin set (${lat.toFixed(4)}, ${lng.toFixed(4)})` : 'Tap to drop a map pin'}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
            Map placeholder — real map comes with the live integrations phase
          </Text>
        </Pressable>

        <Field label="Address / street" value={line} onChangeText={setLine} error={errors.line} placeholder="e.g. 82b Kabowa 14782, Kawempe Division" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Plot" value={plot} onChangeText={setPlot} placeholder="82b" />
          </View>
          <View style={{ flex: 2 }}>
            <Field label="Building" value={building} onChangeText={setBuilding} placeholder="Twin Plaza" />
          </View>
        </View>
        <Field label="Landmark" value={landmark} onChangeText={setLandmark} placeholder="Opposite the market" />
        <Field label="Directions" value={directions} onChangeText={setDirections} placeholder="Help our rider find you" multiline />
        <Field label="Voice note" value={note} onChangeText={setNote} placeholder="e.g. Call when at the gate (voice notes come in a later phase)" />

        <Text style={{ color: theme.text, fontWeight: '700', marginTop: 4 }}>Delivery area</Text>
        {errors.zoneId ? <Text style={{ color: theme.danger, fontSize: 12 }}>{errors.zoneId}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {zones.map((zone) => (
            <Chip key={zone.id} label={zone.name} selected={zoneId === zone.id} onPress={() => setZoneId(zone.id)} />
          ))}
        </View>
        {zoneId ? (
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Delivery fee: {zones.find((z) => z.id === zoneId)?.fee.toLocaleString('en-US')} UGX (zone rates can change)
          </Text>
        ) : null}

        <Text style={{ color: theme.text, fontWeight: '700', marginTop: 4 }}>Drop-off preference</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PREFERENCES.map((option) => (
            <Chip key={option.value} label={option.label} selected={preference === option.value} onPress={() => setPreference(option.value)} />
          ))}
        </View>

        {errors.form ? <Text style={{ color: theme.danger }}>{errors.form}</Text> : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 20 }}>
        <Btn label="Save address" variant="strong" loading={saving} onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapBox: { borderWidth: 1, borderRadius: 16, padding: 20, alignItems: 'center' },
});
