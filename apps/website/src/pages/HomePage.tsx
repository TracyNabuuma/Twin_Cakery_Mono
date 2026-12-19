import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CakeSlice,
  CalendarDays,
  GraduationCap,
  Heart,
  Smartphone,
  Sparkles,
  Star,
} from 'lucide-react';
import { api } from '@twin-cakery/api-client';
import { useAsync } from '@/lib/hooks';
import { formatDate, formatTime } from '@/lib/format';
import { ProductCard } from '@/components/ProductCard';
import { ErrorBlock, LoadingBlock } from '@/components/SiteShell';
import hero from '@/assets/bakery-hero.jpg';
import baking from '@/assets/baking-class.jpg';
import cakes from '@/assets/cake-collection.jpg';

export function HomePage() {
  const { data, loading, error, reload } = useAsync(
    async () => {
      const [site, products, categories, courses] = await Promise.all([
        api.public.siteContent(),
        api.catalogue.list(),
        api.catalogue.categories(),
        api.public.courses(),
      ]);
      return { site, products, categories, courses };
    },
    [],
  );

  const site = data?.site;
  const products = data?.products ?? [];
  const categories = data?.categories ?? [];
  const featured = products.slice(0, 6);
  const nextSession = (data?.courses ?? [])
    .flatMap((entry) => entry.sessions.map((session) => ({ session, course: entry.course })))
    .sort((a, b) => (a.session.startsAt > b.session.startsAt ? 1 : -1))[0];
  const featuredCategory = (productId: string) => {
    const product = products.find((item) => item.id === productId);
    return categories.find((category) => category.id === product?.categoryId);
  };

  return (
    <>
      <section className="hero">
        <img
          className="hero-photo"
          src={site?.hero.image || hero}
          alt="Freshly baked pastries and cakes at Twin Cakery"
          width={1536}
          height={1024}
        />
        <div className="hero-shade" />
        <div className="hero-content">
          <span className="eyebrow hero-eyebrow">Twin Cakery · Kampala</span>
          <h1>{site?.hero.title ?? 'Baked with love in Kampala'}</h1>
          <p className="hero-copy">
            {site?.hero.subtitle ?? 'Celebration cakes, fresh pastries and custom bakes for every moment.'}
          </p>
          <div className="hero-actions">
            <Link to="/cakes" className="btn btn-primary btn-lg">
              Explore our cakes <ArrowUpRight size={17} />
            </Link>
            <Link to="/order" className="btn btn-outline-light btn-lg">
              Order a custom cake
            </Link>
          </div>
          <div className="hero-badges">
            <span>
              <Heart size={14} /> Made with love
            </span>
            <span>
              <Sparkles size={14} /> Baked fresh
            </span>
            <span>
              <CakeSlice size={14} /> Delivery, pickup or bring-to-my-car
            </span>
          </div>
        </div>
      </section>

      <div className="ticker" aria-hidden="true">
        <span>BAKED WITH LOVE</span>
        <Star size={14} />
        <span>A LITTLE SLICE OF JOY</span>
        <Star size={14} />
        <span>MADE FOR YOUR MOMENTS</span>
        <Star size={14} />
        <span>BAKED WITH LOVE</span>
        <Star size={14} />
        <span>A LITTLE SLICE OF JOY</span>
        <Star size={14} />
      </div>

      {loading && !data && <LoadingBlock label="Warming the oven…" />}
      {error && !data && (
        <div className="section">
          <ErrorBlock message={error} onRetry={reload} />
        </div>
      )}

      {data && (
        <>
          <section className="section">
            <div className="section-head">
              <div>
                <span className="eyebrow">Fresh from the kitchen</span>
                <h2>Made for your moments.</h2>
                <p>Browse a few favourites from our kitchen. Order in the Twin Cakery app for delivery, pickup or bring-to-my-car.</p>
              </div>
              <Link to="/cakes" className="btn btn-outline">
                View all cakes <ArrowUpRight size={15} />
              </Link>
            </div>
            {featured.length === 0 ? (
              <p className="empty-note">Our kitchen is updating the menu. Check back shortly or send us a custom cake request.</p>
            ) : (
              <div className="product-grid">
                {featured.map((product) => (
                  <ProductCard key={product.id} product={product} category={featuredCategory(product.id)} />
                ))}
              </div>
            )}
          </section>

          <section className="story-band">
            <div className="story-grid">
              <img src={baking} alt="A baker carefully decorating a celebration cake" width={1024} height={768} loading="lazy" />
              <div>
                <span className="sticker">The heart behind the cakes</span>
                <h2>
                  More than cake.
                  <br />
                  It&apos;s a little love.
                </h2>
                <p>
                  {site?.about ||
                    'Twin Cakery is a family-run bakery in Kampala baking celebration cakes, pastries and sweet treats fresh every day.'}
                </p>
                <div className="inline-actions">
                  <Link to="/about" className="btn btn-primary">
                    Meet Twin Cakery <ArrowUpRight size={15} />
                  </Link>
                  <Link to="/contact" className="btn btn-outline">
                    Say hello
                  </Link>
                </div>
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section-head">
              <div>
                <span className="eyebrow">There&apos;s more to love</span>
                <h2>Come for the cake. Stay for the experience.</h2>
              </div>
            </div>
            <div className="feature-grid">
              <article className="feature-card">
                <img src={baking} alt="Hands-on cake decorating class" width={1024} height={768} loading="lazy" />
                <div className="feature-body">
                  <span className="eyebrow">Learn with us</span>
                  <h3>From your first bake to your next big thing.</h3>
                  <p>
                    {nextSession
                      ? `Next class: ${nextSession.course.title} on ${formatDate(nextSession.session.startsAt)} at ${formatTime(nextSession.session.startsAt)}. Seats are limited and paid online.`
                      : 'Hands-on baking and decorating classes in our Kampala kitchen. New dates are announced here.'}
                  </p>
                  <Link to="/courses" className="btn btn-primary">
                    {nextSession ? 'Book a seat' : 'Explore courses'} <ArrowUpRight size={15} />
                  </Link>
                </div>
              </article>
              <article className="feature-card">
                <img src={cakes} alt="A selection of celebration cakes" width={1536} height={768} loading="lazy" />
                <div className="feature-body">
                  <span className="eyebrow">Sweet things ahead</span>
                  <h3>Let&apos;s make some memories.</h3>
                  <p>Cake tastings, baking experiences, seasonal offers and moments worth sharing. Find out what&apos;s coming up.</p>
                  <div className="inline-actions">
                    <Link to="/events" className="btn btn-primary">
                      <CalendarDays size={15} /> Upcoming events
                    </Link>
                    <Link to="/offers" className="btn btn-outline">
                      See offers
                    </Link>
                  </div>
                </div>
              </article>
            </div>
          </section>
        </>
      )}

      <section className="app-band">
        <div className="app-band-inner">
          <div className="app-band-icon">
            <Smartphone size={26} />
          </div>
          <div>
            <span className="eyebrow">Order in the app</span>
            <h2>Your favourites, a tap away.</h2>
            <p>
              Order cakes and pastries for delivery, pickup or bring-to-my-car. Earn reward points, buy gift cards, chat with our team
              and track every order.
            </p>
          </div>
          <div className="app-band-actions">
            <a className="btn btn-strong" href="twincakery://">
              Open Twin Cakery app <ArrowUpRight size={16} />
            </a>
            <Link to="/order" className="btn btn-outline">
              <GraduationCap size={15} /> Request a custom cake
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
