import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@twin-cakery/api-client';
import type { ProductionJob } from '@twin-cakery/domain';
import { useTheme } from '@twin-cakery/theme/native';
import { Btn, Card, EmptyState, StatusPill } from '@/components/ui';
import { can } from '@/lib/capabilities';
import { useStaffAuth } from '@/store/auth';

const STAGES: { key: ProductionJob['status']; title: string }[] = [
  { key: 'QUEUED', title: 'Queued' },
  { key: 'BAKING', title: 'Baking' },
  { key: 'DECORATING', title: 'Decorating' },
  { key: 'READY', title: 'Ready' },
];

export default function ProductionScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const staff = useStaffAuth((s) => s.staff);
  const [jobs, setJobs] = useState<ProductionJob[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!staff || !can(staff, 'production.view')) {
      setLoaded(true);
      return;
    }
    setJobs(await api.ops.jobs(staff));
    setLoaded(true);
  }, [staff]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const act = async (job: ProductionJob) => {
    if (!staff) return;
    setError('');
    setBusyId(job.id);
    try {
      if (job.status === 'QUEUED') await api.ops.startJob(job.id);
      else if (job.status === 'BAKING') await api.ops.decorateJob(job.id);
      else if (job.status === 'DECORATING') await api.ops.readyJob(job.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the job.');
    } finally {
      setBusyId(null);
    }
  };

  if (!staff || !can(staff, 'production.view')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
          <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>Production</Text>
        </View>
        <EmptyState title="No production access" body="Your role does not include the production board." />
      </View>
    );
  }

  const manage = can(staff, 'production.manage');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: theme.header }]}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', flex: 1 }}>Production</Text>
        <StatusPill label={`${jobs.length} job${jobs.length === 1 ? '' : 's'}`} tone="gold" />
      </View>
      {error ? <Text style={{ color: theme.danger, paddingHorizontal: 16, paddingTop: 6 }}>{error}</Text> : null}
      {loaded && jobs.length === 0 ? (
        <EmptyState title="Kitchen is clear" body="When you accept an order with made-to-order items, its jobs appear here." />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.accentText} />}
        >
          {STAGES.map((stage) => {
            const stageJobs = jobs.filter((job) => job.status === stage.key);
            return (
              <View key={stage.key} style={[styles.column, { backgroundColor: theme.header, borderColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
                  {stage.title} · {stageJobs.length}
                </Text>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
                  {stageJobs.length === 0 ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>No jobs</Text>
                  ) : (
                    stageJobs.map((job) => (
                      <Card key={job.id} style={{ padding: 12 }}>
                        <Text style={{ color: theme.textMuted, fontSize: 11 }}>{job.orderNumber}</Text>
                        <Text style={{ color: theme.text, fontWeight: '700', marginTop: 2 }}>{job.quantity}× {job.itemName}</Text>
                        <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>
                          Due {new Date(job.dueAt).toLocaleString('en-UG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                        </Text>
                        {job.materials.length > 0 || job.wastage.length > 0 ? (
                          <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                            {job.materials.length} material{job.materials.length === 1 ? '' : 's'} · {job.wastage.length} wastage
                          </Text>
                        ) : null}
                        <View style={{ gap: 6, marginTop: 8 }}>
                          {stage.key === 'QUEUED' && manage ? (
                            <Btn label="Start baking" small loading={busyId === job.id} onPress={() => act(job)} />
                          ) : null}
                          {stage.key === 'BAKING' && manage ? (
                            <Btn label="Start decorating" small loading={busyId === job.id} onPress={() => act(job)} />
                          ) : null}
                          {stage.key === 'DECORATING' && manage ? (
                            <Btn label="Mark ready" small variant="strong" loading={busyId === job.id} onPress={() => act(job)} />
                          ) : null}
                          <Pressable onPress={() => router.push(`/job/${job.id}`)} style={{ paddingVertical: 6, alignItems: 'center' }}>
                            <Text style={{ color: theme.accentText, fontWeight: '700', fontSize: 12 }}>
                              {manage ? 'Materials & wastage' : 'View job'}
                            </Text>
                          </Pressable>
                        </View>
                      </Card>
                    ))
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, gap: 10 },
  column: { width: 240, borderRadius: 18, borderWidth: 1, padding: 12 },
});
