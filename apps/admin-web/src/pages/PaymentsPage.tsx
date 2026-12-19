import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@twin-cakery/api-client';
import type { PaymentIntent } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { PAY_METHOD_LABELS, formatDateTime, formatUGX } from '@/lib/format';
import { Badge, Card, CardHead, EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';

type Row = { intent: PaymentIntent; orderNumber: string; orderId: string };

const FILTERS = ['all', 'pending', 'paid', 'failed', 'cancelled'] as const;

export function PaymentsPage() {
  const staff = useAuth().staff!;
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(async () => {
    const orders = await api.ops.orders(staff);
    const grouped = await Promise.all(
      orders.map(async (order) => ({
        order,
        intents: await api.payments.listForOrder(order.id),
      })),
    );
    const rows: Row[] = grouped.flatMap(({ order, intents }) =>
      intents.map((intent) => ({ intent, orderNumber: order.orderNumber, orderId: order.id })),
    );
    rows.sort((a, b) => (a.intent.createdAt < b.intent.createdAt ? 1 : -1));
    return rows;
  }, [staff.id]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');

  const rows = useMemo(() => (data ?? []).filter((row) => filter === 'all' || row.intent.status === filter), [data, filter]);
  const all = data ?? [];
  const collected = all.filter((r) => r.intent.status === 'paid').reduce((sum, r) => sum + r.intent.amount, 0);
  const pending = all.filter((r) => r.intent.status === 'pending').reduce((sum, r) => sum + r.intent.amount, 0);
  const failed = all.filter((r) => r.intent.status === 'failed').length;

  return (
    <div>
      <PageHead
        eyebrow="Sales"
        title="Payments"
        subtitle="Payment attempts per order for reconciliation. Cash payments settle when the order is completed."
        actions={
          <button type="button" className="btn btn-outline" onClick={reload}>
            Refresh
          </button>
        }
      />
      {loading && !data && <LoadingBlock label="Loading payment attempts…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          <div className="grid grid-3">
            <div className="stat-card">
              <div className="stat-label">Collected</div>
              <div className="stat-value money">{formatUGX(collected)}</div>
              <div className="stat-hint">{all.filter((r) => r.intent.status === 'paid').length} settled payments</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Pending</div>
              <div className="stat-value money">{formatUGX(pending)}</div>
              <div className="stat-hint">{all.filter((r) => r.intent.status === 'pending').length} awaiting settlement</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Failed</div>
              <div className="stat-value">{failed}</div>
              <div className="stat-hint">Needs a retry or a new payment link</div>
            </div>
          </div>

          <Card>
            <CardHead
              title={`Payment attempts (${rows.length})`}
              subtitle="Pesapal reconciliation — click an order to open it"
              actions={
                <div className="chip-row">
                  {FILTERS.map((f) => (
                    <button key={f} type="button" className={`chip ${filter === f ? 'is-active' : ''}`} onClick={() => setFilter(f)}>
                      {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="card-body flush">
              {rows.length === 0 ? (
                <EmptyState title="No payment attempts" body={all.length === 0 ? 'Payments will appear here as customers check out in the app or website.' : 'No attempts match this filter.'} />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Method</th>
                        <th>Kind</th>
                        <th>Status</th>
                        <th className="num">Amount</th>
                        <th>Provider reference</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ intent, orderNumber, orderId }) => (
                        <tr key={intent.id} className="is-clickable" onClick={() => navigate(`/orders/${orderId}`)}>
                          <td className="strong">{orderNumber}</td>
                          <td>{PAY_METHOD_LABELS[intent.method]}</td>
                          <td>{intent.kind}</td>
                          <td>
                            <Badge tone={intent.status === 'paid' ? 'success' : intent.status === 'failed' ? 'danger' : intent.status === 'pending' ? 'warning' : 'neutral'}>
                              {intent.status}
                            </Badge>
                            {intent.failureReason && <div className="small muted">{intent.failureReason}</div>}
                          </td>
                          <td className="num money">{formatUGX(intent.amount)}</td>
                          <td>
                            <div className="mono">{intent.providerReference}</div>
                            <div className="small muted">{intent.provider}</div>
                          </td>
                          <td>{formatDateTime(intent.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
          <p className="small muted" style={{ margin: 0 }}>
            Live Pesapal settlement, IPN callbacks and refund handling are wired in phase 7. This view currently reconciles payment intents from the API.
          </p>
        </div>
      )}
    </div>
  );
}
