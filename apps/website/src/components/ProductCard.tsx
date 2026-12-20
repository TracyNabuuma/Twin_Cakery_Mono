import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock3, ShoppingBag } from 'lucide-react';
import type { Category, Product } from '@twin-cakery/domain';
import { formatUGX, initialsOf } from '@/lib/format';
import { CAKE_COLLECTION } from '@/lib/storage';

export function ProductCard({ product, category }: { product: Product; category?: Category | undefined }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [imageMissing, setImageMissing] = useState(false);

  return (
    <article className="product-card">
      <div className="product-media">
        {product.image ? (
          <img
            ref={imgRef}
            src={product.image}
            alt={product.name}
            loading="lazy"
            onLoad={(event) => {
              if (event.currentTarget) {
                event.currentTarget.classList.add('is-loaded');
              }
            }}
            onError={(event) => {
              setImageMissing(true);
              if (event.currentTarget) {
                event.currentTarget.classList.add('is-missing');
              }
            }}
          />
        ) : (
          <div className="product-placeholder" aria-hidden="true">
            <span className="placeholder-text">{initialsOf(product.name)}</span>
            <span className="placeholder-gif-label">Image upload required</span>
          </div>
        )}
        {product.image && imageMissing && (
          <>
            <img
              className="product-fallback"
              src={CAKE_COLLECTION}
              alt=""
              aria-hidden="true"
              loading="lazy"
            />
            <div className="product-placeholder" aria-hidden="true">
              <span className="placeholder-text">{initialsOf(product.name)}</span>
              <span className="placeholder-gif-label">Image upload required</span>
            </div>
          </>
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
