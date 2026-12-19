import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { OrderStatus } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import {
  FULFILMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  SOURCE_LABELS,
  formatDateTime,
  formatUGX,
  orderStatusLabel,
  paymentTone,
  statusTone,
} from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';

const STATUS_FILTERS: { id: string; label: string; statuses?: OrderStatus[] }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New', statuses: ['AWAITING_CONFIRMATION'] },
  {
    id: 'progress',
    label: 'In progress',
    statuses: ['CONFIRMED', 'PRODUCTION_REVIEW', 'READY_FOR_PRODUCTION', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY_FOR_DELIVERY', 'AWAITING_COLLECTION', 'IN_TRANSIT'],
  },
  { id: 'done', label: 'Completed', statuses: ['COMPLETED_DELIVERED'] },
  { id: 'cancelled', label: 'Cancelled', statuses: ['CANCELLED'] },
];

export function OrdersPage() {
  const staff = useAuth().staff!;
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(() => api.ops.orders(staff), [staff.id]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const orders = useMemo(() => {
    const list = data ?? [];
    const filter = STATUS_FILTERS.find((f) => f.id === statusFilter);
    const term = search.trim().toLowerCase();
    return [...list]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .filter((order) => !filter?.statuses || filter.statuses.includes(order.status))
      .filter((order) => {
        if (!term) return true;
        const haystack = `${order.orderNumber} ${order.customerId ?? ''} ${order.items.map((i) => i.productName).join(' ')} ${order.source}`.toLowerCase();
        return haystack.includes(term);
      });
  }, [data, statusFilter, search]);

  const counts = useMemo(() => {
    const list = data ?? [];
    const result: Record<string, number> = { all: list.length };
    for (const filter of STATUS_FILTERS) {
      if (!filter.statuses) continue;
      result[filter.id] = list.filter((order) => filter.statuses!.includes(order.status)).length;
    }
    return result;
  }, [data]);

  return (
    <div>
      <PageHead
        eyebrow="Sales"
        title="Orders"
        subtitle="Every order from the customer app, website, phone and walk-in counter — with payment and fulfilment status."
        actions={
          <Button variant="outline" onClick={reload}>
            Refresh
          </Button>
        }
      />

      {loading && !data && <LoadingBlock label="Loading orders…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}

      {data && (
        <Card>
          <div className="toolbar">
            <div className="input-with-icon" style={{ flex: '1 1 240px', maxWidth: 320 }}>
              <Search size={15} />
              <input
                className="input"
                placeholder="Search order, customer or product"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search orders"
              />
            </div>
            <div className="chip-row">
              {STATUS_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  className={`chip ${statusFilter === filter.id ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(filter.id)}
                >
                  {filter.label} {counts[filter.id] ?? 0}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body flush">
            {orders.length === 0 ? (
              <EmptyState
                title="No orders match"
                body={data.length === 0 ? 'New orders from the customer app and website will appear here.' : 'Try a different status filter or search term.'}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Source</th>
                      <th>Fulfilment</th>
                      <th>Status</th>
                      <th>Payment</th>
                      <th className="num">Total</th>
                      <th className="num">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr key={order.id} className="is-clickable" onClick={() => navigate(`/orders/${order.id}`)}>
                        <td>
                          <div className="strong">{order.orderNumber}</div>
                          <div className="small muted">{formatDateTime(order.createdAt)}</div>
                        </td>
                        <td>
                          <div>{order.customerId ?? 'Guest / walk-in'}</div>
                          <div className="small muted truncate">{order.items[0]?.productName ?? '—'}{order.items.length > 1 ? ` +${order.items.length - 1}` : ''}</div>
                        </td>
                        <td>{SOURCE_LABELS[order.source]}</td>
                        <td>
                          {FULFILMENT_LABELS[order.fulfilment]}
                          {order.arrivedAt && order.fulfilment === 'car' && (
                            <div>
                              <Badge tone="warning">Arrived</Badge>
                            </div>
                          )}
                        </td>
                        <td>
                          <Badge tone={statusTone(order.status)}>{orderStatusLabel(order.status)}</Badge>
                        </td>
                        <td>
                          <Badge tone={paymentTone(order.paymentStatus)}>{PAYMENT_STATUS_LABELS[order.paymentStatus]}</Badge>
                        </td>
                        <td className="num money">{formatUGX(order.total)}</td>
                        <td className="num money">{order.balanceDue > 0 ? formatUGX(order.balanceDue) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      )}

      <p className="small muted" style={{ marginTop: 12 }}>
        Statuses: {Object.values(ORDER_STATUS_LABELS).join(' · ')}. Open an order to accept, advance, cancel or override its delivery fee.
      </p>
    </div>
  );
}
