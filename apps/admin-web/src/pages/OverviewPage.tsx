import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarClock, MessageSquare } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { STATUS_LABEL, nextStatus } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { formatDateTime, formatUGX, orderStatusLabel, paymentTone, statusTone } from '@/lib/format';
import { Badge, Card, CardHead, EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';

export function OverviewPage() {
  const staff = useAuth().staff!;
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAsync(
    async () => {
      const [today, orders, jobs, customers] = await Promise.all([
        api.ops.today(staff),
        api.ops.orders(staff),
        api.ops.jobs(staff),
        api.admin.customers(),
      ]);
      return { today, orders, jobs, customers };
    },
    [staff.id],
  );

  const active = data?.orders.filter((o) => o.status !== 'COMPLETED_DELIVERED' && o.status !== 'CANCELLED') ?? [];
  const recent = data ? [...data.orders].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 6) : [];
  const paidTotal = data?.orders.reduce((sum, order) => sum + order.amountPaid, 0) ?? 0;
  const outstanding = data?.orders.reduce((sum, order) => sum + order.balanceDue, 0) ?? 0;
  const jobsByStatus = {
    QUEUED: data?.jobs.filter((j) => j.status === 'QUEUED').length ?? 0,
    BAKING: data?.jobs.filter((j) => j.status === 'BAKING').length ?? 0,
    DECORATING: data?.jobs.filter((j) => j.status === 'DECORATING').length ?? 0,
    READY: data?.jobs.filter((j) => j.status === 'READY').length ?? 0,
  };

  return (
    <div>
      <PageHead
        eyebrow="Your bakery at a glance"
        title={`Good day, ${staff.name.split(' ')[0] ?? 'there'}.`}
        subtitle="Here is what is happening at Twin Cakery today across orders, kitchen, stock and conversations."
        actions={
          <>
            <Link to="/orders" className="btn btn-outline">
              View all orders
            </Link>
            <Link to="/catalogue" className="btn btn-primary">
              Add a product
            </Link>
          </>
        }
      />

      {loading && !data && <LoadingBlock label="Loading today's overview…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}

      {data && (
        <div className="stack">
          <div className="grid grid-4">
            <div className="stat-card">
              <div className="stat-label">New orders</div>
              <div className="stat-value">{data.today.newOrderCount}</div>
              <div className="stat-hint">{active.length} active · {data.orders.length} total</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Due today</div>
              <div className="stat-value">{data.today.dueToday.length}</div>
              <div className="stat-hint">{data.today.lateOrders.length} late order{data.today.lateOrders.length === 1 ? '' : 's'}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Collected</div>
              <div className="stat-value money">{formatUGX(paidTotal)}</div>
              <div className="stat-hint">{formatUGX(outstanding)} still due</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Low stock items</div>
              <div className="stat-value">{data.today.lowStock.length}</div>
              <div className="stat-hint">
                {data.today.newCustomRequests} new request{data.today.newCustomRequests === 1 ? '' : 's'} · {data.today.unreadChats} unread chat{data.today.unreadChats === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          {data.today.arrivedCarOrders.length > 0 && (
            <div className="note-box">
              <strong>{data.today.arrivedCarOrders.length} customer{data.today.arrivedCarOrders.length === 1 ? ' has' : 's have'} arrived for bring-to-my-car:</strong>{' '}
              {data.today.arrivedCarOrders.map((order) => `${order.orderNumber}${order.carDetails ? ` (${order.carDetails.makeModel}, ${order.carDetails.colour}, ${order.carDetails.plate})` : ''}`).join(' · ')}
            </div>
          )}

          <div className="grid grid-2">
            <Card>
              <CardHead
                title="Recent orders"
                subtitle="Latest orders across app, website, phone and walk-in"
                actions={
                  <Link to="/orders" className="btn btn-ghost btn-sm">
                    All orders <ArrowRight size={14} />
                  </Link>
                }
              />
              <div className="card-body flush">
                {recent.length === 0 ? (
                  <EmptyState title="No orders yet" body="Orders placed in the customer app, website or by staff will show up here." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Status</th>
                          <th>Payment</th>
                          <th className="num">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recent.map((order) => (
                          <tr key={order.id} className="is-clickable" onClick={() => navigate(`/orders/${order.id}`)}>
                            <td>
                              <Link to={`/orders/${order.id}`} className="strong" onClick={(event) => event.stopPropagation()}>
                                {order.orderNumber}
                              </Link>
                              <div className="small muted">
                                {order.items[0]?.productName ?? 'Order'} · {formatDateTime(order.createdAt)}
                              </div>
                            </td>
                            <td>
                              <Badge tone={statusTone(order.status)}>{orderStatusLabel(order.status)}</Badge>
                            </td>
                            <td>
                              <Badge tone={paymentTone(order.paymentStatus)}>{order.paymentStatus.replace('_', ' ').toLowerCase()}</Badge>
                            </td>
                            <td className="num money">{formatUGX(order.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>

            <div className="stack">
              <Card>
                <CardHead
                  title="Kitchen pipeline"
                  subtitle="Production jobs by stage"
                  actions={
                    <Link to="/production" className="btn btn-ghost btn-sm">
                      Board <ArrowRight size={14} />
                    </Link>
                  }
                />
                <div className="card-body">
                  <div className="grid grid-2" style={{ gap: 10 }}>
                    {(
                      [
                        ['Queued', jobsByStatus.QUEUED],
                        ['Baking', jobsByStatus.BAKING],
                        ['Decorating', jobsByStatus.DECORATING],
                        ['Ready', jobsByStatus.READY],
                      ] as const
                    ).map(([label, count]) => (
                      <div key={label} className="list-row" style={{ padding: '8px 0' }}>
                        <span className="muted small">{label}</span>
                        <strong>{count}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>

              <Card>
                <CardHead
                  title="Needs attention"
                  subtitle="Stock and customer conversations"
                  actions={
                    <Link to="/inventory" className="btn btn-ghost btn-sm">
                      Inventory <ArrowRight size={14} />
                    </Link>
                  }
                />
                <div className="card-body">
                  {data.today.lowStock.length === 0 ? (
                    <p className="muted small" style={{ margin: 0 }}>
                      Every ingredient and packaging item is above its reorder level.
                    </p>
                  ) : (
                    data.today.lowStock.map((item) => (
                      <div key={item.id} className="list-row">
                        <div>
                          <div className="strong">{item.name}</div>
                          <div className="small muted">
                            {item.quantityOnHand} {item.unit} on hand · reorder at {item.reorderLevel}
                          </div>
                        </div>
                        <Badge tone="danger">Low</Badge>
                      </div>
                    ))
                  )}
                </div>
              </Card>

              <div className="grid grid-2">
                <Link to="/requests" className="card" style={{ padding: 14, textDecoration: 'none', display: 'block' }}>
                  <div className="inline-actions" style={{ justifyContent: 'space-between' }}>
                    <CalendarClock size={18} color="var(--tc-accent-text)" />
                    <ArrowRight size={15} className="muted" />
                  </div>
                  <div className="strong" style={{ marginTop: 8 }}>
                    Custom requests
                  </div>
                  <div className="small muted">{data.today.newCustomRequests} awaiting a quote</div>
                </Link>
                <Link to="/chat" className="card" style={{ padding: 14, textDecoration: 'none', display: 'block' }}>
                  <div className="inline-actions" style={{ justifyContent: 'space-between' }}>
                    <MessageSquare size={18} color="var(--tc-accent-text)" />
                    <ArrowRight size={15} className="muted" />
                  </div>
                  <div className="strong" style={{ marginTop: 8 }}>
                    Customer chat
                  </div>
                  <div className="small muted">{data.today.unreadChats} unread message{data.today.unreadChats === 1 ? '' : 's'}</div>
                </Link>
              </div>
            </div>
          </div>

          <div className="grid grid-4">
            <div className="stat-card">
              <div className="stat-label">Customers</div>
              <div className="stat-value">{data.customers.length}</div>
              <div className="stat-hint">Registered profiles</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Active orders</div>
              <div className="stat-value">{active.length}</div>
              <div className="stat-hint">
                {active[0] ? `Next: ${active[0].orderNumber} → ${STATUS_LABEL[nextStatus(active[0], active[0].status) ?? active[0].status]}` : 'All caught up'}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Production jobs</div>
              <div className="stat-value">{data.jobs.length}</div>
              <div className="stat-hint">{jobsByStatus.READY} ready for pickup or delivery</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Custom requests</div>
              <div className="stat-value">{data.today.newCustomRequests}</div>
              <div className="stat-hint">New enquiries awaiting quotes</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
