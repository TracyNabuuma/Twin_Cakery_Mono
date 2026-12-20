import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Pencil, Plus, Upload } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { Banner, PromoCode } from '@twin-cakery/domain';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatUGX } from '@/lib/format';
import { BRAND_ANIMATION, BRAND_ANIMATION_PATH } from '@/lib/storage';
import { Badge, Button, Card, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead, Tabs } from '@/components/ui';
import { useToast } from '@/components/Toast';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

function BrandAnimationCard() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  async function replace(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.type !== 'image/gif') {
      notify('Choose an animated GIF file.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      notify('Keep the GIF under 4 MB.', 'error');
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await readAsDataUrl(file);
      await api.admin.uploadImage(BRAND_ANIMATION_PATH, dataUrl);
      setVersion((v) => v + 1);
      notify('Cake-slice animation replaced. Customers see it on the next app refresh.');
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-body" style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <img
          src={`${BRAND_ANIMATION}?v=${version}`}
          alt="Cake-slice loading animation"
          width={72}
          height={72}
          style={{ borderRadius: 12, background: 'var(--surface-2, #f7efe0)', objectFit: 'contain' }}
        />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="strong">Cake-slice animation</div>
          <div className="small muted">
            Shown on the customer app splash, onboarding, loading and empty states. Upload a new animated GIF to replace it.
          </div>
        </div>
        <input ref={inputRef} type="file" accept="image/gif" style={{ display: 'none' }} onChange={(e) => void replace(e)} />
        <Button variant="outline" loading={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={15} /> Replace GIF
        </Button>
      </div>
    </div>
  );
}

function BannerModal({ initial, isNew, onClose, onSaved }: { initial: Banner; isNew: boolean; onClose: () => void; onSaved: () => void }) {
  const { notify } = useToast();
  const [draft, setDraft] = useState<Banner>(initial);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/gif', 'image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('Choose a GIF, PNG, JPEG or WebP image.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      notify('Keep the image under 4 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : file.type === 'image/gif' ? 'gif' : 'jpg';
      const dataUrl = await readAsDataUrl(file);
      const result = await api.admin.uploadImage(`banners/${draft.id}.${ext}`, dataUrl);
      setDraft((prev) => ({ ...prev, image: result.url }));
      notify('Banner image uploaded. Save the banner to apply it.');
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!draft.title.trim()) {
      notify('Add a banner title.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.admin.saveBanner({
        ...draft,
        title: draft.title.trim(),
        subtitle: draft.subtitle.trim(),
        image: draft.image?.trim() || null,
      });
      notify(isNew ? 'Banner added to the customer app.' : 'Banner saved.');
      onSaved();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add home banner' : 'Edit home banner'}
      description="Active banners rotate on the customer app home screen."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Save banner
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={save}>
        <Field label="Title" className="span-2">
          <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} autoFocus />
        </Field>
        <Field label="Subtitle" className="span-2">
          <input className="input" value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} />
        </Field>
        <Field label="Image URL" className="span-2" hint="Leave blank for the gold placeholder. Or upload a file below.">
          <input className="input" value={draft.image ?? ''} onChange={(e) => setDraft({ ...draft, image: e.target.value || null })} placeholder="https://…" />
        </Field>
        <div className="span-2" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {draft.image && (
            <img
              src={draft.image}
              alt="Banner preview"
              style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10, background: 'var(--surface-2, #f7efe0)' }}
            />
          )}
          <input ref={fileRef} type="file" accept="image/gif,image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={(e) => void uploadImage(e)} />
          <Button size="sm" variant="outline" loading={uploading} onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Upload image
          </Button>
        </div>
        <label className="span-2 inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
          <span>Active — show in the customer app</span>
        </label>
      </form>
    </Modal>
  );
}

function PromoModal({ initial, isNew, onClose, onSaved }: { initial: PromoCode; isNew: boolean; onClose: () => void; onSaved: () => void }) {
  const { notify } = useToast();
  const [draft, setDraft] = useState<PromoCode>(initial);
  const [valueInput, setValueInput] = useState(String(initial.value));
  const [minInput, setMinInput] = useState(String(initial.minSubtotal));
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const code = draft.code.trim().toUpperCase();
    if (!code) {
      notify('Enter a promo code.', 'error');
      return;
    }
    const value = Number(valueInput);
    const min = Number(minInput);
    if (!Number.isFinite(value) || value <= 0) {
      notify('Enter a discount value greater than zero.', 'error');
      return;
    }
    if (draft.kind === 'percent' && value > 100) {
      notify('A percentage discount cannot exceed 100%.', 'error');
      return;
    }
    if (!Number.isFinite(min) || min < 0) {
      notify('Enter a valid minimum subtotal.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.admin.savePromo({ ...draft, code, value, minSubtotal: min });
      notify(isNew ? `Promo ${code} created.` : `Promo ${code} saved.`);
      onSaved();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Create promo code' : `Edit promo · ${initial.code}`}
      description="Customers enter the code at checkout; the discount is validated and calculated server-side."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Save promo
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={save}>
        <Field label="Code" hint="Letters, numbers and dashes. Shown in uppercase.">
          <input
            className="input mono"
            value={draft.code}
            disabled={!isNew}
            onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
            placeholder="SWEET10"
            autoFocus
          />
        </Field>
        <Field label="Type">
          <select className="input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as PromoCode['kind'] })}>
            <option value="percent">Percentage off</option>
            <option value="fixed">Fixed amount off</option>
          </select>
        </Field>
        <Field label={draft.kind === 'percent' ? 'Discount (%)' : 'Discount (UGX)'}>
          <input className="input" type="number" min={0} step={draft.kind === 'percent' ? 1 : 500} value={valueInput} onChange={(e) => setValueInput(e.target.value)} />
        </Field>
        <Field label="Minimum subtotal (UGX)">
          <input className="input" type="number" min={0} step={1000} value={minInput} onChange={(e) => setMinInput(e.target.value)} />
        </Field>
        <label className="span-2 inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
          <span>Active — customers can redeem this code</span>
        </label>
      </form>
    </Modal>
  );
}

export function CustomerAppPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState('banners');
  const { data, loading, error, reload } = useAsync(async () => {
    const [banners, promos] = await Promise.all([api.admin.banners(), api.admin.promos()]);
    return { banners, promos };
  }, []);
  const [bannerEdit, setBannerEdit] = useState<{ banner: Banner; isNew: boolean } | null>(null);
  const [promoEdit, setPromoEdit] = useState<{ promo: PromoCode; isNew: boolean } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function toggleBanner(banner: Banner) {
    setBusyId(banner.id);
    try {
      await api.admin.saveBanner({ ...banner, active: !banner.active });
      notify(`${banner.title} ${banner.active ? 'hidden from' : 'shown in'} the customer app.`);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function togglePromo(promo: PromoCode) {
    setBusyId(promo.code);
    try {
      await api.admin.savePromo({ ...promo, active: !promo.active });
      notify(`Promo ${promo.code} ${promo.active ? 'deactivated' : 'activated'}.`);
      reload();
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  const banners = data?.banners ?? [];
  const promos = data?.promos ?? [];

  return (
    <div>
      <PageHead
        eyebrow="Customer app"
        title="Home banners & promos"
        subtitle="What customers see on the app home screen and the discount codes accepted at checkout."
        actions={
          <>
            <Button variant="outline" onClick={reload}>
              Refresh
            </Button>
            <Button
              onClick={() => {
                if (tab === 'banners') {
                  setBannerEdit({ banner: { id: `ban-${Date.now().toString(36)}`, title: '', subtitle: '', image: null, active: true }, isNew: true });
                } else {
                  setPromoEdit({ promo: { code: '', kind: 'percent', value: 10, minSubtotal: 0, active: true }, isNew: true });
                }
              }}
            >
              <Plus size={15} /> {tab === 'banners' ? 'Add banner' : 'Create promo'}
            </Button>
          </>
        }
      />
      <BrandAnimationCard />
      {loading && !data && <LoadingBlock label="Loading customer app content…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (
        <>
          <Tabs
            tabs={[
              { id: 'banners', label: 'Home banners', count: banners.length },
              { id: 'promos', label: 'Promo codes', count: promos.length },
            ]}
            active={tab}
            onChange={setTab}
          />

          {tab === 'banners' && (
            <Card>
              <div className="card-body flush">
                {banners.length === 0 ? (
                  <EmptyState title="No banners yet" body="Add a home banner to greet customers in the app." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Title</th>
                          <th>Subtitle</th>
                          <th>Image</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {banners.map((banner) => (
                          <tr key={banner.id}>
                            <td className="strong">{banner.title}</td>
                            <td>{banner.subtitle}</td>
                            <td>{banner.image ? <span className="small mono truncate">{banner.image}</span> : <span className="muted">Placeholder</span>}</td>
                            <td>
                              <Badge tone={banner.active ? 'success' : 'neutral'}>{banner.active ? 'Active' : 'Hidden'}</Badge>
                            </td>
                            <td>
                              <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                                <Button size="sm" variant="outline" onClick={() => setBannerEdit({ banner, isNew: false })}>
                                  <Pencil size={14} /> Edit
                                </Button>
                                <Button size="sm" variant="ghost" loading={busyId === banner.id} onClick={() => void toggleBanner(banner)}>
                                  {banner.active ? 'Hide' : 'Show'}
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
          )}

          {tab === 'promos' && (
            <Card>
              <div className="card-body flush">
                {promos.length === 0 ? (
                  <EmptyState title="No promo codes yet" body="Create a discount code for the customer app checkout." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Discount</th>
                          <th className="num">Minimum subtotal</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {promos.map((promo) => (
                          <tr key={promo.code}>
                            <td className="strong mono">{promo.code}</td>
                            <td>{promo.kind === 'percent' ? `${promo.value}% off` : `${formatUGX(promo.value)} off`}</td>
                            <td className="num money">{formatUGX(promo.minSubtotal)}</td>
                            <td>
                              <Badge tone={promo.active ? 'success' : 'neutral'}>{promo.active ? 'Active' : 'Inactive'}</Badge>
                            </td>
                            <td>
                              <div className="inline-actions" style={{ justifyContent: 'flex-end' }}>
                                <Button size="sm" variant="outline" onClick={() => setPromoEdit({ promo, isNew: false })}>
                                  <Pencil size={14} /> Edit
                                </Button>
                                <Button size="sm" variant="ghost" loading={busyId === promo.code} onClick={() => void togglePromo(promo)}>
                                  {promo.active ? 'Deactivate' : 'Activate'}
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
          )}
          <p className="small muted" style={{ marginTop: 12 }}>
            Changes are live for the next customer app refresh. The stub backend shares data through the browser&apos;s local storage on
            the same origin; the Supabase backend shares it across devices in phase 6.
          </p>
        </>
      )}

      {bannerEdit && (
        <BannerModal
          key={bannerEdit.banner.id}
          initial={bannerEdit.banner}
          isNew={bannerEdit.isNew}
          onClose={() => setBannerEdit(null)}
          onSaved={() => {
            setBannerEdit(null);
            reload();
          }}
        />
      )}
      {promoEdit && (
        <PromoModal
          key={promoEdit.promo.code || 'new-promo'}
          initial={promoEdit.promo}
          isNew={promoEdit.isNew}
          onClose={() => setPromoEdit(null)}
          onSaved={() => {
            setPromoEdit(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
