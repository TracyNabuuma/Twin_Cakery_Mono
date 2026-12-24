import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { CustomCakeRequest } from '@twin-cakery/domain';
import { formatUGX } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, EmptyState, Field, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

export default function CustomRequestsScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [requests, setRequests] = useState<CustomCakeRequest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'orders.quote')) {
      setLoaded(true);
      return;
    }
    setRequests(await api.ops.customRequests(staff));
    setLoaded(true);
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!staff || !can(staff, 'orders.quote')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Custom requests" />
        <EmptyState title="No quoting access" body="Your role does not include custom cake quotes." />
      </View>
    );
  }

  const sendQuote = async (request: CustomCakeRequest) => {
    const amount = Number((drafts[request.id] ?? '').replace(/[^\d]/g, ''));
    setMessage('');
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage('Enter a quote amount first.');
      return;
    }
    setBusyId(request.id);
    try {
      await api.ops.quoteRequest(request.id, amount, staff.id);
      await load();
      setMessage(`Quote sent for ${request.occasion}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not send the quote.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Custom cake requests" />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
      >
        {message ? <Text style={{ color: theme.accentText, fontWeight: '700', marginBottom: 10 }}>{message}</Text> : null}
        {loaded && requests.length === 0 ? (
          <EmptyState title="No custom requests" body="Custom cake requests from the app and website land here for quoting." />
        ) : (
          requests.map((request) => (
            <Card key={request.id} style={{ marginBottom: 12, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16, flex: 1 }}>{request.occasion}</Text>
                <StatusPill
                  label={request.status}
                  tone={request.status === 'quoted' ? 'gold' : request.status === 'accepted' ? 'success' : 'neutral'}
                />
              </View>
              <Text style={{ color: theme.text, fontSize: 13 }}>
                {request.servings} servings · {request.tiers} tier{request.tiers === 1 ? '' : 's'} · {request.flavour} / {request.filling}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>Message on cake: {request.message || '—'}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                Needed for {new Date(request.neededFor).toLocaleDateString('en-UG', { day: 'numeric', month: 'short', year: 'numeric' })} · Budget {formatUGX(request.budget)}
              </Text>
              {request.notes ? <Text style={{ color: theme.textMuted, fontSize: 13 }}>Notes: {request.notes}</Text> : null}
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                Reference photos: {request.referencePhotoNames.length > 0 ? request.referencePhotoNames.join(', ') : 'none supplied'}
              </Text>
              {(request.referencePhotos?.length ?? 0) > 0 || request.referenceAudio || request.referenceVideo ? (
                <View style={{ gap: 4, marginTop: 2 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>Attachments (tap to open)</Text>
                  {(request.referencePhotos ?? []).map((url, index) => (
                    <Text
                      key={url}
                      onPress={() => Linking.openURL(url)}
                      style={{ color: theme.accentText, fontSize: 13, fontWeight: '600' }}
                    >
                      Photo {index + 1}
                    </Text>
                  ))}
                  {request.referenceAudio ? (
                    <Text onPress={() => Linking.openURL(request.referenceAudio as string)} style={{ color: theme.accentText, fontSize: 13, fontWeight: '600' }}>
                      Audio reference
                    </Text>
                  ) : null}
                  {request.referenceVideo ? (
                    <Text onPress={() => Linking.openURL(request.referenceVideo as string)} style={{ color: theme.accentText, fontSize: 13, fontWeight: '600' }}>
                      Video reference
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {request.quoteAmount ? (
                <Text style={{ color: theme.text, fontWeight: '700' }}>Quoted {formatUGX(request.quoteAmount)}</Text>
              ) : null}
              {request.status === 'submitted' || request.status === 'quoted' ? (
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginTop: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      label={request.status === 'quoted' ? 'Update quote (UGX)' : 'Quote amount (UGX)'}
                      value={drafts[request.id] ?? (request.quoteAmount ? String(request.quoteAmount) : '')}
                      onChangeText={(text) => setDrafts((prev) => ({ ...prev, [request.id]: text }))}
                      keyboardType="number-pad"
                      placeholder="e.g. 180000"
                    />
                  </View>
                  <Btn
                    label={request.status === 'quoted' ? 'Update' : 'Send quote'}
                    small
                    loading={busyId === request.id}
                    onPress={() => sendQuote(request)}
                  />
                </View>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
