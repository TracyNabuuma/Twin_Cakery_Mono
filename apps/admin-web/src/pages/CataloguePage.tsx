import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import type { Category, OptionChoice, OptionGroup, Product } from '@twin-cakery/domain';
import { errorMessage, useAsync } from '@/lib/hooks';
import { formatUGX } from '@/lib/format';
import { ImageUploadField } from '@/components/ImageUpload';
import { Badge, Button, Card, EmptyState, ErrorBlock, Field, LoadingBlock, Modal, PageHead, Tabs } from '@/components/ui';
import { useToast } from '@/components/Toast';

function ProductEditorModal({
  initial,
  isNew,
  categories,
  onClose,
  onSaved,
}: {
  initial: Product;
  isNew: boolean;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [draft, setDraft] = useState<Product>(() => JSON.parse(JSON.stringify(initial)) as Product);
  const [priceInput, setPriceInput] = useState(String(initial.basePrice));
  const [stockInput, setStockInput] = useState(initial.stock === null ? '' : String(initial.stock));
  const [tagsInput, setTagsInput] = useState(initial.tags.join(', '));
  const [saving, setSaving] = useState(false);

  const category = categories.find((c) => c.id === draft.categoryId);
  const update = (patch: Partial<Product>) => setDraft((prev) => ({ ...prev, ...patch }));
  const extraImages = draft.images ?? [];
  const extraSlots = Math.max(4, extraImages.length);
  const setExtraImage = (index: number, url: string | null) => {
    const next = [...extraImages];
    while (next.length <= index) next.push('');
    next[index] = url ?? '';
    update({ images: next });
  };

  const updateGroup = (groupId: string, patch: Partial<OptionGroup>) =>
    setDraft((prev) => ({
      ...prev,
      optionGroups: prev.optionGroups.map((group) => (group.id === groupId ? { ...group, ...patch } : group)),
    }));

  const addGroup = () =>
    setDraft((prev) => ({
      ...prev,
      optionGroups: [
        ...prev.optionGroups,
        { id: `og-${Date.now().toString(36)}`, name: '', mandatory: false, kind: 'single', choices: [] },
      ],
    }));

  const removeGroup = (groupId: string) =>
    setDraft((prev) => ({ ...prev, optionGroups: prev.optionGroups.filter((group) => group.id !== groupId) }));

  const addChoice = (groupId: string) =>
    updateGroup(groupId, {
      choices: [
        ...(draft.optionGroups.find((g) => g.id === groupId)?.choices ?? []),
        { id: `choice-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`, label: '', priceDelta: 0 },
      ],
    });

  const updateChoice = (groupId: string, choiceId: string, patch: Partial<OptionChoice>) =>
    setDraft((prev) => ({
      ...prev,
      optionGroups: prev.optionGroups.map((group) =>
        group.id === groupId
          ? { ...group, choices: group.choices.map((choice) => (choice.id === choiceId ? { ...choice, ...patch } : choice)) }
          : group,
      ),
    }));

  const removeChoice = (groupId: string, choiceId: string) =>
    setDraft((prev) => ({
      ...prev,
      optionGroups: prev.optionGroups.map((group) =>
        group.id === groupId ? { ...group, choices: group.choices.filter((choice) => choice.id !== choiceId) } : group,
      ),
    }));

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!draft.name.trim()) {
      notify('Give the product a name.', 'error');
      return;
    }
    if (!draft.sku.trim()) {
      notify('Add a SKU.', 'error');
      return;
    }
    if (!draft.categoryId || !category) {
      notify('Choose a category.', 'error');
      return;
    }
    const price = Number(priceInput);
    if (!Number.isFinite(price) || price < 0) {
      notify('Enter a valid base price.', 'error');
      return;
    }
    const lead = Number(draft.leadTimeHours);
    if (!Number.isFinite(lead) || lead < 0) {
      notify('Enter a valid lead time.', 'error');
      return;
    }
    const normalizedGroups = draft.optionGroups
      .filter((group) => group.name.trim())
      .map((group) => ({
        ...group,
        name: group.name.trim(),
        choices: group.choices
          .filter((choice) => choice.label.trim())
          .map((choice) => ({ ...choice, label: choice.label.trim(), priceDelta: Number(choice.priceDelta) || 0 })),
      }));
    for (const group of normalizedGroups) {
      if (group.choices.length === 0) {
        notify(`Add at least one choice to “${group.name}” or remove the group.`, 'error');
        return;
      }
    }
    const stockValue = draft.fulfilment === 'stock' ? Number(stockInput) : null;
    if (draft.fulfilment === 'stock' && (stockValue === null || !Number.isFinite(stockValue) || stockValue < 0)) {
      notify('Enter the units on the shelf.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.admin.saveProduct({
        ...draft,
        name: draft.name.trim(),
        sku: draft.sku.trim().toUpperCase(),
        description: draft.description.trim(),
        subcategory: draft.subcategory.trim(),
        basePrice: price,
        leadTimeHours: draft.fulfilment === 'stock' ? 0 : lead,
        stock: stockValue,
        tags: tagsInput
          .split(',')
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean),
        images: extraImages.map((url) => (url ?? '').trim()).filter(Boolean),
        optionGroups: normalizedGroups,
      });
      notify(isNew ? `${draft.name.trim()} added to the catalogue.` : `${draft.name.trim()} saved.`);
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
      wide
      title={isNew ? 'Add product' : `Edit product · ${initial.name}`}
      description="Saved products appear in the customer app immediately when active and visible in the catalogue."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            {isNew ? 'Add product' : 'Save product'}
          </Button>
        </>
      }
    >
      <form className="stack" onSubmit={save}>
        <div className="form-grid">
          <Field label="Product name" className="span-2">
            <input className="input" value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="e.g. Mango Cheesecake" autoFocus />
          </Field>
          <Field label="SKU">
            <input className="input" value={draft.sku} onChange={(e) => update({ sku: e.target.value })} placeholder="TC-CK-010" />
          </Field>
          <Field label="Category">
            <select
              className="input"
              value={draft.categoryId}
              onChange={(e) => {
                const next = categories.find((c) => c.id === e.target.value);
                update({ categoryId: e.target.value, subcategory: next?.subcategories[0] ?? '' });
              }}
            >
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Subcategory">
            <input
              className="input"
              list="category-subcategories"
              value={draft.subcategory}
              onChange={(e) => update({ subcategory: e.target.value })}
              placeholder="Optional"
            />
            <datalist id="category-subcategories">
              {(category?.subcategories ?? []).map((sub) => (
                <option key={sub} value={sub} />
              ))}
            </datalist>
          </Field>
          <Field label="Base price (UGX)">
            <input className="input" type="number" min={0} step={500} value={priceInput} onChange={(e) => setPriceInput(e.target.value)} />
          </Field>
          <Field label="Description" className="span-2">
            <textarea className="input" value={draft.description} onChange={(e) => update({ description: e.target.value })} placeholder="What makes this bake special?" />
          </Field>
          <Field label="Fulfilment">
            <select
              className="input"
              value={draft.fulfilment}
              onChange={(e) => {
                const next = e.target.value as Product['fulfilment'];
                update({ fulfilment: next });
                if (next === 'stock' && stockInput === '') setStockInput('0');
              }}
            >
              <option value="stock">Ready stock (on the shelf)</option>
              <option value="made_to_order">Made to order (kitchen)</option>
            </select>
          </Field>
          {draft.fulfilment === 'stock' ? (
            <Field label="Units on the shelf">
              <input className="input" type="number" min={0} step={1} value={stockInput} onChange={(e) => setStockInput(e.target.value)} />
            </Field>
          ) : (
            <Field label="Lead time (hours)" hint="Minimum notice before pickup or delivery.">
              <input className="input" type="number" min={0} step={1} value={String(draft.leadTimeHours)} onChange={(e) => update({ leadTimeHours: Number(e.target.value) || 0 })} />
            </Field>
          )}
          <ImageUploadField
            label="Product image"
            hint="Main image. Shown on the menu cards and first in the product details carousel."
            value={draft.image}
            onChange={(image) => update({ image })}
            path={`products/${draft.id}`}
            recommended="800×800 px (square)"
            aspect={1}
          />
          {Array.from({ length: extraSlots }).map((_, index) => (
            <ImageUploadField
              key={index}
              label={`Image ${index + 2}`}
              hint={index === 0 ? 'Optional. Add more product photos. Images 2 and up slide automatically on the product details page.' : undefined}
              value={extraImages[index] || null}
              onChange={(url) => setExtraImage(index, url)}
              path={`products/${draft.id}-extra-${index + 1}`}
              recommended="800×800 px (square)"
              aspect={1}
            />
          ))}
          <Field label="Tags" hint="Comma separated, e.g. bestseller, new">
            <input className="input" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="bestseller" />
          </Field>
          <div className="span-2 inline-actions" style={{ gap: 18 }}>
            <label className="inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={draft.active} onChange={(e) => update({ active: e.target.checked })} />
              <span>Active (orderable)</span>
            </label>
            <label className="inline-actions" style={{ gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={draft.catalogueVisible} onChange={(e) => update({ catalogueVisible: e.target.checked })} />
              <span>Visible in customer catalogue</span>
            </label>
          </div>
        </div>

        <div>
          <div className="inline-actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <h3 className="section-title" style={{ margin: 0 }}>
              Options &amp; prices ({draft.optionGroups.length})
            </h3>
            <Button type="button" size="sm" variant="outline" onClick={addGroup}>
              <Plus size={14} /> Add option group
            </Button>
          </div>
          {draft.optionGroups.length === 0 && (
            <p className="small muted" style={{ margin: 0 }}>
              No option groups. Add size, flavour or extras with price changes if this product has choices.
            </p>
          )}
          <div className="stack-sm">
            {draft.optionGroups.map((group) => (
              <div key={group.id} className="stat-card" style={{ padding: 12, boxShadow: 'none' }}>
                <div className="form-grid" style={{ alignItems: 'end' }}>
                  <Field label="Group name">
                    <input className="input" value={group.name} onChange={(e) => updateGroup(group.id, { name: e.target.value })} placeholder="e.g. Size" />
                  </Field>
                  <div className="inline-actions" style={{ gap: 12, paddingBottom: 8 }}>
                    <label className="inline-actions" style={{ gap: 5, cursor: 'pointer' }}>
                      <input type="checkbox" checked={group.mandatory} onChange={(e) => updateGroup(group.id, { mandatory: e.target.checked })} />
                      <span className="small">Mandatory</span>
                    </label>
                    <select
                      className="input input-sm"
                      aria-label={`Selection type for ${group.name || 'option group'}`}
                      value={group.kind}
                      onChange={(e) => updateGroup(group.id, { kind: e.target.value as OptionGroup['kind'] })}
                    >
                      <option value="single">Pick one</option>
                      <option value="multi">Pick multiple</option>
                    </select>
                    <Button type="button" size="sm" variant="ghost" onClick={() => removeGroup(group.id)} aria-label="Remove group">
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
                <div className="stack-sm" style={{ marginTop: 8 }}>
                  {group.choices.map((choice) => (
                    <div key={choice.id} className="inline-actions" style={{ gap: 8 }}>
                      <input
                        className="input"
                        style={{ flex: '2 1 160px' }}
                        value={choice.label}
                        onChange={(e) => updateChoice(group.id, choice.id, { label: e.target.value })}
                        placeholder="Choice label, e.g. 8 inch"
                        aria-label="Choice label"
                      />
                      <input
                        className="input"
                        style={{ flex: '1 1 100px' }}
                        type="number"
                        step={500}
                        value={String(choice.priceDelta)}
                        onChange={(e) => updateChoice(group.id, choice.id, { priceDelta: Number(e.target.value) || 0 })}
                        placeholder="+ UGX"
                        aria-label="Price change"
                      />
                      <Button type="button" size="sm" variant="ghost" onClick={() => removeChoice(group.id, choice.id)} aria-label="Remove choice">
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  ))}
                  <div>
                    <Button type="button" size="sm" variant="ghost" onClick={() => addChoice(group.id)}>
                      <Plus size={14} /> Add choice
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}

function CategoryEditorModal({
  initial,
  isNew,
  onClose,
  onSaved,
}: {
  initial: Category;
  isNew: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { notify } = useToast();
  const [draft, setDraft] = useState<Category>(initial);
  const [subsInput, setSubsInput] = useState(initial.subcategories.join(', '));
  const [orderInput, setOrderInput] = useState(String(initial.displayOrder));
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!draft.name.trim()) {
      notify('Give the category a name.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.admin.saveCategory({
        ...draft,
        name: draft.name.trim(),
        description: draft.description.trim(),
        image: draft.image?.trim() || null,
        displayOrder: Number(orderInput) || 0,
        subcategories: subsInput
          .split(',')
          .map((sub) => sub.trim())
          .filter(Boolean),
      });
      notify(isNew ? `${draft.name.trim()} added.` : `${draft.name.trim()} saved.`);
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
      title={isNew ? 'Add category' : `Edit category · ${initial.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            {isNew ? 'Add category' : 'Save category'}
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={save}>
        <Field label="Name" className="span-2">
          <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
        </Field>
        <Field label="Description" className="span-2">
          <textarea className="input" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </Field>
        <Field label="Display order" hint="Lower numbers appear first.">
          <input className="input" type="number" value={orderInput} onChange={(e) => setOrderInput(e.target.value)} />
        </Field>
        <Field label="Subcategories" hint="Comma separated.">
          <input className="input" value={subsInput} onChange={(e) => setSubsInput(e.target.value)} placeholder="Birthday, Wedding" />
        </Field>
        <ImageUploadField
          label="Category image"
          hint="Optional image shown for this category."
          value={draft.image}
          onChange={(image) => setDraft((prev) => ({ ...prev, image }))}
          path={`categories/${draft.id}`}
          recommended="400×400 px (square)"
          aspect={1}
        />
      </form>
    </Modal>
  );
}

export function CataloguePage() {
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [products, categories] = await Promise.all([api.admin.products(), api.admin.categories()]);
    return { products, categories };
  }, []);
  const [tab, setTab] = useState('products');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editingProduct, setEditingProduct] = useState<{ product: Product; isNew: boolean } | null>(null);
  const [editingCategory, setEditingCategory] = useState<{ category: Category; isNew: boolean } | null>(null);

  const products = data?.products ?? [];
  const categories = [...(data?.categories ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products
      .filter((product) => categoryFilter === 'all' || product.categoryId === categoryFilter)
      .filter((product) => !term || `${product.name} ${product.sku} ${product.subcategory}`.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, search, categoryFilter]);

  function newProduct(): Product {
    return {
      id: `p-${Date.now().toString(36)}`,
      sku: `TC-NEW-${String(products.length + 1).padStart(3, '0')}`,
      name: '',
      description: '',
      categoryId: categories[0]?.id ?? '',
      subcategory: '',
      basePrice: 0,
      currency: 'UGX',
      image: null,
      images: [],
      fulfilment: 'stock',
      leadTimeHours: 0,
      stock: 0,
      optionGroups: [],
      tags: [],
      active: true,
      catalogueVisible: true,
    };
  }

  function newCategory(): Category {
    return {
      id: `cat-${Date.now().toString(36)}`,
      name: '',
      description: '',
      image: null,
      displayOrder: categories.length + 1,
      subcategories: [],
    };
  }

  return (
    <div>
      <PageHead
        eyebrow="Catalogue"
        title="Products & categories"
        subtitle="Products, options and prices shown in the customer app. Add a product here and it appears in the customer app catalogue right away."
        actions={
          <>
            <Button variant="outline" onClick={reload}>
              Refresh
            </Button>
            <Button
              onClick={() => {
                if (tab === 'products') setEditingProduct({ product: newProduct(), isNew: true });
                else setEditingCategory({ category: newCategory(), isNew: true });
              }}
            >
              <Plus size={15} /> {tab === 'products' ? 'Add product' : 'Add category'}
            </Button>
          </>
        }
      />

      {loading && !data && <LoadingBlock label="Loading catalogue…" />}
      {error && <ErrorBlock message={error} onRetry={reload} />}

      {data && (
        <>
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <div className="stat-card">
              <div className="stat-label">Products</div>
              <div className="stat-value">{products.length}</div>
              <div className="stat-hint">{products.filter((p) => p.active && p.catalogueVisible).length} live in the app</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Ready stock</div>
              <div className="stat-value">{products.filter((p) => p.fulfilment === 'stock').length}</div>
              <div className="stat-hint">On the shelf today</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Made to order</div>
              <div className="stat-value">{products.filter((p) => p.fulfilment === 'made_to_order').length}</div>
              <div className="stat-hint">Kitchen jobs with lead time</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Categories</div>
              <div className="stat-value">{categories.length}</div>
              <div className="stat-hint">Top-level menu groups</div>
            </div>
          </div>

          <Tabs
            tabs={[
              { id: 'products', label: 'Products', count: products.length },
              { id: 'categories', label: 'Categories', count: categories.length },
            ]}
            active={tab}
            onChange={setTab}
          />

          {tab === 'products' && (
            <Card>
              <div className="toolbar">
                <input
                  className="input"
                  placeholder="Search product, SKU or subcategory"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search products"
                />
                <div className="chip-row">
                  <button type="button" className={`chip ${categoryFilter === 'all' ? 'is-active' : ''}`} onClick={() => setCategoryFilter('all')}>
                    All
                  </button>
                  {categories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      className={`chip ${categoryFilter === category.id ? 'is-active' : ''}`}
                      onClick={() => setCategoryFilter(category.id)}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="card-body flush">
                {filtered.length === 0 ? (
                  <EmptyState
                    title="No products match"
                    body="Try another category or add a new product."
                    action={
                      <Button size="sm" onClick={() => setEditingProduct({ product: newProduct(), isNew: true })}>
                        Add product
                      </Button>
                    }
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Category</th>
                          <th>Fulfilment</th>
                          <th className="num">Price from</th>
                          <th className="num">Available</th>
                          <th>Status</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((product) => {
                          const category = categories.find((c) => c.id === product.categoryId);
                          return (
                            <tr key={product.id}>
                              <td>
                                <div className="strong">{product.name}</div>
                                <div className="small muted">
                                  <span className="mono">{product.sku}</span>
                                  {product.subcategory ? ` · ${product.subcategory}` : ''}
                                  {product.optionGroups.length > 0 ? ` · ${product.optionGroups.length} option group${product.optionGroups.length === 1 ? '' : 's'}` : ''}
                                </div>
                              </td>
                              <td>{category?.name ?? product.categoryId}</td>
                              <td>
                                <Badge tone={product.fulfilment === 'stock' ? 'success' : 'gold'}>
                                  {product.fulfilment === 'stock' ? 'Ready stock' : 'Made to order'}
                                </Badge>
                                {product.fulfilment === 'made_to_order' && <div className="small muted">{product.leadTimeHours}h lead time</div>}
                              </td>
                              <td className="num money">{formatUGX(product.basePrice)}</td>
                              <td className="num">
                                {product.fulfilment === 'stock' ? (
                                  `${product.stock ?? 0} on shelf`
                                ) : (
                                  <span className="muted">Baked to order</span>
                                )}
                              </td>
                              <td>
                                <div className="inline-actions">
                                  <Badge tone={product.active ? 'success' : 'neutral'}>{product.active ? 'Active' : 'Inactive'}</Badge>
                                  {!product.catalogueVisible && <Badge tone="warning">Hidden</Badge>}
                                </div>
                              </td>
                              <td>
                                <Button size="sm" variant="outline" onClick={() => setEditingProduct({ product, isNew: false })}>
                                  <Pencil size={14} /> Edit
                                </Button>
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
          )}

          {tab === 'categories' && (
            <Card>
              <div className="card-body flush">
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Description</th>
                        <th className="num">Order</th>
                        <th>Subcategories</th>
                        <th className="num">Products</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((category) => (
                        <tr key={category.id}>
                          <td>
                            <div className="strong">{category.name}</div>
                            <div className="small muted mono">{category.id}</div>
                          </td>
                          <td>{category.description || <span className="muted">—</span>}</td>
                          <td className="num">{category.displayOrder}</td>
                          <td>
                            {category.subcategories.length === 0 ? (
                              <span className="muted">—</span>
                            ) : (
                              <div className="chip-row">
                                {category.subcategories.map((sub) => (
                                  <span key={sub} className="badge badge-neutral">
                                    {sub}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="num">{products.filter((p) => p.categoryId === category.id).length}</td>
                          <td>
                            <Button size="sm" variant="outline" onClick={() => setEditingCategory({ category, isNew: false })}>
                              <Pencil size={14} /> Edit
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          )}
        </>
      )}

      {editingProduct && (
        <ProductEditorModal
          key={editingProduct.product.id}
          initial={editingProduct.product}
          isNew={editingProduct.isNew}
          categories={categories}
          onClose={() => setEditingProduct(null)}
          onSaved={() => {
            setEditingProduct(null);
            reload();
          }}
        />
      )}
      {editingCategory && (
        <CategoryEditorModal
          key={editingCategory.category.id}
          initial={editingCategory.category}
          isNew={editingCategory.isNew}
          onClose={() => setEditingCategory(null)}
          onSaved={() => {
            setEditingCategory(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
