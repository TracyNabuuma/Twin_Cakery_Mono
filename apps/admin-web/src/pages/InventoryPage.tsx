import { useMemo, useState, type FormEvent } from 'react';
import { api } from '@twin-cakery/api-client';
import type { InventoryItem } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatUGX } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

const CATEGORY_LABELS: Record<InventoryItem['category'], string> = {
  ingredient: 'Ingredients',
  packaging: 'Packaging',
  finished_good: 'Finished goods',
};

const REASONS = ['Delivery received', 'Stock count correction', 'Wastage', 'Returned to stock', 'Manual adjustment'];

export function InventoryPage() {
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(() => api.ops.inventory(staff), [staff.id]);
  const [category, setCategory] = useState<'all' | InventoryItem['category']>('all');
  const [search, setSearch] = useState('');
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null);
  const [mode, setMode] = useState<'receive' | 'deduct'>('receive');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState(REASONS[0] ?? '');
  const [busy, setBusy] = useState(false);

  const items = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data ?? [])
      .filter((item) => category === 'all' || item.category === category)
      .filter((item) => !term || `${item.name} ${item.sku}`.toLowerCase().includes(term));
  }, [data, category, search]);

  const all = data ?? [];
  const low = all.filter((item) => item.quantityOnHand <= item.reorderLevel);
  const value = all.reduce((sum, item) => sum + item.quantityOnHand * item.unitCost, 0);

  function openAdjust(item: InventoryItem, nextMode: 'receive' | 'deduct') {
    setAdjusting(item);
    setMode(nextMode);
    setQuantity('');
    setReason(nextMode === 'receive' ? REASONS[0] ?? '' : REASONS[2] ?? '');
  }

  async function submitAdjust(event?: FormEvent) {
    event?.preventDefault();
    if (!adjusting) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      notify('Enter a quantity greater than zero.', 'error');
      return;
    }
    if (!reason.trim()) {
      notify('Add a reason for the stock change.', 'error');
      return;
    }
    setBusy(true);
    try {
      const delta = mode === 'deduct' ? -Math.abs(qty) : Math.abs(qty);
      const updated = await api.ops.adjustStock(adjusting.id, delta, reason.trim(), staff.name);
      notify(`${updated.name}: ${delta > 0 ? '+' : ''}${delta} ${updated.unit} recorded.`);
      setAdjusting(null);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHead
        eyebrow="Kitchen · Supply"
        title="Inventory"
        subtitle="Ingredients, packaging and finished goods. Every adjustment is written to the audit log."
        actions={
          <button type="button" className="btn btn-outline" onClick={reload}>
            Refresh
          </button>
        }
      />
      {loading && !data && <LoadingBlock label="Loading inventory…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          <div className="grid grid-3">
            <div className="stat-card">
              <div className="stat-label">Items tracked</div>
              <div className="stat-value">{all.length}</div>
              <div className="stat-hint">
                {all.filter((i) => i.category === 'ingredient').length} ingredients · {all.filter((i) => i.category === 'packaging').length} packaging · {all.filter((i) => i.category === 'finished_good').length} finished
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Low stock</div>
              <div className="stat-value">{low.length}</div>
              <div className="stat-hint">At or below reorder level</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Stock value</div>
              <div className="stat-value money">{formatUGX(value)}</div>
              <div className="stat-hint">Quantity on hand × unit cost</div>
            </div>
          </div>

          <Card>
            <div className="toolbar">
              <input
                className="input"
                placeholder="Search item or SKU"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search inventory"
              />
              <div className="chip-row">
                {(['all', 'ingredient', 'packaging', 'finished_good'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`chip ${category === option ? 'is-active' : ''}`}
                    onClick={() => setCategory(option)}
                  >
                    {option === 'all' ? 'All' : CATEGORY_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>
            <div className="card-body flush">
              {items.length === 0 ? (
                <EmptyState title="No inventory items match" body="Try another category or clear the search." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Category</th>
                        <th className="num">On hand</th>
                        <th className="num">Reorder at</th>
                        <th className="num">Unit cost</th>
                        <th className="num">Value</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const isLow = item.quantityOnHand <= item.reorderLevel;
                        return (
                          <tr key={item.id}>
                            <td>
                              <div className="strong">{item.name}</div>
                              <div className="small muted mono">{item.sku}</div>
                            </td>
                            <td>{CATEGORY_LABELS[item.category]}</td>
                            <td className="num strong">
                              {item.quantityOnHand} {item.unit}
                            </td>
                            <td className="num">
                              {item.reorderLevel} {item.unit}
                            </td>
                            <td className="num money">{formatUGX(item.unitCost)}</td>
                            <td className="num money">{formatUGX(item.quantityOnHand * item.unitCost)}</td>
                            <td>
                              <Badge tone={isLow ? 'danger' : 'success'}>{isLow ? 'Low stock' : 'In stock'}</Badge>
                            </td>
                            <td>
                              <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                                <Button size="sm" variant="outline" onClick={() => openAdjust(item, 'receive')}>
                                  Receive
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => openAdjust(item, 'deduct')}>
                                  Deduct
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={adjusting !== null}
        onClose={() => setAdjusting(null)}
        title={adjusting ? `${mode === 'receive' ? 'Receive' : 'Deduct'} stock · ${adjusting.name}` : 'Adjust stock'}
        description={adjusting ? `${adjusting.quantityOnHand} ${adjusting.unit} currently on hand` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdjusting(null)}>
              Cancel
            </Button>
            <Button variant={mode === 'receive' ? 'primary' : 'danger'} loading={busy} onClick={() => void submitAdjust()}>
              {mode === 'receive' ? 'Add to stock' : 'Deduct from stock'}
            </Button>
          </>
        }
      >
        <form className="stack-sm" onSubmit={submitAdjust}>
          <div className="chip-row">
            <button type="button" className={`chip ${mode === 'receive' ? 'is-active' : ''}`} onClick={() => setMode('receive')}>
              Receive stock
            </button>
            <button type="button" className={`chip ${mode === 'deduct' ? 'is-active' : ''}`} onClick={() => setMode('deduct')}>
              Deduct stock
            </button>
          </div>
          <Field label={`Quantity (${adjusting?.unit ?? 'units'})`}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder="e.g. 10"
              autoFocus
            />
          </Field>
          <Field label="Reason" hint="Recorded in the audit log with your name.">
            <input
              className="input"
              list="stock-reasons"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Reason"
            />
            <datalist id="stock-reasons">
              {REASONS.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </Field>
          <div className="chip-row">
            {REASONS.map((option) => (
              <button key={option} type="button" className={`chip ${reason === option ? 'is-active' : ''}`} onClick={() => setReason(option)}>
                {option}
              </button>
            ))}
          </div>
        </form>
      </Modal>
    </div>
  );
}
