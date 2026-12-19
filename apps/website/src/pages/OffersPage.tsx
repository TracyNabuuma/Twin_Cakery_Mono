import { Link } from 'react-router-dom';
import { ArrowUpRight, Tag } from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useAsync } from '@/lib/hooks';
import { ErrorBlock, LoadingBlock, PageBanner } from '@/components/SiteShell';
import cakes from '@/assets/cake-collection.jpg';

export function OffersPage() {
  const { data: site, loading, error, reload } = useAsync(() => api.public.siteContent(), []);
  const offers = (site?.offers ?? []).filter((offer) => offer.published);

  return (
    <>
      <PageBanner
        tag="Offers & bundles"
        title="More sweetness to share."
        description="A little extra joy for your next celebration — from seasonal treats to promo codes in the app."
      />
      <section className="section">
        {loading && !site && <LoadingBlock label="Loading offers…" />}
        {error && !site && <ErrorBlock message={error} onRetry={reload} />}
        {site && offers.length === 0 && (
          <div className="empty-state">
            <Tag size={28} />
            <strong>No offers are listed right now</strong>
            <p>Planning a party or treating a crowd? Ask us about pairing your celebration cake with cupcakes and sweet treats.</p>
            <Link to="/order?cake=Celebration%20cake%20%26%20cupcake%20bundle" className="btn btn-primary">
              Enquire about a bundle <ArrowUpRight size={15} />
            </Link>
          </div>
        )}
        {site && offers.length > 0 && (
          <>
            <div className="offers-grid">
              {offers.map((offer) => (
                <article key={offer.id} className="offer-card">
                  <span className="badge badge-gold">
                    <Tag size={12} /> Offer
                  </span>
                  <h3>{offer.title}</h3>
                  <p>{offer.description}</p>
                  <div className="inline-actions">
                    <Link to={`/order?cake=${encodeURIComponent(offer.title)}`} className="btn btn-primary btn-sm">
                      Order a cake <ArrowUpRight size={14} />
                    </Link>
                    <a className="btn btn-outline btn-sm" href="twincakery://">
                      Order in the app
                    </a>
                  </div>
                </article>
              ))}
            </div>
            <p className="empty-note">
              Promo codes are redeemed at checkout in the Twin Cakery app. Discounts are checked by our server when you pay, so the price you
              see at payment is final.
            </p>
          </>
        )}

        <div className="story-band offers-band">
          <div className="story-grid">
            <img src={cakes} alt="Cakes for your next celebration" width={1536} height={768} loading="lazy" />
            <div>
              <span className="sticker">Make it a celebration</span>
              <h2>
                One occasion.
                <br />
                So many sweet ideas.
              </h2>
              <p>
                Pairing a celebration cake with cupcakes, cookies or pastries for a crowd? Tell us the date and guest count and we&apos;ll put
                together something special.
              </p>
              <div className="inline-actions">
                <Link to="/order?cake=Celebration%20cake%20%26%20cupcake%20bundle" className="btn btn-primary">
                  Enquire about a bundle <ArrowUpRight size={15} />
                </Link>
                <Link to="/cakes" className="btn btn-outline">
                  Browse the menu
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
