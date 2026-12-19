import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useAsync } from '@/lib/hooks';
import { ProductCard } from '@/components/ProductCard';
import { ErrorBlock, LoadingBlock, PageBanner } from '@/components/SiteShell';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function CakesPage() {
  const { data, loading, error, reload } = useAsync(
    async () => {
      const [products, categories] = await Promise.all([api.catalogue.list(), api.catalogue.categories()]);
      return { products, categories };
    },
    [],
  );
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');

  const categories = [...(data?.categories ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.products ?? [])
      .filter((product) => categoryId === 'all' || product.categoryId === categoryId)
      .filter((product) =>
        !term
          ? true
          : `${product.name} ${product.description} ${product.subcategory} ${product.tags.join(' ')}`.toLowerCase().includes(term),
      );
  }, [data, categoryId, search]);

  return (
    <>
      <PageBanner
        tag="Our cakes"
        title="Every celebration deserves a little sweetness."
        description="Celebration cakes, cupcakes, pastries and treats from our kitchen. Ready-now items come from the shelf; made-to-order bakes are crafted with the lead time shown."
      />
      <section className="section">
        {loading && !data && <LoadingBlock label="Loading the cake menu…" />}
        {error && !data && <ErrorBlock message={error} onRetry={reload} />}
        {data && (
          <>
            <div className="menu-toolbar">
              <div className="search-box">
                <Search size={16} />
                <input
                  className="input"
                  placeholder="Search cakes, pastries or treats"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search the cake menu"
                />
              </div>
              <div className="chip-row">
                <button type="button" className={`chip ${categoryId === 'all' ? 'is-active' : ''}`} onClick={() => setCategoryId('all')}>
                  All
                </button>
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    className={`chip ${categoryId === category.id ? 'is-active' : ''}`}
                    onClick={() => setCategoryId(category.id)}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="section-subhead">
              <span className="muted small">
                {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state">
                <strong>No cakes match that search</strong>
                <p>Try another category or clear the search. Looking for something unique?</p>
                <Link to="/order" className="btn btn-primary">
                  Request a custom cake <ArrowUpRight size={15} />
                </Link>
              </div>
            ) : (
              <div className="product-grid">
                {filtered.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    category={categories.find((category) => category.id === product.categoryId)}
                  />
                ))}
              </div>
            )}

            <p className="empty-note">
              Every custom cake is made to order. Tell us your preferred flavours, design, size, and any allergies when you{' '}
              <Link to="/order">request a quote</Link>. Items marked “Order in the app” open directly in the Twin Cakery customer app.
            </p>
          </>
        )}
      </section>
    </>
  );
}
