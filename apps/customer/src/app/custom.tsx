import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import { formatUGX, validateCustomCake, type CustomCakeRequest } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Chip, Field, Toast } from '@/components/ui';
import { useSession } from '@/store/session';

const FLAVOURS = ['Vanilla', 'Chocolate', 'Red velvet', 'Lemon', 'Marble'];
const FILLINGS = ['Buttercream', 'Cream cheese', 'Chocolate ganache', 'Caramel', 'Fresh cream & fruit'];
const OCCASIONS = ['Birthday', 'Wedding', 'Anniversary', 'Baby shower', 'Graduation', 'Other'];

export default function CustomCakeScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const session = useSession((s) => s.session);
  const [occasion, setOccasion] = useState('Birthday');
  const [servings, setServings] = useState('12');
  const [tiers, setTiers] = useState('1');
  const [flavour, setFlavour] = useState('Vanilla');
  const [filling, setFilling] = useState('Buttercream');
  const [message, setMessage] = useState('');
  const [neededFor, setNeededFor] = useState('');
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [requests, setRequests] = useState<CustomCakeRequest[]>([]);

  const customerId = session?.user.id ?? null;

  const loadRequests = useCallback(async () => {
    if (customerId && customerId !== 'cust-guest') {
      setRequests(await api.orders.customRequests(customerId));
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      loadRequests();
    }, [loadRequests]),
  );

  const submit = async () => {
    const draft = {
      occasion, servings: Number(servings), tiers: Number(tiers), flavour, filling, message,
      neededFor, budget: Number(budget.replace(/\D/g, '')), notes,
    };
    const nextErrors = validateCustomCake(draft);
    setErrors(nextErrors as Record<string, string>);
    if (Object.keys(nextErrors).length > 0) return;
    if (!customerId) {
      router.push('/phone');
      return;
    }
    setSaving(true);
    try {
      await api.orders.submitCustomRequest(customerId, { ...draft, referencePhotoNames: [] });
      setToast('Request sent! We will send you a quote.');
      setTimeout(() => setToast(''), 2500);
      setMessage('');
      setBudget('');
      setNotes('');
      await loadRequests();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not send the request.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Custom cake" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120, gap: 12 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        {toast ? <Toast message={toast} /> : null}
        <Text style={{ color: theme.textMuted }}>
          Tell us what you have in mind. Our team reviews your request and sends a quote you can accept.
        </Text>

        <Text style={{ color: theme.text, fontWeight: '700' }}>Occasion</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {OCCASIONS.map((item) => (
            <Chip key={item} label={item} selected={occasion === item} onPress={() => setOccasion(item)} />
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" error={errors.servings} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Tiers" value={tiers} onChangeText={setTiers} keyboardType="number-pad" error={errors.tiers} />
          </View>
        </View>

        <Text style={{ color: theme.text, fontWeight: '700' }}>Flavour</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FLAVOURS.map((item) => (
            <Chip key={item} label={item} selected={flavour === item} onPress={() => setFlavour(item)} />
          ))}
        </View>

        <Text style={{ color: theme.text, fontWeight: '700' }}>Filling</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FILLINGS.map((item) => (
            <Chip key={item} label={item} selected={filling === item} onPress={() => setFilling(item)} />
          ))}
        </View>

        <Field label="Message on cake (optional)" value={message} onChangeText={setMessage} placeholder="Happy Birthday Amina!" />
        <Field
          label="Needed for (YYYY-MM-DD)"
          value={neededFor}
          onChangeText={setNeededFor}
          placeholder="2026-12-30"
          error={errors.neededFor}
        />
        <Field
          label="Budget in UGX"
          value={budget}
          onChangeText={setBudget}
          keyboardType="number-pad"
          placeholder="250000"
          error={errors.budget}
        />
        <Field label="Reference photos" value="Photo upload will be enabled with device media" editable={false} hint="Placeholder: attach reference photos in a later phase." />
        <Field label="Anything else?" value={notes} onChangeText={setNotes} placeholder="Colours, theme, allergies, delivery notes…" multiline />
        {errors.form ? <Text style={{ color: theme.danger }}>{errors.form}</Text> : null}

        {requests.length > 0 ? (
          <View style={{ marginTop: 8, gap: 8 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>Your requests</Text>
            {requests.map((request) => (
              <Card key={request.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{request.occasion} · {request.servings} servings</Text>
                  <Text style={{ color: request.status === 'quoted' ? theme.success : theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
                    {request.status}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                  {request.flavour} · {request.filling} · {request.tiers} tier(s)
                </Text>
                {request.quoteAmount ? (
                  <Text style={{ color: theme.accentText, fontWeight: '700', marginTop: 4 }}>Quote: {formatUGX(request.quoteAmount)}</Text>
                ) : null}
              </Card>
            ))}
          </View>
        ) : null}

        <Pressable onPress={() => router.back()} style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={{ color: theme.textMuted }}>Close</Text>
        </Pressable>
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
        <Btn label="Send quote request" variant="strong" loading={saving} onPress={submit} />
      </View>
    </View>
  );
}
