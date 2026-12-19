import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChefHat } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { ProductionJob } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDateTime } from '@/lib/format';
import { Badge, Button, Card, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

const COLUMNS: {
  status: ProductionJob['status'];
  label: string;
  actionLabel: string | null;
  advance: ((jobId: string) => Promise<ProductionJob>) | null;
  tone: string;
}[] = [
  { status: 'QUEUED', label: 'Queued', actionLabel: 'Start baking', advance: (id) => api.ops.startJob(id), tone: 'neutral' },
  { status: 'BAKING', label: 'Baking', actionLabel: 'Start decorating', advance: (id) => api.ops.decorateJob(id), tone: 'gold' },
  { status: 'DECORATING', label: 'Decorating', actionLabel: 'Mark ready', advance: (id) => api.ops.readyJob(id), tone: 'gold' },
  { status: 'READY', label: 'Ready', actionLabel: null, advance: null, tone: 'success' },
];

export function ProductionPage() {
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(() => api.ops.jobs(staff), [staff.id]);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(job: ProductionJob, column: (typeof COLUMNS)[number]) {
    if (!column.advance) return;
    setBusy(job.id);
    try {
      await column.advance(job.id);
      notify(`${job.orderNumber} · ${job.itemName} moved to ${column.status === 'BAKING' ? 'Decorating' : column.status === 'DECORATING' ? 'Ready' : 'Baking'}.`);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  }

  const jobs = data ?? [];

  return (
    <div>
      <PageHead
        eyebrow="Kitchen"
        title="Production board"
        subtitle="Every made-to-order job from queued to ready. Materials and wastage are logged from the Ops app job screen."
        actions={
          <Button variant="outline" onClick={reload}>
            Refresh
          </Button>
        }
      />
      {loading && !data && <LoadingBlock label="Loading production jobs…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          <div className="grid grid-4">
            {COLUMNS.map((column) => (
              <div key={column.status} className="stat-card">
                <div className="stat-label">{column.label}</div>
                <div className="stat-value">{jobs.filter((job) => job.status === column.status).length}</div>
                <div className="stat-hint">jobs in this stage</div>
              </div>
            ))}
          </div>

          {jobs.length === 0 ? (
            <Card>
              <div className="card-body">
                <div className="empty">
                  <ChefHat size={28} />
                  <strong>No production jobs yet</strong>
                  <p>Jobs appear when a sales or production manager accepts an order that contains made-to-order cakes.</p>
                </div>
              </div>
            </Card>
          ) : (
            <div className="grid grid-4">
              {COLUMNS.map((column) => {
                const list = jobs.filter((job) => job.status === column.status);
                return (
                  <Card key={column.status}>
                    <div className="card-head">
                      <h2 className="card-title">
                        {column.label} <span className="tab-count">{list.length}</span>
                      </h2>
                    </div>
                    <div className="card-body">
                      {list.length === 0 ? (
                        <p className="small muted" style={{ margin: 0 }}>
                          Nothing here right now.
                        </p>
                      ) : (
                        <div className="stack-sm">
                          {list.map((job) => (
                            <div key={job.id} className="stat-card" style={{ padding: 12, boxShadow: 'none' }}>
                              <div className="inline-actions" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                                <Link to={`/orders/${job.orderId}`} className="strong">
                                  {job.orderNumber}
                                </Link>
                                <Badge tone={column.tone}>{column.label}</Badge>
                              </div>
                              <div>{job.itemName}</div>
                              <div className="small muted">
                                Qty {job.quantity} · due {formatDateTime(job.dueAt)}
                              </div>
                              {job.startedAt && (
                                <div className="small muted">
                                  Started {formatDateTime(job.startedAt)}
                                  {job.readyAt ? ` · ready ${formatDateTime(job.readyAt)}` : ''}
                                </div>
                              )}
                              <div className="small muted" style={{ marginTop: 4 }}>
                                {job.materials.length} material line{job.materials.length === 1 ? '' : 's'} · {job.wastage.length} wastage
                              </div>
                              {column.advance && column.actionLabel && (
                                <div style={{ marginTop: 10 }}>
                                  <Button size="sm" variant="outline" loading={busy === job.id} onClick={() => void run(job, column)}>
                                    {column.actionLabel}
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
