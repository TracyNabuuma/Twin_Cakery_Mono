import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock3, ShoppingBag } from 'lucide-react';
import type { Category, Product } from '@twin-cakery/domain';
import { formatUGX, initialsOf } from '@/lib/format';

export function ProductCard({ product, category }: { product: Product; category?: Category | undefined }) {
  return (
    <article className="product-card">
      <div className="product-media">
        {product.image ? (
          <img src={product.image} alt={product.name} loading="lazy" />
        ) : (
          <div className="product-placeholder" aria-hidden="true">
            <span>{initialsOf(product.name)}</span>
          </div>
        )}
        <div className="product-badges">
          {product.fulfilment === 'stock' ? (
            <span className="badge badge-success">Ready now</span>
          ) : (
            <span className="badge badge-gold">
              <Clock3 size={12} /> Made to order · {product.leadTimeHours}h
            </span>
          )}
        </div>
      </div>
      <div className="product-body">
        <div className="product-meta">
          {category?.name ?? product.subcategory}
          {product.tags.includes('bestseller') ? ' · Bestseller' : ''}
        </div>
        <h3 className="product-name">{product.name}</h3>
        <p className="product-desc">{product.description}</p>
        <div className="product-foot">
          <div>
            <div className="product-price">{formatUGX(product.basePrice)}</div>
            <div className="product-price-note">{product.optionGroups.length > 0 ? 'from, before options' : 'per item'}</div>
          </div>
          <div className="product-actions">
            <a
              className="btn btn-primary btn-sm"
              href={`twincakery://product/${product.id}`}
              title="Open this product in the Twin Cakery customer app"
            >
              <ShoppingBag size={14} /> Order in the app
            </a>
            <Link className="product-ask" to={`/order?cake=${encodeURIComponent(product.name)}`}>
              Ask about this cake <ArrowUpRight size={13} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
