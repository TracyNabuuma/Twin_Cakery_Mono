import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { rewardLevelFor } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { useAsync } from '@/lib/hooks';
import { formatDate, formatUGX } from '@/lib/format';
import { Badge, Card, EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';

export function CustomersPage() {
  const staff = useAuth().staff!;
  const [search, setSearch] = useState('');
  const { data, loading, error, reload } = useAsync(async () => {
    const [customers, orders] = await Promise.all([api.admin.customers(), api.ops.orders(staff)]);
    return { customers, orders };
  }, [staff.id]);

  const rows = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    return data.customers
      .map((customer) => {
        const orders = data.orders.filter((order) => order.customerId === customer.id && order.status !== 'CANCELLED');
        const spent = orders.reduce((sum, order) => sum + order.total, 0);
        const last = [...orders].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
        return { customer, orderCount: orders.length, spent, last };
      })
      .filter(({ customer }) =>
        !term ? true : `${customer.firstName} ${customer.lastName} ${customer.phone} ${customer.email}`.toLowerCase().includes(term),
      );
  }, [data, search]);

  const totalSpent = rows.reduce((sum, row) => sum + row.spent, 0);

  return (
    <div>
      <PageHead
        eyebrow="Sales · CRM"
        title="Customers"
        subtitle="Profiles, order history and reward levels. Points are adjusted from the Rewards section."
        actions={
          <button type="button" className="btn btn-outline" onClick={reload}>
            Refresh
          </button>
        }
      />
      {loading && !data && <LoadingBlock label="Loading customers…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          <div className="grid grid-3">
            <div className="stat-card">
              <div className="stat-label">Customers</div>
              <div className="stat-value">{data.customers.length}</div>
              <div className="stat-hint">Registered in the customer app</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Lifetime value</div>
              <div className="stat-value money">{formatUGX(totalSpent)}</div>
              <div className="stat-hint">All non-cancelled orders</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Repeat customers</div>
              <div className="stat-value">{rows.filter((row) => row.orderCount > 1).length}</div>
              <div className="stat-hint">More than one order</div>
            </div>
          </div>

          <Card>
            <div className="toolbar">
              <div className="input-with-icon" style={{ flex: '1 1 240px', maxWidth: 320 }}>
                <Search size={15} />
                <input
                  className="input"
                  placeholder="Search name, phone or email"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search customers"
                />
              </div>
            </div>
            <div className="card-body flush">
              {rows.length === 0 ? (
                <EmptyState title={data.customers.length === 0 ? 'No customers yet' : 'No customers match'} body="Customers appear here after signing up in the Twin Cakery app." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Contact</th>
                        <th>Level</th>
                        <th className="num">Points</th>
                        <th className="num">Orders</th>
                        <th className="num">Spent</th>
                        <th>Last order</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ customer, orderCount, spent, last }) => (
                        <tr key={customer.id}>
                          <td>
                            <div className="strong">
                              {customer.firstName} {customer.lastName}
                            </div>
                            <div className="small muted mono">{customer.id}</div>
                          </td>
                          <td>
                            <div>{customer.phone}</div>
                            <div className="small muted">{customer.email || 'No email'}</div>
                          </td>
                          <td>
                            <Badge tone="gold">{rewardLevelFor(customer.points).current.name}</Badge>
                          </td>
                          <td className="num">{customer.points}</td>
                          <td className="num">{orderCount}</td>
                          <td className="num money">{formatUGX(spent)}</td>
                          <td>{last ? formatDate(last.createdAt) : <span className="muted">Never</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
          <p className="small muted" style={{ margin: 0 }}>
            Adjust points with an audit trail in <Link to="/rewards">Rewards</Link>. Order history for a customer is visible by searching their name on the Orders page.
          </p>
        </div>
      )}
    </div>
  );
}
