import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@twin-cakery/api-client';
import type { Delivery, DeliveryZone } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDateTime, formatUGX } from '@/lib/format';
import { Badge, Button, Card, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead, Tabs } from '@/components/ui';
import { useToast } from '@/components/Toast';

function deliveryTone(status: Delivery['status']): string {
  if (status === 'DELIVERED') return 'success';
  if (status === 'FAILED') return 'danger';
  if (status === 'IN_TRANSIT') return 'info';
  if (status === 'ASSIGNED') return 'gold';
  return 'neutral';
}

export function DeliveriesPage() {
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const [tab, setTab] = useState('deliveries');
  const [busy, setBusy] = useState<string | null>(null);

  const deliveriesState = useAsync(async () => {
    const [deliveries, members] = await Promise.all([api.ops.deliveries(staff), api.ops.staff()]);
    return { deliveries, riders: members.filter((member) => member.role === 'rider' && member.active) };
  }, [staff.id]);

  const zonesState = useAsync(() => api.admin.zones(), []);
  const [feeDrafts, setFeeDrafts] = useState<Record<string, string>>({});
  const [zoneModal, setZoneModal] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneFee, setZoneFee] = useState('');

  async function run(label: string, action: () => Promise<unknown>, success: string) {
    setBusy(label);
    try {
      await action();
      notify(success);
      deliveriesState.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function saveZone(zone: DeliveryZone) {
    setBusy(`zone-${zone.id}`);
    try {
      await api.admin.saveZone(zone);
      notify(`${zone.name} saved. New orders use the updated fee.`);
      setFeeDrafts((current) => {
        const next = { ...current };
        delete next[zone.id];
        return next;
      });
      zonesState.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function addZone(event?: FormEvent) {
    event?.preventDefault();
    const fee = Number(zoneFee);
    if (!zoneName.trim()) {
      notify('Enter a zone name.', 'error');
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      notify('Enter a valid delivery fee.', 'error');
      return;
    }
    setBusy('zone-new');
    try {
      await api.admin.saveZone({ id: `zone-${Date.now().toString(36)}`, name: zoneName.trim(), fee, active: true });
      notify(`${zoneName.trim()} added.`);
      setZoneModal(false);
      setZoneName('');
      setZoneFee('');
      zonesState.reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  }

  const deliveries = deliveriesState.data?.deliveries ?? [];
  const riders = deliveriesState.data?.riders ?? [];
  const zones = zonesState.data ?? [];
  const summary = useMemo(
    () => ({
      pending: deliveries.filter((d) => d.status === 'PENDING').length,
      assigned: deliveries.filter((d) => d.status === 'ASSIGNED').length,
      transit: deliveries.filter((d) => d.status === 'IN_TRANSIT').length,
      delivered: deliveries.filter((d) => d.status === 'DELIVERED').length,
      failed: deliveries.filter((d) => d.status === 'FAILED').length,
    }),
    [deliveries],
  );

  return (
    <div>
      <PageHead
        eyebrow="Delivery"
        title="Deliveries & zones"
        subtitle="Assign riders, dispatch and close out deliveries. Zone fees can be edited at any time; override a single order from the order screen."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              deliveriesState.reload();
              zonesState.reload();
            }}
          >
            Refresh
          </Button>
        }
      />

      <Tabs
        tabs={[
          { id: 'deliveries', label: 'Deliveries', count: deliveries.length },
          { id: 'zones', label: 'Delivery zones', count: zones.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'deliveries' && (
        <div className="stack">
          {deliveriesState.loading && !deliveriesState.data && <LoadingBlock label="Loading deliveries…" />}
          {deliveriesState.error && <ErrorBlock message={deliveriesState.error} onRetry={deliveriesState.reload} />}
          {deliveriesState.data && (
            <>
              <div className="grid grid-4">
                <div className="stat-card">
                  <div className="stat-label">Pending</div>
                  <div className="stat-value">{summary.pending}</div>
                  <div className="stat-hint">Waiting for a rider</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Out for delivery</div>
                  <div className="stat-value">{summary.assigned + summary.transit}</div>
                  <div className="stat-hint">{summary.transit} in transit</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Delivered</div>
                  <div className="stat-value">{summary.delivered}</div>
                  <div className="stat-hint">Completed handovers</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Failed</div>
                  <div className="stat-value">{summary.failed}</div>
                  <div className="stat-hint">Reschedule with the customer</div>
                </div>
              </div>

              <Card>
                <div className="card-body flush">
                  {deliveries.length === 0 ? (
                    <EmptyState title="No deliveries yet" body="Deliveries appear when a delivery or bring-to-my-car order is accepted by staff." />
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Order</th>
                            <th>Address</th>
                            <th>Rider</th>
                            <th>Status</th>
                            <th className="num">Fee</th>
                            <th>Created</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {deliveries.map((delivery) => (
                            <tr key={delivery.id}>
                              <td>
                                <Link to={`/orders/${delivery.orderId}`} className="strong">
                                  {delivery.orderNumber}
                                </Link>
                                <div className="small muted mono">{delivery.id}</div>
                              </td>
                              <td>
                                <div className="truncate" title={delivery.addressLine}>
                                  {delivery.addressLine}
                                </div>
                                <div className="small muted">{delivery.zoneId ?? 'No zone'}</div>
                              </td>
                              <td>
                                {delivery.status === 'DELIVERED' || delivery.status === 'FAILED' ? (
                                  delivery.riderName ?? <span className="muted">Unassigned</span>
                                ) : (
                                  <select
                                    className="input input-sm"
                                    aria-label={`Assign rider for ${delivery.orderNumber}`}
                                    value={delivery.riderId ?? ''}
                                    disabled={busy !== null || riders.length === 0}
                                    onChange={(event) => {
                                      const riderId = event.target.value;
                                      if (!riderId) return;
                                      void run(`assign-${delivery.id}`, () => api.ops.assignRider(delivery.id, riderId, staff.name), `Rider assigned to ${delivery.orderNumber}.`);
                                    }}
                                  >
                                    <option value="">Choose rider</option>
                                    {riders.map((rider) => (
                                      <option key={rider.id} value={rider.id}>
                                        {rider.name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </td>
                              <td>
                                <Badge tone={deliveryTone(delivery.status)}>{delivery.status.replace('_', ' ').toLowerCase()}</Badge>
                                {delivery.deliveredAt && <div className="small muted">{formatDateTime(delivery.deliveredAt)}</div>}
                              </td>
                              <td className="num money">{formatUGX(delivery.fee)}</td>
                              <td>{formatDateTime(delivery.createdAt)}</td>
                              <td>
                                <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                                  {(delivery.status === 'PENDING' || delivery.status === 'ASSIGNED') && (
                                    <Button
                                      size="sm"
                                      loading={busy === `dispatch-${delivery.id}`}
                                      disabled={!delivery.riderId || busy !== null}
                                      onClick={() => run(`dispatch-${delivery.id}`, () => api.ops.dispatchDelivery(delivery.id, staff.name), `${delivery.orderNumber} is on the way.`)}
                                    >
                                      Dispatch
                                    </Button>
                                  )}
                                  {(delivery.status === 'ASSIGNED' || delivery.status === 'IN_TRANSIT') && (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        loading={busy === `complete-${delivery.id}`}
                                        onClick={() => run(`complete-${delivery.id}`, () => api.ops.completeDelivery(delivery.id, staff.name), `${delivery.orderNumber} delivered.`)}
                                      >
                                        Delivered
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="danger"
                                        onClick={() => {
                                          const reason = window.prompt('What went wrong with this delivery?');
                                          if (!reason || !reason.trim()) return;
                                          void run(`fail-${delivery.id}`, () => api.ops.failDelivery(delivery.id, staff.name, reason.trim()), `${delivery.orderNumber} marked failed.`);
                                        }}
                                      >
                                        Failed
                                      </Button>
                                    </>
                                  )}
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
              {riders.length === 0 && <div className="note-box">No active rider accounts exist. Add a staff member with the Rider role before dispatching.</div>}
            </>
          )}
        </div>
      )}

      {tab === 'zones' && (
        <div className="stack">
          {zonesState.loading && !zonesState.data && <LoadingBlock label="Loading delivery zones…" />}
          {zonesState.error && <ErrorBlock message={zonesState.error} onRetry={zonesState.reload} />}
          {zonesState.data && (
            <Card>
              <div className="card-head">
                <div>
                  <h2 className="card-title">Zone delivery fees</h2>
                  <p className="card-sub">Fee changes apply to new orders immediately. Existing orders keep their agreed fee unless overridden.</p>
                </div>
                <div className="card-actions">
                  <Button size="sm" onClick={() => setZoneModal(true)}>
                    Add zone
                  </Button>
                </div>
              </div>
              <div className="card-body flush">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Zone</th>
                        <th>Zone ID</th>
                        <th className="num">Delivery fee (UGX)</th>
                        <th>Active</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {zones.map((zone) => {
                        const draft = feeDrafts[zone.id] ?? String(zone.fee);
                        const dirty = draft !== String(zone.fee);
                        return (
                          <tr key={zone.id}>
                            <td className="strong">{zone.name}</td>
                            <td className="mono muted">{zone.id}</td>
                            <td className="num">
                              <input
                                className="input input-sm"
                                style={{ width: 120, textAlign: 'right' }}
                                type="number"
                                min={0}
                                step={500}
                                aria-label={`Delivery fee for ${zone.name}`}
                                value={draft}
                                onChange={(event) => setFeeDrafts((current) => ({ ...current, [zone.id]: event.target.value }))}
                              />
                            </td>
                            <td>
                              <label className="inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={zone.active}
                                  onChange={(event) => void saveZone({ ...zone, active: event.target.checked })}
                                  disabled={busy !== null}
                                />
                                <span className="small">{zone.active ? 'Active' : 'Inactive'}</span>
                              </label>
                            </td>
                            <td>
                              <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                                <Button
                                  size="sm"
                                  disabled={!dirty || busy !== null}
                                  loading={busy === `zone-${zone.id}`}
                                  onClick={() => {
                                    const fee = Number(draft);
                                    if (!Number.isFinite(fee) || fee < 0) {
                                      notify('Enter a valid delivery fee.', 'error');
                                      return;
                                    }
                                    void saveZone({ ...zone, fee });
                                  }}
                                >
                                  Save fee
                                </Button>
                                {dirty && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                      setFeeDrafts((current) => {
                                        const next = { ...current };
                                        delete next[zone.id];
                                        return next;
                                      })
                                    }
                                  >
                                    Reset
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      <Modal
        open={zoneModal}
        onClose={() => setZoneModal(false)}
        title="Add delivery zone"
        description="Customers pick a zone at checkout; the fee is added to their order."
        footer={
          <>
            <Button variant="ghost" onClick={() => setZoneModal(false)}>
              Cancel
            </Button>
            <Button loading={busy === 'zone-new'} onClick={() => void addZone()}>
              Add zone
            </Button>
          </>
        }
      >
        <form className="form-grid" onSubmit={addZone}>
          <Field label="Zone name" className="span-2">
            <input className="input" value={zoneName} onChange={(event) => setZoneName(event.target.value)} placeholder="e.g. Entebbe Road" autoFocus />
          </Field>
          <Field label="Delivery fee (UGX)">
            <input className="input" type="number" min={0} step={500} value={zoneFee} onChange={(event) => setZoneFee(event.target.value)} placeholder="7000" />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
