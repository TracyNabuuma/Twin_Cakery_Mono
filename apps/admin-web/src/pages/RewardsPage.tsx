import { useEffect, useState, type FormEvent } from 'react';
import { api } from '@twin-cakery/api-client';
import { rewardLevelFor } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDateTime } from '@/lib/format';
import { Badge, Button, Card, CardHead, EmptyState, ErrorBlock, Field, LoadingBlock, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

export function RewardsPage() {
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const customersState = useAsync(() => api.admin.customers(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deltaInput, setDeltaInput] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const customers = customersState.data ?? [];

  useEffect(() => {
    if (!selectedId && customers.length > 0) {
      setSelectedId(customers[0]?.id ?? null);
    }
  }, [customers, selectedId]);

  const summaryState = useAsync(async () => {
    if (!selectedId) return null;
    return api.rewards.summary(selectedId);
  }, [selectedId]);

  const selected = customers.find((customer) => customer.id === selectedId) ?? null;
  const summary = summaryState.data;
  const level = selected ? rewardLevelFor(selected.points) : null;
  const progress =
    selected && summary?.nextLevelPoints && summary.nextLevelPoints > 0
      ? Math.min(100, Math.round((selected.points / summary.nextLevelPoints) * 100))
      : 100;

  async function adjust(event?: FormEvent) {
    event?.preventDefault();
    if (!selected) return;
    const delta = Number(deltaInput);
    if (!Number.isInteger(delta) || delta === 0) {
      notify('Enter a non-zero whole number of points (use a minus sign to deduct).', 'error');
      return;
    }
    if (!reason.trim()) {
      notify('Add a reason for the adjustment.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.admin.adjustPoints(selected.id, delta, reason.trim(), staff.name);
      notify(`${selected.firstName} ${selected.lastName}: ${delta > 0 ? '+' : ''}${delta} points.`);
      setDeltaInput('');
      setReason('');
      customersState.reload();
      summaryState.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHead
        eyebrow="Engagement"
        title="Rewards"
        subtitle="Points earn 1 point per UGX 1,000 spent; 100 points redeem for UGX 5,000. Manual adjustments need a reason and are audit-logged."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              customersState.reload();
              summaryState.reload();
            }}
          >
            Refresh
          </Button>
        }
      />

      {customersState.loading && !customersState.data && <LoadingBlock label="Loading customers…" />}
      {customersState.error && <ErrorBlock message={customersState.error} onRetry={customersState.reload} />}
      {customersState.data && customers.length === 0 && (
        <Card>
          <div className="card-body">
            <EmptyState title="No customers yet" body="Reward balances appear once customers sign up in the app." />
          </div>
        </Card>
      )}

      {customers.length > 0 && (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <Card>
            <CardHead title={`Customers (${customers.length})`} subtitle="Select a customer to view or adjust points" />
            <div className="card-body flush">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Level</th>
                      <th className="num">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((customer) => (
                      <tr
                        key={customer.id}
                        className={`is-clickable ${customer.id === selectedId ? 'row-selected' : ''}`}
                        onClick={() => setSelectedId(customer.id)}
                      >
                        <td>
                          <div className="strong">
                            {customer.firstName} {customer.lastName}
                          </div>
                          <div className="small muted">{customer.phone}</div>
                        </td>
                        <td>
                          <Badge tone={customer.id === selectedId ? 'gold' : 'neutral'}>{rewardLevelFor(customer.points).current.name}</Badge>
                        </td>
                        <td className="num strong">{customer.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          <div className="stack">
            <Card>
              <CardHead
                title={selected ? `${selected.firstName} ${selected.lastName}` : 'Points summary'}
                subtitle={selected ? selected.phone : undefined}
                actions={summary && <Badge tone="gold">{summary.levelName}</Badge>}
              />
              <div className="card-body">
                {summaryState.loading && !summary && <LoadingBlock label="Loading points history…" />}
                {summaryState.error && <ErrorBlock message={summaryState.error} onRetry={summaryState.reload} />}
                {summary && (
                  <>
                    <div className="inline-actions" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
                      <div>
                        <div className="stat-label">Points balance</div>
                        <div className="stat-value">{summary.points}</div>
                      </div>
                      <div className="small muted" style={{ textAlign: 'right' }}>
                        {summary.nextLevelName && summary.nextLevelPoints !== null ? (
                          <>
                            Next: {summary.nextLevelName} at {summary.nextLevelPoints} pts
                          </>
                        ) : (
                          'Top reward level reached'
                        )}
                      </div>
                    </div>
                    <div className="progress-track" style={{ margin: '12px 0 8px' }}>
                      <div className="progress-fill" style={{ width: `${progress}%` }} />
                    </div>
                    <div className="small muted">
                      {level ? level.current.benefits.join(' · ') : ''}
                    </div>

                    <h3 className="section-title" style={{ marginTop: 18 }}>
                      Points history
                    </h3>
                    {summary.history.length === 0 ? (
                      <p className="small muted" style={{ margin: 0 }}>
                        No point movements yet.
                      </p>
                    ) : (
                      summary.history.map((entry) => (
                        <div key={entry.id} className="list-row">
                          <div>
                            <div className="strong">{entry.label}</div>
                            <div className="small muted">{formatDateTime(entry.createdAt)}</div>
                          </div>
                          <Badge tone={entry.points >= 0 ? 'success' : 'danger'}>
                            {entry.points > 0 ? '+' : ''}
                            {entry.points} pts
                          </Badge>
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>
            </Card>

            <Card>
              <CardHead title="Manual adjustment" subtitle="Recorded in the audit log with your name and the reason" />
              <div className="card-body">
                <form className="form-grid" onSubmit={adjust}>
                  <Field label="Points" hint="Positive to add, negative to deduct.">
                    <input
                      className="input"
                      type="number"
                      step={1}
                      value={deltaInput}
                      onChange={(event) => setDeltaInput(event.target.value)}
                      placeholder="e.g. 100 or -50"
                    />
                  </Field>
                  <Field label="Reason">
                    <input className="input" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Goodwill for late delivery" />
                  </Field>
                  <div className="span-2">
                    <Button type="submit" loading={busy} disabled={!selected}>
                      Apply adjustment
                    </Button>
                  </div>
                </form>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
