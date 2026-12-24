import { useState, type FormEvent } from 'react';
import { api } from '@twin-cakery/api-client';
import type { CustomCakeRequest } from '@twin-cakery/domain';
import { useAuth } from '@/lib/auth';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatDate, formatUGX } from '@/lib/format';
import { Badge, Button, Card, CardHead, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead } from '@/components/ui';
import { useToast } from '@/components/Toast';

function requestTone(status: CustomCakeRequest['status']): string {
  if (status === 'quoted') return 'warning';
  if (status === 'accepted') return 'success';
  if (status === 'declined') return 'danger';
  return 'info';
}

export function RequestsPage() {
  const staff = useAuth().staff!;
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(() => api.ops.customRequests(staff), [staff.id]);
  const [quoteFor, setQuoteFor] = useState<CustomCakeRequest | null>(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitQuote(event?: FormEvent) {
    event?.preventDefault();
    if (!quoteFor) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      notify('Enter a quote amount greater than zero.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.ops.quoteRequest(quoteFor.id, value, staff.name);
      notify(`Quote of ${formatUGX(value)} sent for ${quoteFor.occasion}.`);
      setQuoteFor(null);
      setAmount('');
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const requests = data ? [...data].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) : [];
  const awaiting = requests.filter((request) => request.status === 'submitted').length;

  return (
    <div>
      <PageHead
        eyebrow="Sales"
        title="Custom cake requests"
        subtitle="Design requests from the customer app. Send a quote and the customer accepts it in the app."
        actions={
          <Button variant="outline" onClick={reload}>
            Refresh
          </Button>
        }
      />
      {loading && !data && <LoadingBlock label="Loading custom requests…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <div className="stack">
          <div className="grid grid-3">
            <div className="stat-card">
              <div className="stat-label">Total requests</div>
              <div className="stat-value">{requests.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Awaiting quote</div>
              <div className="stat-value">{awaiting}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Quoted value</div>
              <div className="stat-value money">{formatUGX(requests.reduce((sum, r) => sum + (r.quoteAmount ?? 0), 0))}</div>
            </div>
          </div>

          <Card>
            <CardHead title={`Requests (${requests.length})`} subtitle="Newest first" />
            <div className="card-body flush">
              {requests.length === 0 ? (
                <EmptyState title="No custom cake requests yet" body="When a customer submits a custom cake request in the app, it lands here for a quote." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Occasion</th>
                        <th>Details</th>
                        <th>Needed for</th>
                        <th className="num">Budget</th>
                        <th className="num">Quote</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {requests.map((request) => (
                        <tr key={request.id}>
                          <td>
                            <div className="strong">{request.occasion}</div>
                            <div className="small muted">{request.servings} servings · {request.tiers} tier{request.tiers === 1 ? '' : 's'}</div>
                            {request.customerName && (
                              <div className="small muted">
                                {request.customerName} · {request.customerPhone}
                                {request.source === 'website' ? ' · Website' : ''}
                              </div>
                            )}
                          </td>
                          <td>
                            <div>{request.flavour} / {request.filling}</div>
                            {request.message && <div className="small muted">“{request.message}”</div>}
                            {request.notes && <div className="small muted">{request.notes}</div>}
                            {request.referencePhotoNames.length > 0 && (
                              <div className="small muted">Photos: {request.referencePhotoNames.join(', ')}</div>
                            )}
                            {(request.referencePhotos?.length ?? 0) > 0 && (
                              <div className="small">
                                {(request.referencePhotos ?? []).map((url, index) => (
                                  <a key={url} href={url} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                                    Photo {index + 1}
                                  </a>
                                ))}
                              </div>
                            )}
                            {request.referenceAudio && (
                              <div className="small">
                                <a href={request.referenceAudio} target="_blank" rel="noreferrer">Audio reference</a>
                              </div>
                            )}
                            {request.referenceVideo && (
                              <div className="small">
                                <a href={request.referenceVideo} target="_blank" rel="noreferrer">Video reference</a>
                              </div>
                            )}
                          </td>
                          <td>{formatDate(request.neededFor)}</td>
                          <td className="num money">{formatUGX(request.budget)}</td>
                          <td className="num money">{request.quoteAmount !== null ? formatUGX(request.quoteAmount) : '—'}</td>
                          <td>
                            <Badge tone={requestTone(request.status)}>{request.status}</Badge>
                          </td>
                          <td>
                            {request.status === 'submitted' ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setQuoteFor(request);
                                  setAmount(String(request.budget || ''));
                                }}
                              >
                                Send quote
                              </Button>
                            ) : request.status === 'quoted' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setQuoteFor(request);
                                  setAmount(String(request.quoteAmount ?? ''));
                                }}
                              >
                                Update quote
                              </Button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={quoteFor !== null}
        onClose={() => setQuoteFor(null)}
        title={quoteFor ? `Quote · ${quoteFor.occasion}` : 'Quote'}
        description={quoteFor ? `${quoteFor.servings} servings, ${quoteFor.flavour} / ${quoteFor.filling}, needed ${formatDate(quoteFor.neededFor)}` : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setQuoteFor(null)}>
              Cancel
            </Button>
            <Button onClick={(event) => void submitQuote(event)} loading={busy}>
              Send quote
            </Button>
          </>
        }
      >
        <form onSubmit={submitQuote}>
          <Field label="Quote amount (UGX)" hint="The customer pays a deposit on acceptance.">
            <input
              className="input"
              type="number"
              min={1}
              step={5000}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              autoFocus
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
