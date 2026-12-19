import { useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, MessageSquare, PencilLine, XCircle } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { STATUS_LABEL, canManagerCancel, formatUGX, nextStatus } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import {
  FULFILMENT_LABELS,
  PAY_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SOURCE_LABELS,
  formatDateTime,
  orderStatusLabel,
  paymentTone,
  statusTone,
} from '@/lib/format';
import { Badge, Button, Card, CardHead, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const [feeValue, setFeeValue] = useState('');

  const { data, loading, error, reload } = useAsync(async () => {
    if (!id) return null;
    const [order, intents] = await Promise.all([api.orders.get(id), api.payments.listForOrder(id)]);
    return { order, intents };
  }, [id]);

  if (!id) return <Navigate to="/orders" replace />;

  async function run(label: string, action: () => Promise<unknown>, success: string) {
    setBusy(label);
    try {
      await action();
      notify(success);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function submitFee(event?: FormEvent) {
    event?.preventDefault();
    if (!data?.order) return;
    const fee = Number(feeValue);
    if (!Number.isFinite(fee) || fee < 0) {
      notify('Enter a valid delivery fee.', 'error');
      return;
    }
    setBusy('fee');
    try {
      await api.ops.overrideFee(data.order.id, fee, staff.name);
      notify('Delivery fee overridden and audit-logged.');
      setFeeOpen(false);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  }

  const order = data?.order ?? null;
  const intents = data?.intents ?? [];

  return (
    <div>
      <Link to="/orders" className="btn btn-ghost btn-sm" style={{ marginBottom: 10 }}>
        <ArrowLeft size={15} /> All orders
      </Link>

      {loading && !data && <LoadingBlock label="Loading order…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}

      {data && !order && (
        <Card>
          <div className="card-body">
            <EmptyState title="Order not found" body="It may have been removed." action={<Link className="btn btn-outline btn-sm" to="/orders">Back to orders</Link>} />
          </div>
        </Card>
      )}

      {order && (
        <div className="stack">
          <PageHead
            eyebrow={`Order · ${SOURCE_LABELS[order.source]}`}
            title={order.orderNumber}
            subtitle={`Placed ${formatDateTime(order.createdAt)} · ${FULFILMENT_LABELS[order.fulfilment]}${order.scheduledFor ? ` · scheduled ${formatDateTime(order.scheduledFor)}` : ''}`}
            actions={
              <>
                {order.status === 'AWAITING_CONFIRMATION' && (
                  <Button
                    loading={busy === 'confirm'}
                    onClick={() => run('confirm', () => api.ops.confirm(order.id, staff.name), 'Order accepted.')}
                  >
                    <Check size={15} /> Accept order
                  </Button>
                )}
                {order.status !== 'AWAITING_CONFIRMATION' && (() => {
                  const next = nextStatus(order, order.status);
                  return next ? (
                    <Button
                      variant="strong"
                      loading={busy === 'advance'}
                      onClick={() => run('advance', () => api.ops.advance(order.id, staff), `Order moved to ${STATUS_LABEL[next]}.`)}
                    >
                      Advance to {STATUS_LABEL[next]}
                    </Button>
                  ) : null;
                })()}
                {order.fulfilment !== 'pickup' && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setFeeValue(String(order.deliveryFee));
                      setFeeOpen(true);
                    }}
                  >
                    <PencilLine size={15} /> Override fee
                  </Button>
                )}
                {canManagerCancel(order.status) && (
                  <Button
                    variant="danger"
                    loading={busy === 'cancel'}
                    onClick={() => {
                      const reason = window.prompt('Reason for cancelling this order?');
                      if (!reason || !reason.trim()) return;
                      void run('cancel', () => api.ops.cancelOrder(order.id, staff.name, reason.trim()), 'Order cancelled.');
                    }}
                  >
                    <XCircle size={15} /> Cancel
                  </Button>
                )}
              </>
            }
          />

          <div className="inline-actions">
            <Badge tone={statusTone(order.status)}>{orderStatusLabel(order.status)}</Badge>
            <Badge tone={paymentTone(order.paymentStatus)}>{PAYMENT_STATUS_LABELS[order.paymentStatus]}</Badge>
            <Badge tone="neutral">{FULFILMENT_LABELS[order.fulfilment]}</Badge>
            {order.feeOverridden && <Badge tone="warning">Fee overridden</Badge>}
            {order.source === 'walk_in' && <Badge tone="info">Walk-in</Badge>}
          </div>

          <div className="grid grid-2">
            <Card>
              <CardHead title="Customer & fulfilment" subtitle={`Customer: ${order.customerId ?? 'Guest'}`} />
              <div className="card-body">
                <dl className="kv">
                  <dt>Fulfilment</dt>
                  <dd>{FULFILMENT_LABELS[order.fulfilment]}</dd>
                  <dt>Scheduled for</dt>
                  <dd>{order.scheduledFor ? formatDateTime(order.scheduledFor) : 'As soon as possible'}</dd>
                  {order.address && (
                    <>
                      <dt>Address</dt>
                      <dd>
                        {[order.address.line, order.address.plot, order.address.building, order.address.landmark].filter(Boolean).join(', ')}
                        {order.address.directions && <div className="small muted">{order.address.directions}</div>}
                      </dd>
                      <dt>Drop-off</dt>
                      <dd>{order.address.dropOffPreference.replace(/_/g, ' ')}</dd>
                    </>
                  )}
                  {order.carDetails && (
                    <>
                      <dt>Car</dt>
                      <dd>
                        {order.carDetails.colour} {order.carDetails.makeModel} · {order.carDetails.plate}
                      </dd>
                      <dt>Arrived</dt>
                      <dd>{order.arrivedAt ? formatDateTime(order.arrivedAt) : 'Not yet'}</dd>
                    </>
                  )}
                  {order.note && (
                    <>
                      <dt>Order note</dt>
                      <dd>{order.note}</dd>
                    </>
                  )}
                  <dt>Last updated</dt>
                  <dd>{formatDateTime(order.updatedAt)}</dd>
                </dl>
                <div style={{ marginTop: 14 }}>
                  <Link to={`/chat?order=${order.id}`} className="btn btn-outline btn-sm">
                    <MessageSquare size={14} /> Customer conversations
                  </Link>
                </div>
              </div>
            </Card>

            <Card>
              <CardHead title="Payment summary" subtitle="All amounts are calculated server-side" />
              <div className="card-body">
                <dl className="kv">
                  <dt>Subtotal</dt>
                  <dd className="money">{formatUGX(order.subtotal)}</dd>
                  <dt>Discount</dt>
                  <dd className="money">− {formatUGX(order.discount)}</dd>
                  <dt>Delivery fee</dt>
                  <dd className="money">{formatUGX(order.deliveryFee)}</dd>
                  {order.giftCardApplied ? (
                    <>
                      <dt>Gift card {order.giftCardCode ?? ''}</dt>
                      <dd className="money">− {formatUGX(order.giftCardApplied)}</dd>
                    </>
                  ) : null}
                  {order.pointsRedeemed ? (
                    <>
                      <dt>Points redeemed</dt>
                      <dd>{order.pointsRedeemed} pts</dd>
                    </>
                  ) : null}
                  <dt>Order total</dt>
                  <dd className="strong money">{formatUGX(order.total)}</dd>
                  <dt>Amount paid</dt>
                  <dd className="money">{formatUGX(order.amountPaid)}</dd>
                  <dt>Balance due</dt>
                  <dd className="strong money">{formatUGX(order.balanceDue)}</dd>
                  {order.promoCode && (
                    <>
                      <dt>Promo code</dt>
                      <dd className="mono">{order.promoCode}</dd>
                    </>
                  )}
                  {order.pointsEarned !== undefined && (
                    <>
                      <dt>Points earned</dt>
                      <dd>{order.pointsEarned}</dd>
                    </>
                  )}
                </dl>
              </div>
            </Card>
          </div>

          <Card>
            <CardHead title={`Items (${order.items.length})`} />
            <div className="card-body flush">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Options</th>
                      <th className="num">Qty</th>
                      <th className="num">Unit price</th>
                      <th className="num">Line total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="strong">{item.productName}</div>
                          <div className="small muted">{item.fulfilment === 'stock' ? 'Shelf item' : 'Made to order'}{item.note ? ` · ${item.note}` : ''}</div>
                        </td>
                        <td>{item.optionLabels.length > 0 ? item.optionLabels.join(', ') : <span className="muted">—</span>}</td>
                        <td className="num">{item.quantity}</td>
                        <td className="num money">{formatUGX(item.unitPrice)}</td>
                        <td className="num money">{formatUGX(item.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          <div className="grid grid-2">
            <Card>
              <CardHead title="Payment attempts" subtitle="Reconciliation across Pesapal / mobile money / cash" />
              <div className="card-body flush">
                {intents.length === 0 ? (
                  <EmptyState title="No payment intents yet" body="Cash on delivery settles when the order is completed." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Method</th>
                          <th>Kind</th>
                          <th>Status</th>
                          <th className="num">Amount</th>
                          <th>Reference</th>
                        </tr>
                      </thead>
                      <tbody>
                        {intents.map((intent) => (
                          <tr key={intent.id}>
                            <td>{PAY_METHOD_LABELS[intent.method]}</td>
                            <td>{intent.kind}</td>
                            <td>
                              <Badge tone={intent.status === 'paid' ? 'success' : intent.status === 'failed' ? 'danger' : intent.status === 'pending' ? 'warning' : 'neutral'}>
                                {intent.status}
                              </Badge>
                            </td>
                            <td className="num money">{formatUGX(intent.amount)}</td>
                            <td>
                              <span className="mono">{intent.providerReference}</span>
                              <div className="small muted">{formatDateTime(intent.createdAt)}{intent.settledAt ? ` → ${formatDateTime(intent.settledAt)}` : ''}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <CardHead title="Status history" />
              <div className="card-body">
                {[...order.history].reverse().map((entry, index) => (
                  <div key={`${entry.status}-${entry.at}-${index}`} className="list-row">
                    <div>
                      <div className="strong">{orderStatusLabel(entry.status)}</div>
                      <div className="small muted">
                        {formatDateTime(entry.at)} · {entry.changedBy}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </div>
                    </div>
                    {index === 0 && <Badge tone={statusTone(entry.status)}>Current</Badge>}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      <Modal
        open={feeOpen}
        onClose={() => setFeeOpen(false)}
        title="Override delivery fee"
        description="This changes the fee for this order only. The change is written to the audit log."
        footer={
          <>
            <Button variant="ghost" onClick={() => setFeeOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy === 'fee'} onClick={(event) => void submitFee(event)}>
              Save fee
            </Button>
          </>
        }
      >
        <form onSubmit={submitFee}>
          <Field label="New delivery fee (UGX)" hint="Use 0 for free delivery.">
            <input
              className="input"
              type="number"
              min={0}
              step={500}
              value={feeValue}
              onChange={(event) => setFeeValue(event.target.value)}
              autoFocus
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
