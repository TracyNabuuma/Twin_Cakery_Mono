import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { GiftCard } from '@twin-cakery/domain';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDate, formatUGX } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorBlock, LoadingBlock, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

export function GiftCardsPage() {
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(() => api.admin.giftCards(), []);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const cards = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...(data ?? [])]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .filter((card) => !term || card.code.toLowerCase().includes(term));
  }, [data, search]);

  const all = data ?? [];
  const outstanding = all.filter((card) => card.active).reduce((sum, card) => sum + card.balance, 0);
  const issued = all.reduce((sum, card) => sum + card.initialBalance, 0);

  async function toggle(card: GiftCard) {
    setBusyId(card.id);
    try {
      await api.admin.saveGiftCard({ ...card, active: !card.active });
      notify(`${card.code} ${card.active ? 'disabled' : 'enabled'}.`);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHead
        eyebrow="Engagement"
        title="Gift cards"
        subtitle="Balances are checked server-side at checkout and on walk-in orders. Disabling a code stops it being redeemed without changing its ledger."
        actions={
          <Button variant="outline" onClick={reload}>
            Refresh
          </Button>
        }
      />
      {loading && !data && <LoadingBlock label="Loading gift cards…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          <div className="grid grid-3">
            <div className="stat-card">
              <div className="stat-label">Gift cards issued</div>
              <div className="stat-value">{all.length}</div>
              <div className="stat-hint">{formatUGX(issued)} total face value</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Outstanding balance</div>
              <div className="stat-value money">{formatUGX(outstanding)}</div>
              <div className="stat-hint">Active cards only</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Disabled codes</div>
              <div className="stat-value">{all.filter((card) => !card.active).length}</div>
              <div className="stat-hint">Cannot be redeemed</div>
            </div>
          </div>

          <Card>
            <div className="toolbar">
              <div className="input-with-icon" style={{ flex: '1 1 240px', maxWidth: 320 }}>
                <Search size={15} />
                <input
                  className="input"
                  placeholder="Search gift card code"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search gift cards"
                />
              </div>
            </div>
            <div className="card-body flush">
              {cards.length === 0 ? (
                <EmptyState
                  title={all.length === 0 ? 'No gift cards yet' : 'No gift cards match'}
                  body="Customers buy gift cards in the app's Rewards tab. New codes appear here once purchased."
                />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th className="num">Initial value</th>
                        <th className="num">Balance</th>
                        <th>Status</th>
                        <th>Issued</th>
                        <th>Expires</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {cards.map((card) => (
                        <tr key={card.id}>
                          <td>
                            <div className="strong mono">{card.code}</div>
                            <div className="small muted mono">{card.id}</div>
                          </td>
                          <td className="num money">{formatUGX(card.initialBalance)}</td>
                          <td className="num money strong">{formatUGX(card.balance)}</td>
                          <td>
                            <Badge tone={!card.active ? 'danger' : card.balance <= 0 ? 'neutral' : 'success'}>
                              {!card.active ? 'Disabled' : card.balance <= 0 ? 'Spent' : 'Active'}
                            </Badge>
                          </td>
                          <td>{formatDate(card.createdAt)}</td>
                          <td>{card.expiresAt ? formatDate(card.expiresAt) : <span className="muted">Never</span>}</td>
                          <td>
                            <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                              <Button size="sm" variant={card.active ? 'danger' : 'outline'} loading={busyId === card.id} onClick={() => void toggle(card)}>
                                {card.active ? 'Disable' : 'Enable'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
          <p className="small muted" style={{ margin: 0 }}>
            Redemption history rows are recorded by the API when a card is applied to an order. Per-row ledger history is part of the phase 6 schema.
          </p>
        </div>
      )}
    </div>
  );
}
