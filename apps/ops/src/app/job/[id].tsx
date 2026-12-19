import { useFocusEffect, useRefreshControl } from '@/lib/refresh';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { ProductionJob } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Header } from '@/components/Header';
import { Btn, Card, Chip, Field, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

const STAGE_LABEL: Record<ProductionJob['status'], string> = {
  QUEUED: 'Queued',
  BAKING: 'Baking',
  DECORATING: 'Decorating',
  READY: 'Ready',
};

export default function JobDetailScreen() {
  const { theme } = useTheme();
  const refreshControl = useRefreshControl(theme.accentText);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const staff = useStaffAuth((s) => s.staff);
  const [job, setJob] = useState<ProductionJob | null>(null);
  const [materialName, setMaterialName] = useState('All-purpose flour');
  const [materialQty, setMaterialQty] = useState('');
  const [materialUnit, setMaterialUnit] = useState('kg');
  const [wasteQty, setWasteQty] = useState('');
  const [wasteReason, setWasteReason] = useState('Trim');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!staff) return;
    const jobs = await api.ops.jobs(staff);
    setJob(jobs.find((j) => j.id === String(params.id)) ?? null);
  }, [params.id, staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!job || !staff) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Job" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>Loading…</Text>
      </View>
    );
  }

  const manage = can(staff, 'production.manage');

  const addMaterials = async () => {
    const qty = Number(materialQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setMessage('Enter a quantity greater than zero.');
      return;
    }
    setBusy(true);
    try {
      const updated = await api.ops.logMaterials(job.id, [{ name: materialName.trim(), quantity: qty, unit: materialUnit }]);
      setJob(updated);
      setMaterialQty('');
      setMessage('Materials logged and stock reduced.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not log materials.');
    } finally {
      setBusy(false);
    }
  };

  const addWastage = async () => {
    const qty = Number(wasteQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setMessage('Enter a wastage quantity greater than zero.');
      return;
    }
    setBusy(true);
    try {
      const updated = await api.ops.logWastage(job.id, [{ name: materialName.trim(), quantity: qty, unit: materialUnit, reason: wasteReason.trim() || 'Wastage' }]);
      setJob(updated);
      setWasteQty('');
      setMessage('Wastage recorded.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not record wastage.');
    } finally {
      setBusy(false);
    }
  };

  const move = async () => {
    setBusy(true);
    setMessage('');
    try {
      let updated = job;
      if (job.status === 'QUEUED') updated = await api.ops.startJob(job.id);
      else if (job.status === 'BAKING') updated = await api.ops.decorateJob(job.id);
      else if (job.status === 'DECORATING') updated = await api.ops.readyJob(job.id);
      setJob(updated);
      setMessage(`Job is now ${STAGE_LABEL[updated.status].toLowerCase()}.`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not update the job.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={job.orderNumber} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 12 }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: theme.text, fontSize: 17, fontWeight: '800', flex: 1 }}>{job.quantity}× {job.itemName}</Text>
            <StatusPill label={STAGE_LABEL[job.status]} tone={job.status === 'READY' ? 'success' : 'gold'} />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
            Due {new Date(job.dueAt).toLocaleString('en-UG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          </Text>
          {job.startedAt ? <Text style={{ color: theme.textMuted, fontSize: 12 }}>Started {new Date(job.startedAt).toLocaleTimeString('en-UG', { hour: 'numeric', minute: '2-digit' })}</Text> : null}
          {manage && job.status !== 'READY' ? (
            <View style={{ marginTop: 10 }}>
              <Btn
                label={job.status === 'QUEUED' ? 'Start baking' : job.status === 'BAKING' ? 'Start decorating' : 'Mark ready'}
                loading={busy}
                onPress={move}
              />
            </View>
          ) : null}
          <Btn label="Open order" variant="outline" small onPress={() => router.push(`/orders/${job.orderId}`)} style={{ marginTop: 8 }} />
        </Card>

        {message ? <Text style={{ color: theme.accentText, fontWeight: '700' }}>{message}</Text> : null}

        <Card style={{ gap: 10 }}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Materials used</Text>
          {job.materials.length === 0 ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>No materials logged yet.</Text>
          ) : (
            job.materials.map((m, index) => (
              <Text key={index} style={{ color: theme.textMuted, fontSize: 13 }}>• {m.name} — {m.quantity} {m.unit}</Text>
            ))
          )}
          {manage ? (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Ingredient" value={materialName} onChangeText={setMaterialName} />
                </View>
                <View style={{ width: 80 }}>
                  <Field label="Qty" value={materialQty} onChangeText={setMaterialQty} keyboardType="decimal-pad" />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {['kg', 'g', 'l', 'pcs'].map((unit) => (
                  <Chip key={unit} label={unit} selected={materialUnit === unit} onPress={() => setMaterialUnit(unit)} />
                ))}
              </View>
              <Btn label="Log materials" variant="outline" small loading={busy} onPress={addMaterials} />
            </>
          ) : null}
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Wastage</Text>
          {job.wastage.length === 0 ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>No wastage recorded.</Text>
          ) : (
            job.wastage.map((w, index) => (
              <Text key={index} style={{ color: theme.textMuted, fontSize: 13 }}>• {w.name} — {w.quantity} {w.unit} ({w.reason})</Text>
            ))
          )}
          {manage ? (
            <>
              <Field label="Wastage quantity" value={wasteQty} onChangeText={setWasteQty} keyboardType="decimal-pad" placeholder="e.g. 0.2" />
              <Field label="Reason" value={wasteReason} onChangeText={setWasteReason} placeholder="Trim, burn, dropped…" />
              <Btn label="Record wastage" variant="outline" small loading={busy} onPress={addWastage} />
            </>
          ) : null}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = { } as const;
